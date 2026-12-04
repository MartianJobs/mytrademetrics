import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response } from 'express';
import { resolveSessionFromRequest } from './billing/auth.ts';
import { createApiRateLimiter } from './security.ts';

export interface EABridgeDeal {
  ticket: string;
  time: string;
  symbol: string;
  type: number; // 0 = buy, 1 = sell, 2 = balance
  volume: number;
  price: number;
  commission: number;
  swap: number;
  profit: number;
}

export interface EABridgeRecord {
  accountId: string;
  ownerUserId: string;
  tokenHash: string;
  createdAt: string;
  lastSyncAt: string | null;
  snapshot: {
    balance: number;
    equity: number;
    currency: string;
    leverage: string;
  } | null;
  deals: EABridgeDeal[];
}

export interface Mt5BridgeRouterOptions {
  createTokenRateLimit?: {
    windowMs?: number;
    max?: number;
  };
}

const MAX_BRIDGE_ACCOUNTS = 200;
const MAX_DEALS_PER_ACCOUNT = 5000;

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeEqualHex(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  const bufA = Buffer.from(aHex, 'hex');
  const bufB = Buffer.from(bHex, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function isSafeAccountId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{3,64}$/.test(id);
}

export function createMt5BridgeRouter(
  options: Mt5BridgeRouterOptions = {},
): express.Router {
  const router = express.Router();
  const bridgeRegistry = new Map<string, EABridgeRecord>();

  const createTokenLimiter = createApiRateLimiter({
    windowMs: options.createTokenRateLimit?.windowMs ?? 15 * 60 * 1000,
    max: options.createTokenRateLimit?.max ?? 10,
    message:
      'Too many MT5 bridge token requests. Please wait before provisioning another token.',
  });

  // Provision or rotate a read-only bridge token for an MT5 account ID.
  // Requires an authenticated user session and enforces account ownership.
  router.post(
    '/bridge/create-token',
    createTokenLimiter,
    (req: Request, res: Response) => {
      const session = resolveSessionFromRequest(req);
      if (!session) {
        res.status(401).json({
          error: 'Authentication required to provision an MT5 bridge token.',
        });
        return;
      }

      const { accountId } = req.body ?? {};
      if (!isSafeAccountId(accountId)) {
        res.status(400).json({ error: 'Invalid accountId format.' });
        return;
      }

      const existing = bridgeRegistry.get(accountId);
      if (existing && existing.ownerUserId !== session.userId) {
        res.status(403).json({
          error:
            'Forbidden: you are not authorized to provision or rotate a token for this MT5 account.',
        });
        return;
      }

      const token = `tl_ro_${crypto.randomBytes(20).toString('hex')}`;
      if (existing) {
        bridgeRegistry.delete(accountId);
      } else if (bridgeRegistry.size >= MAX_BRIDGE_ACCOUNTS) {
        const oldestKey = bridgeRegistry.keys().next().value;
        if (oldestKey !== undefined) {
          bridgeRegistry.delete(oldestKey);
        }
      }

      bridgeRegistry.set(accountId, {
        accountId,
        ownerUserId: session.userId,
        tokenHash: hashToken(token),
        createdAt: new Date().toISOString(),
        lastSyncAt: existing?.lastSyncAt ?? null,
        snapshot: existing?.snapshot ?? null,
        deals: existing?.deals ?? [],
      });

      res.status(201).json({
        accountId,
        bridgeToken: token,
        readOnly: true,
      });
    },
  );

  // Receive read-only snapshot + closed deals from the user's MetaTrader 5 EA script
  router.post('/ea/push', (req: Request, res: Response) => {
    const token = extractBearer(req);
    const body = req.body ?? {};
    const { accountId, balance, equity, currency, leverage, deals } = body;

    if (!isSafeAccountId(accountId)) {
      res.status(400).json({ error: 'Invalid accountId.' });
      return;
    }

    const record = bridgeRegistry.get(accountId);
    if (!record || !token || !safeEqualHex(hashToken(token), record.tokenHash)) {
      res.status(401).json({ error: 'Unauthorized bridge token.' });
      return;
    }

    const numBalance = Number(balance);
    const numEquity = Number(equity);
    if (!Number.isFinite(numBalance) || !Number.isFinite(numEquity)) {
      res.status(400).json({ error: 'Invalid balance or equity.' });
      return;
    }

    const safeCurrency =
      typeof currency === 'string' && /^[A-Z]{3}$/.test(currency.trim().toUpperCase())
        ? currency.trim().toUpperCase()
        : 'USD';
    const safeLeverage =
      typeof leverage === 'string' && /^1:[0-9]{1,4}$/.test(leverage.trim())
        ? leverage.trim()
        : '1:100';

    const incomingDeals = Array.isArray(deals) ? deals.slice(0, 500) : [];
    const seenTickets = new Set(record.deals.map((d) => d.ticket));

    const finiteOrZero = (v: unknown): number => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };

    for (const raw of incomingDeals) {
      if (!raw || typeof raw !== 'object') continue;
      const ticket = String(raw.ticket ?? '').trim();
      if (!ticket || seenTickets.has(ticket)) continue;
      seenTickets.add(ticket);

      const rawType = Number(raw.type);
      const safeType = rawType === 0 || rawType === 1 || rawType === 2 ? rawType : 0;

      record.deals.push({
        ticket: ticket.slice(0, 48),
        time: String(raw.time ?? '').slice(0, 32),
        symbol: String(raw.symbol ?? '').toUpperCase().slice(0, 20),
        type: safeType,
        volume: Math.max(0, finiteOrZero(raw.volume)),
        price: Math.max(0, finiteOrZero(raw.price)),
        commission: finiteOrZero(raw.commission),
        swap: finiteOrZero(raw.swap),
        profit: finiteOrZero(raw.profit),
      });
    }

    if (record.deals.length > MAX_DEALS_PER_ACCOUNT) {
      record.deals = record.deals.slice(-MAX_DEALS_PER_ACCOUNT);
    }

    const now = new Date().toISOString();
    record.lastSyncAt = now;
    record.snapshot = {
      balance: numBalance,
      equity: numEquity,
      currency: safeCurrency,
      leverage: safeLeverage,
    };

    res.json({
      ok: true,
      lastSyncAt: now,
      totalDealsBuffered: record.deals.length,
    });
  });

  // Pull verified read-only EA snapshot and closed deals for an account
  router.get('/ea/pull/:accountId', (req: Request, res: Response) => {
    const accountId = req.params.accountId;
    if (!isSafeAccountId(accountId)) {
      res.status(400).json({ error: 'Invalid accountId.' });
      return;
    }

    const token = extractBearer(req);
    const record = bridgeRegistry.get(accountId);
    if (!record) {
      res.json({
        registered: false,
        connected: false,
        lastSyncAt: null,
        snapshot: null,
        deals: [],
      });
      return;
    }

    if (!token || !safeEqualHex(hashToken(token), record.tokenHash)) {
      res.status(401).json({ error: 'Invalid or expired bridge token.' });
      return;
    }

    res.json({
      registered: true,
      connected: record.lastSyncAt !== null,
      lastSyncAt: record.lastSyncAt,
      snapshot: record.snapshot,
      deals: record.deals,
    });
  });

  return router;
}
