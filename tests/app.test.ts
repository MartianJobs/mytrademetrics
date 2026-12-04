import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import {
  evaluateAccountLimitEntitlement,
  evaluateFeatureEntitlement,
  evaluatePsychologyLimitEntitlement,
  resolveEffectivePlanId,
  SUBSCRIPTION_PLANS,
} from '../server/billing/plans.ts';
import { createBillingRouter } from '../server/billing/routes.ts';
import type { UserSubscription } from '../server/billing/types.ts';
import type { Trade } from '../src/types/trading.ts';
import { createAppServer } from '../server.ts';
import { createServer as createViteServer } from 'vite';
import {
  buildEquityCurve,
  computeAnalytics,
  escapeCsvCell,
} from '../src/utils/analytics.ts';
import { computePsychologyScores } from '../src/utils/psychologyAnalytics.ts';

function makeSampleTrade(overrides: Partial<Trade> = {}): Trade {
  return {
    id: 'trd-test-1',
    accountId: 'acc-personal',
    dataSource: 'Manual',
    date: '2026-11-10',
    time: '09:45',
    symbol: 'NQ',
    assetClass: 'Futures',
    side: 'Long',
    session: 'NY Open',
    setup: 'Silver Bullet',
    entryPrice: 20500,
    exitPrice: 20550,
    stopLoss: 20475,
    quantity: 2,
    multiplier: 20,
    commission: 8,
    swap: 0,
    fees: 8,
    grossPnl: 2000,
    netPnl: 1992,
    riskAmount: 1000,
    rMultiple: 1.99,
    grade: 'A',
    mistake: 'None',
    notes: 'Clean NY open displacement.',
    lessons: '',
    ...overrides,
  };
}

