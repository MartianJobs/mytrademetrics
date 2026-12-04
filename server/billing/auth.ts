import crypto from 'node:crypto';
import type { Request } from 'express';
import {
  appendAuditLog,
  findUserByEmail,
  findUserById,
  getBillingDb,
  mutateBillingDb,
} from './store.ts';
import type { BillingUser } from './types.ts';

export interface ActiveSession {
  token: string;
  userId: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  expiresAtMs: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ACTIVE_SESSIONS = 5000;
const sessions = new Map<string, ActiveSession>();

function pruneExpiredSessions(now = Date.now()): void {
  for (const [token, sess] of sessions.entries()) {
    if (now > sess.expiresAtMs) {
      sessions.delete(token);
    }
  }
}

export function hashPassword(password: string, saltHex?: string): {
  hashHex: string;
  saltHex: string;
} {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hashHex: derived, saltHex: salt };
}

export function verifyPassword(
  password: string,
  expectedHashHex: string,
  saltHex: string,
): boolean {
  const candidate = crypto.scryptSync(password, saltHex, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function verifyPlaintextSecret(provided: string, configured: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export function issueSessionToken(user: BillingUser): ActiveSession {
  const now = Date.now();
  pruneExpiredSessions(now);
  while (sessions.size >= MAX_ACTIVE_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey === undefined) break;
    sessions.delete(oldestKey);
  }

  const token = `tl_sess_${crypto.randomBytes(24).toString('hex')}`;
  const session: ActiveSession = {
    token,
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    expiresAtMs: now + SESSION_TTL_MS,
  };
  sessions.set(token, session);
  return session;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function resolveSessionFromRequest(req: Request): ActiveSession | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAtMs) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export function revokeSessionToken(token: string): void {
  sessions.delete(token);
}

export function getAdminAuthStatus(): {
  hasEnvPasscode: boolean;
  isClaimed: boolean;
  requiresFirstRunClaim: boolean;
  isProduction: boolean;
  adminConfigured: boolean;
} {
  const envPass = (process.env.ADMIN_PASSCODE ?? '').trim();
  const isProd = process.env.NODE_ENV === 'production';
  const db = getBillingDb();
  const isClaimed = Boolean(db.adminCredential);
  const hasEnvPasscode = envPass.length > 0;
  return {
    hasEnvPasscode,
    isClaimed,
    requiresFirstRunClaim: !isProd && !hasEnvPasscode && !isClaimed,
    isProduction: isProd,
    adminConfigured: isProd ? hasEnvPasscode : hasEnvPasscode || isClaimed,
  };
}

export function ensureDemoTraderUser(): BillingUser {
  const demoEmail = 'trader@mytrademetrics.sandbox';
  const existing = findUserById('usr-demo-trader') ?? findUserByEmail(demoEmail);
  if (existing) return existing;

  return mutateBillingDb((db) => {
    const now = new Date().toISOString();
    const newUser: BillingUser = {
      id: 'usr-demo-trader',
      email: demoEmail,
      displayName: 'Sandbox Trader',
      role: 'user',
      createdAt: now,
    };
    db.users.push(newUser);
    db.subscriptions.push({
      id: `sub-${Date.now()}`,
      userId: newUser.id,
      userEmail: newUser.email,
      planId: 'free',
      status: 'Free',
      billingPeriod: 'monthly',
      startedAt: now,
      expiresAt: null,
      cancelledAt: null,
      updatedAt: now,
    });
    appendAuditLog(db, {
      actorUserId: newUser.id,
      actorEmail: newUser.email,
      actorRole: 'system',
      action: 'USER_PROVISIONED',
      targetUserId: newUser.id,
      details: 'Provisioned sandbox trader workspace on Free plan.',
    });
    return newUser;
  });
}

export function getOrProvisionUserAdminRecord(email: string): BillingUser {
  const norm = email.trim().toLowerCase() || 'admin@mytrademetrics.local';
  const existing = findUserById('usr-billing-admin');
  if (existing) return existing;

  return mutateBillingDb((db) => {
    const now = new Date().toISOString();
    const adminUser: BillingUser = {
      id: 'usr-billing-admin',
      email: norm,
      displayName: 'Billing Administrator',
      role: 'admin',
      createdAt: now,
    };
    db.users.push(adminUser);
    return adminUser;
  });
}