describe('Analytics & CSV Safety', () => {
  it('computes summary metrics, profit factor, drawdown, and equity curve accurately', () => {
    const trades: Trade[] = [
      makeSampleTrade({ id: 't1', date: '2026-11-01', time: '09:30', netPnl: 500, grossPnl: 505, rMultiple: 2.0 }),
      makeSampleTrade({ id: 't2', date: '2026-11-02', time: '10:00', netPnl: -250, grossPnl: -245, rMultiple: -1.0 }),
      makeSampleTrade({ id: 't3', date: '2026-11-03', time: '11:00', netPnl: 750, grossPnl: 755, rMultiple: 3.0 }),
    ];

    const summary = computeAnalytics(trades, 10000);
    assert.equal(summary.totalTrades, 3);
    assert.equal(summary.wins, 2);
    assert.equal(summary.losses, 1);
    assert.equal(summary.netPnl, 1000);
    assert.equal(summary.grossProfit, 1250);
    assert.equal(summary.grossLoss, 250);
    assert.equal(summary.profitFactor, 5);
    assert.equal(summary.maxDrawdownDollar, 250);

    const curve = buildEquityCurve(trades, 10000);
    assert.equal(curve.length, 3);
    assert.equal(curve[0].equity, 10500);
    assert.equal(curve[1].equity, 10250);
    assert.equal(curve[2].equity, 11000);
  });

  it('neutralizes spreadsheet formula injection in CSV export cells', () => {
    assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
    assert.equal(escapeCsvCell('+1+1'), "'+1+1");
    assert.equal(escapeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
    assert.equal(escapeCsvCell('-125.50'), '-125.50');
  });
});

describe('MT5 CSV Parser', () => {
  let vite: Awaited<ReturnType<typeof createViteServer>>;
  let parseMT5CsvReport: typeof import('../src/utils/mt5Parser.ts')['parseMT5CsvReport'];

  before(async () => {
    vite = await createViteServer({
      configFile: false,
      server: { middlewareMode: true, hmr: false, watch: null },
      appType: 'custom',
      optimizeDeps: { noDiscovery: true },
    });
    const mod = (await vite.ssrLoadModule('/src/utils/mt5Parser.ts')) as typeof import('../src/utils/mt5Parser.ts');
    parseMT5CsvReport = mod.parseMT5CsvReport;
  });

  after(async () => {
    await vite.close();
  });

  it('parses closed trades and balance deposits from standard MT5 CSV input', () => {
    const csv = [
      'Time,Ticket,Symbol,Type,Volume,Open Price,Close Price,S/L,Commission,Swap,Profit',
      '2026.11.01 09:00,1001,EURUSD,balance,0,0,0,0,0,0,5000.00',
      '2026.11.02 10:15,1002,EURUSD,buy,1.00,1.0800,1.0850,1.0775,-7.00,0.00,500.00',
      '2026.11.02 10:15,1002,EURUSD,buy,1.00,1.0800,1.0850,1.0775,-7.00,0.00,500.00',
    ].join('\n');

    const result = parseMT5CsvReport(csv, 'acc-test');
    assert.equal(result.validation.isValid, true);
    assert.equal(result.transactions.length, 1);
    assert.equal(result.transactions[0].amount, 5000);
    assert.equal(result.trades.length, 1);
    assert.equal(result.trades[0].symbol, 'EURUSD');
    assert.equal(result.trades[0].side, 'Long');
    assert.equal(result.trades[0].netPnl, 493);
  });

  it('returns clear validation errors when required columns are missing', () => {
    const result = parseMT5CsvReport('Date,Notes\n2026-11-01,Test', 'acc-test');
    assert.equal(result.validation.isValid, false);
    assert.ok(result.errors.length > 0);
  });
});

describe('Psychology Scoring Invariants', () => {
  it('ignores P&L completely and omits unanswered dimensions from mean', () => {
    const scores = computePsychologyScores({
      preTrade: {
        emotionalState: 'Calm',
        inWrittenPlan: true,
        patience: 9,
      },
      execution: {
        entryPlanned: true,
        followedPlannedRules: 'Yes',
        stopLossRespected: true,
      },
      postTrade: {},
    });

    assert.equal(scores.emotionalControl, 10);
    assert.equal(scores.ruleAdherence, 10);
    assert.equal(scores.patience, 9);
    assert.ok(scores.executionQuality !== null && scores.executionQuality >= 9);
  });

  it('returns null scores when no psychology fields have been answered', () => {
    const emptyScores = computePsychologyScores({
      preTrade: {},
      execution: {},
      postTrade: {},
    });
    assert.equal(emptyScores.emotionalControl, null);
    assert.equal(emptyScores.ruleAdherence, null);
    assert.equal(emptyScores.patience, null);
    assert.equal(emptyScores.executionQuality, null);
    assert.equal(emptyScores.overall, null);
  });
});

describe('Subscription Plans & Entitlements', () => {
  it('defines Free, Starter, Pro, and Elite USD plans with accurate entitlements', () => {
    assert.equal(SUBSCRIPTION_PLANS.length, 4);
    const pro = SUBSCRIPTION_PLANS.find((p) => p.id === 'pro');
    assert.ok(pro);
    assert.equal(pro.monthlyUsd, 11.99);
    assert.equal(pro.annualUsd, 119.99);
    assert.equal(pro.recommended, true);
  });

  it('enforces Free tier limits and unlocks limits for Active (Sandbox) Pro plan', () => {
    assert.equal(resolveEffectivePlanId(null), 'free');
    const freeLimit = evaluateAccountLimitEntitlement(null, 2);
    assert.equal(freeLimit.allowed, false);
    assert.equal(evaluatePsychologyLimitEntitlement(null, 16).allowed, false);

    const activePro = {
      id: 'sub-1',
      userId: 'usr-1',
      userEmail: 'pro@example.com',
      planId: 'pro' as const,
      status: 'Active (Sandbox)' as const,
      billingPeriod: 'monthly' as const,
      startedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      cancelledAt: null,
      updatedAt: new Date().toISOString(),
    };
    assert.equal(resolveEffectivePlanId(activePro), 'pro');
    assert.equal(evaluateAccountLimitEntitlement(activePro, 8).allowed, true);
    assert.equal(evaluateFeatureEntitlement(activePro, 'multi_account_analytics').allowed, true);
  });
});

describe('Billing & Sandbox Checkout API Integration', () => {
  let tmpDataDir = '';
  let server: http.Server;
  let baseUrl = '';
  const prevBillingDataDir = process.env.BILLING_DATA_DIR;
  const prevAdminPasscode = process.env.ADMIN_PASSCODE;
  const prevBillingMode = process.env.BILLING_MODE;

  before(async () => {
    tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mtm-billing-test-'));
    process.env.BILLING_DATA_DIR = tmpDataDir;
    process.env.ADMIN_PASSCODE = 'test-admin-secret-123';
    process.env.BILLING_MODE = 'sandbox';

    const app = express();
    app.use(express.json());
    app.use('/api/billing', createBillingRouter());

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevBillingDataDir === undefined) delete process.env.BILLING_DATA_DIR;
    else process.env.BILLING_DATA_DIR = prevBillingDataDir;

    if (prevAdminPasscode === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevAdminPasscode;

    if (prevBillingMode === undefined) delete process.env.BILLING_MODE;
    else process.env.BILLING_MODE = prevBillingMode;

    if (tmpDataDir && fs.existsSync(tmpDataDir)) {
      fs.rmSync(tmpDataDir, { recursive: true, force: true });
    }
  });

  it('completes register, sandbox checkout confirmation, cancellation, and admin authorization checks', async () => {
    // 1. Public plans endpoint
    const plansRes = await fetch(`${baseUrl}/api/billing/plans`);
    assert.equal(plansRes.status, 200);
    const plansBody = (await plansRes.json()) as {
      plans: unknown[];
      paymentPolicy: { billingMode: string; sandboxNotice: string };
    };
    assert.equal(plansBody.plans.length, 4);
    assert.equal(plansBody.paymentPolicy.billingMode, 'sandbox');

    // 2. Register trader
    const regRes = await fetch(`${baseUrl}/api/billing/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'trader1@example.com',
        password: 'password123',
        displayName: 'Trader One',
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = (await regRes.json()) as { token: string };
    assert.ok(regBody.token);

    // 3. Duplicate registration rejected
    const dupRes = await fetch(`${baseUrl}/api/billing/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'trader1@example.com',
        password: 'password123',
      }),
    });
    assert.equal(dupRes.status, 409);

    // 4. Create sandbox order & confirm it
    const orderRes = await fetch(`${baseUrl}/api/billing/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regBody.token}`,
      },
      body: JSON.stringify({ planId: 'pro', billingPeriod: 'monthly' }),
    });
    assert.equal(orderRes.status, 201);
    const orderBody = (await orderRes.json()) as { order: { id: string; usdAmount: number } };
    assert.equal(orderBody.order.usdAmount, 11.99);

    const simRes = await fetch(`${baseUrl}/api/billing/sandbox/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regBody.token}`,
      },
      body: JSON.stringify({ orderId: orderBody.order.id, action: 'confirm' }),
    });
    assert.equal(simRes.status, 200);
    const simBody = (await simRes.json()) as { subscription: UserSubscription };
    assert.equal(simBody.subscription.status, 'Active (Sandbox)');
    assert.equal(simBody.subscription.planId, 'pro');

    // 5. Regular user blocked from admin overview
    const forbiddenAdmin = await fetch(`${baseUrl}/api/billing/admin/overview`, {
      headers: { Authorization: `Bearer ${regBody.token}` },
    });
    assert.equal(forbiddenAdmin.status, 403);

    // 6. Admin login & overview check
    const adminLoginRes = await fetch(`${baseUrl}/api/billing/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'test-admin-secret-123' }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminLoginBody = (await adminLoginRes.json()) as { token: string };

    const overviewRes = await fetch(`${baseUrl}/api/billing/admin/overview`, {
      headers: { Authorization: `Bearer ${adminLoginBody.token}` },
    });
    assert.equal(overviewRes.status, 200);
    const overviewBody = (await overviewRes.json()) as {
      summary: { activePaidSubscriptions: number };
    };
    assert.equal(overviewBody.summary.activePaidSubscriptions, 1);

    // 7. Trader cancels sandbox subscription
    const cancelRes = await fetch(`${baseUrl}/api/billing/subscription/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regBody.token}` },
    });
    assert.equal(cancelRes.status, 200);
    const cancelBody = (await cancelRes.json()) as { subscription: UserSubscription };
    assert.equal(cancelBody.subscription.status, 'Cancelled');
  });
});

describe('Security Hardening: Helmet Headers, MT5 Bridge Auth & Ownership', () => {
  let tmpDataDir = '';
  let server: http.Server;
  let baseUrl = '';
  const prevBillingDataDir = process.env.BILLING_DATA_DIR;
  const prevAdminPasscode = process.env.ADMIN_PASSCODE;

  before(async () => {
    tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mtm-sec-bridge-'));
    process.env.BILLING_DATA_DIR = tmpDataDir;
    process.env.ADMIN_PASSCODE = 'sec-test-admin-passcode-999';

    const app = await createAppServer({ skipFrontend: true });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevBillingDataDir === undefined) delete process.env.BILLING_DATA_DIR;
    else process.env.BILLING_DATA_DIR = prevBillingDataDir;

    if (prevAdminPasscode === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevAdminPasscode;

    if (tmpDataDir && fs.existsSync(tmpDataDir)) {
      fs.rmSync(tmpDataDir, { recursive: true, force: true });
    }
  });

  it('applies Helmet security headers and suppresses x-powered-by', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.ok(res.headers.get('content-security-policy'));
    assert.ok(res.headers.get('referrer-policy'));
  });

  it('requires user authentication and enforces ownership on /api/mt5/bridge/create-token', async () => {
    // 1. Unauthenticated caller rejected
    const unauthRes = await fetch(`${baseUrl}/api/mt5/bridge/create-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'acc-alpha-1' }),
    });
    assert.equal(unauthRes.status, 401);

    // 2. Register User A and User B
    const regA = await fetch(`${baseUrl}/api/billing/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'usera@example.com', password: 'passwordA123' }),
    });
    assert.equal(regA.status, 201);
    const { token: tokenA } = (await regA.json()) as { token: string };

    const regB = await fetch(`${baseUrl}/api/billing/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'userb@example.com', password: 'passwordB123' }),
    });
    assert.equal(regB.status, 201);
    const { token: tokenB } = (await regB.json()) as { token: string };

    // 3. User A creates token for acc-alpha-1
    const createA = await fetch(`${baseUrl}/api/mt5/bridge/create-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ accountId: 'acc-alpha-1' }),
    });
    assert.equal(createA.status, 201);
    const createdPayload = (await createA.json()) as {
      accountId: string;
      bridgeToken: string;
      readOnly: boolean;
    };
    assert.equal(createdPayload.accountId, 'acc-alpha-1');
    assert.equal(createdPayload.readOnly, true);
    assert.ok(createdPayload.bridgeToken.startsWith('tl_ro_'));

    // 4. User B cannot overwrite or steal User A's accountId token
    const hijackB = await fetch(`${baseUrl}/api/mt5/bridge/create-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ accountId: 'acc-alpha-1' }),
    });
    assert.equal(hijackB.status, 403);

    // 5. Original EA bridge token continues to authorize EA push & pull, while wrong token fails
    const badPull = await fetch(`${baseUrl}/api/mt5/ea/pull/acc-alpha-1`, {
      headers: { Authorization: 'Bearer tl_ro_invalid_token' },
    });
    assert.equal(badPull.status, 401);

    const goodPush = await fetch(`${baseUrl}/api/mt5/ea/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${createdPayload.bridgeToken}`,
      },
      body: JSON.stringify({
        accountId: 'acc-alpha-1',
        balance: 10500,
        equity: 10620,
        currency: 'USD',
        leverage: '1:100',
        deals: [],
      }),
    });
    assert.equal(goodPush.status, 200);

    const goodPull = await fetch(`${baseUrl}/api/mt5/ea/pull/acc-alpha-1`, {
      headers: { Authorization: `Bearer ${createdPayload.bridgeToken}` },
    });
    assert.equal(goodPull.status, 200);
    const pullBody = (await goodPull.json()) as {
      connected: boolean;
      snapshot: { balance: number };
    };
    assert.equal(pullBody.connected, true);
    assert.equal(pullBody.snapshot.balance, 10500);
  });
});

describe('Security Hardening: Production Admin Enforcement & Rate Limiting', () => {
  let tmpDataDir = '';
  let server: http.Server;
  let baseUrl = '';
  const prevBillingDataDir = process.env.BILLING_DATA_DIR;
  const prevAdminPasscode = process.env.ADMIN_PASSCODE;
  const prevNodeEnv = process.env.NODE_ENV;

  before(async () => {
    tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mtm-sec-ratelimit-'));
    process.env.BILLING_DATA_DIR = tmpDataDir;
    delete process.env.ADMIN_PASSCODE;
    process.env.NODE_ENV = 'production';

    const app = await createAppServer({
      skipFrontend: true,
      billingOptions: {
        rateLimits: {
          windowMs: 60_000,
          loginMax: 2,
          registerMax: 2,
          adminLoginMax: 2,
          adminClaimMax: 2,
        },
      },
      mt5BridgeOptions: {
        createTokenRateLimit: {
          windowMs: 60_000,
          max: 2,
        },
      },
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevBillingDataDir === undefined) delete process.env.BILLING_DATA_DIR;
    else process.env.BILLING_DATA_DIR = prevBillingDataDir;

    if (prevAdminPasscode === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevAdminPasscode;

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;

    if (tmpDataDir && fs.existsSync(tmpDataDir)) {
      fs.rmSync(tmpDataDir, { recursive: true, force: true });
    }
  });

  it('blocks first-visitor admin claiming and fails securely when ADMIN_PASSCODE is missing in production', async () => {
    const statusRes = await fetch(`${baseUrl}/api/billing/admin/status`);
    assert.equal(statusRes.status, 200);
    const statusBody = (await statusRes.json()) as {
      isProduction: boolean;
      requiresFirstRunClaim: boolean;
      adminConfigured: boolean;
    };
    assert.equal(statusBody.isProduction, true);
    assert.equal(statusBody.requiresFirstRunClaim, false);
    assert.equal(statusBody.adminConfigured, false);

    const claimRes = await fetch(`${baseUrl}/api/billing/admin/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'attacker-password-123' }),
    });
    assert.equal(claimRes.status, 403);

    const adminLoginRes = await fetch(`${baseUrl}/api/billing/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'anything' }),
    });
    assert.equal(adminLoginRes.status, 503);
  });

  it('enforces rate limits (429) on login, register, admin login, and mt5 bridge create-token', async () => {
    // 1. Register rate limit (max: 2)
    const r1 = await fetch(`${baseUrl}/api/billing/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rl1@example.com', password: 'password123' }),
    });
    assert.equal(r1.status, 201);
    const { token } = (await r1.json()) as { token: string };

    const r2 = await fetch(`${baseUrl}/api/billing/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rl2@example.com', password: 'password123' }),
    });
    assert.equal(r2.status, 201);

    const r3 = await fetch(`${baseUrl}/api/billing/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rl3@example.com', password: 'password123' }),
    });
    assert.equal(r3.status, 429);

    // 2. Login rate limit (max: 2)
    await fetch(`${baseUrl}/api/billing/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rl1@example.com', password: 'wrong' }),
    });
    await fetch(`${baseUrl}/api/billing/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rl1@example.com', password: 'wrong' }),
    });
    const l3 = await fetch(`${baseUrl}/api/billing/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rl1@example.com', password: 'wrong' }),
    });
    assert.equal(l3.status, 429);

    // 3. Admin login rate limit (max: 2) - note second call ran earlier in previous test so 1 more + 1
    process.env.ADMIN_PASSCODE = 'temporary-rate-test-secret';
    await fetch(`${baseUrl}/api/billing/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'wrong' }),
    });
    const a3 = await fetch(`${baseUrl}/api/billing/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'wrong' }),
    });
    assert.equal(a3.status, 429);

    // 4. MT5 bridge create-token rate limit (max: 2)
    const b1 = await fetch(`${baseUrl}/api/mt5/bridge/create-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ accountId: 'acc-rl-1' }),
    });
    assert.equal(b1.status, 201);
    const b2 = await fetch(`${baseUrl}/api/mt5/bridge/create-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ accountId: 'acc-rl-2' }),
    });
    assert.equal(b2.status, 201);
    const b3 = await fetch(`${baseUrl}/api/mt5/bridge/create-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ accountId: 'acc-rl-3' }),
    });
    assert.equal(b3.status, 429);
  });
});

