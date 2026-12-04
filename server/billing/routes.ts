import crypto from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { ActiveSession } from './auth.ts';
import {
  ensureDemoTraderUser,
  getAdminAuthStatus,
  getOrProvisionUserAdminRecord,
  hashPassword,
  issueSessionToken,
  resolveSessionFromRequest,
  revokeSessionToken,
  extractBearerToken,
  verifyPassword,
  verifyPlaintextSecret,
} from './auth.ts';
import {
  SUBSCRIPTION_PLANS,
  evaluateAccountLimitEntitlement,
  evaluateFeatureEntitlement,
  evaluatePsychologyLimitEntitlement,
  getPlanById,
  getPlanPriceUsd,
  getPlanRank,
  resolveEffectivePlanId,
} from './plans.ts';
import type { SandboxSimulationAction } from './provider.ts';
import { getActivePaymentProvider } from './provider.ts';
import {
  appendAuditLog,
  findUserByEmail,
  findUserById,
  getBillingDb,
  getOrderById,
  getOrdersForUser,
  getSubscriptionForUser,
  mutateBillingDb,
} from './store.ts';
import type {
  BillingPeriod,
  FeatureKey,
  PaymentOrder,
  PlanId,
  UserSubscription,
} from './types.ts';
import { createApiRateLimiter } from '../security.ts';

export interface BillingRouterOptions {
  rateLimits?: {
    windowMs?: number;
    loginMax?: number;
    registerMax?: number;
    demoSessionMax?: number;
    adminLoginMax?: number;
    adminClaimMax?: number;
  };
}

interface AuthedRequest extends Request {
  billingSession?: ActiveSession;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = resolveSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required for billing access.' });
    return;
  }
  req.billingSession = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = resolveSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({
      error: 'Forbidden: administrator authorization required for this resource.',
    });
    return;
  }
  req.billingSession = session;
  next();
}

function expireOrderIfElapsed(orderId: string): PaymentOrder | null {
  const current = getOrderById(orderId);
  if (!current) return null;
  if (
    (current.status === 'Awaiting Payment' || current.status === 'Payment Pending') &&
    new Date(current.expiresAt).getTime() <= Date.now()
  ) {
    return mutateBillingDb((db) => {
      const target = db.orders.find((o) => o.id === orderId);
      if (!target) return null;
      const now = new Date().toISOString();
      const nowMs = Date.now();
      target.status = 'Payment Expired';
      target.statusReason =
        'Payment window expired before settlement confirmation. Create a new order to continue.';
      target.updatedAt = now;

      // Revert Pending subscription if the user has no other non-expired open orders
      const sub = db.subscriptions.find((s) => s.userId === target.userId);
      if (sub && sub.status === 'Pending') {
        const hasOtherOpenOrder = db.orders.some(
          (o) =>
            o.userId === target.userId &&
            o.id !== target.id &&
            (o.status === 'Awaiting Payment' || o.status === 'Payment Pending') &&
            new Date(o.expiresAt).getTime() > nowMs,
        );
        if (!hasOtherOpenOrder) {
          sub.status = sub.planId === 'free' ? 'Free' : 'Expired';
          sub.updatedAt = now;
        }
      }

      appendAuditLog(db, {
        actorUserId: target.userId,
        actorEmail: target.userEmail,
        actorRole: 'system',
        action: 'ORDER_EXPIRED',
        targetOrderId: target.id,
        targetUserId: target.userId,
        details: `Order ${target.id} automatically expired after payment window elapsed.`,
      });
      return target;
    });
  }
  return current;
}

function expireSubscriptionIfElapsed(userId: string): UserSubscription | null {
  const current = getSubscriptionForUser(userId);
  if (!current) return null;
  if (
    (current.status === 'Active' ||
      current.status === 'Active (Sandbox)' ||
      current.status === 'Trial') &&
    current.expiresAt &&
    new Date(current.expiresAt).getTime() <= Date.now()
  ) {
    return mutateBillingDb((db) => {
      const target = db.subscriptions.find((s) => s.userId === userId);
      if (!target) return null;
      const now = new Date().toISOString();
      target.status = 'Expired';
      target.updatedAt = now;
      appendAuditLog(db, {
        actorUserId: target.userId,
        actorEmail: target.userEmail,
        actorRole: 'system',
        action: 'SUBSCRIPTION_EXPIRED',
        targetUserId: target.userId,
        details: `Subscription (${target.planId} · ${target.billingPeriod}) automatically transitioned to Expired after term end.`,
      });
      return target;
    });
  }
  return current;
}

function isValidEmail(email: unknown): email is string {
  return (
    typeof email === 'string' &&
    email.trim().length >= 5 &&
    email.trim().length <= 120 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
}

function isValidPlanId(planId: unknown): planId is PlanId {
  return (
    planId === 'free' ||
    planId === 'starter' ||
    planId === 'pro' ||
    planId === 'elite'
  );
}

function isValidBillingPeriod(period: unknown): period is BillingPeriod {
  return period === 'monthly' || period === 'annual';
}

function ensureUserSubscription(userId: string, userEmail: string): UserSubscription {
  const existing = getSubscriptionForUser(userId);
  if (existing) return existing;
  return mutateBillingDb((db) => {
    const again = db.subscriptions.find((s) => s.userId === userId);
    if (again) return again;
    const now = new Date().toISOString();
    const sub: UserSubscription = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      userEmail,
      planId: 'free',
      status: 'Free',
      billingPeriod: 'monthly',
      startedAt: now,
      expiresAt: null,
      cancelledAt: null,
      updatedAt: now,
    };
    db.subscriptions.push(sub);
    return sub;
  });
}

export function createBillingRouter(
  options: BillingRouterOptions = {},
): express.Router {
  const router = express.Router();
  const windowMs = options.rateLimits?.windowMs ?? 15 * 60 * 1000;

  const loginLimiter = createApiRateLimiter({
    windowMs,
    max: options.rateLimits?.loginMax ?? 10,
    message: 'Too many login attempts. Please wait before trying again.',
  });
  const registerLimiter = createApiRateLimiter({
    windowMs,
    max: options.rateLimits?.registerMax ?? 10,
    message: 'Too many registration attempts. Please wait before trying again.',
  });
  const demoSessionLimiter = createApiRateLimiter({
    windowMs,
    max: options.rateLimits?.demoSessionMax ?? 20,
    message: 'Too many sandbox session requests. Please try again later.',
  });
  const adminLoginLimiter = createApiRateLimiter({
    windowMs,
    max: options.rateLimits?.adminLoginMax ?? 5,
    message: 'Too many administrator login attempts. Please wait before trying again.',
  });
  const adminClaimLimiter = createApiRateLimiter({
    windowMs,
    max: options.rateLimits?.adminClaimMax ?? 5,
    message: 'Too many administrator setup attempts. Please wait before trying again.',
  });

  // 1. Public Plans & Payment Policy Metadata
  router.get('/plans', (_req: Request, res: Response) => {
    res.json({
      plans: SUBSCRIPTION_PLANS,
      paymentPolicy: {
        currency: 'USD',
        asset: 'USDT',
        network: 'BNB Smart Chain',
        networkStandard: 'BEP-20',
        paymentType: 'On-chain cryptocurrency deposits only',
        paymentMethodLabel: 'USDT — BNB Smart Chain (BEP-20)',
        billingMode:
          (process.env.BILLING_MODE ?? 'sandbox').toLowerCase() === 'production'
            ? 'production'
            : 'sandbox',
        sandboxNotice: 'DEMO PAYMENT — NO REAL CRYPTO TRANSFER',
      },
      adminAuthStatus: getAdminAuthStatus(),
    });
  });

  // 2. Trader Auth Routes
  router.post(
    '/auth/demo-session',
    demoSessionLimiter,
    (_req: Request, res: Response) => {
      const demoUser = ensureDemoTraderUser();
      const session = issueSessionToken(demoUser);
      res.json({
        token: session.token,
        user: {
          id: demoUser.id,
          email: demoUser.email,
          displayName: demoUser.displayName,
          role: demoUser.role,
        },
      });
    },
  );

  router.post('/auth/register', registerLimiter, (req: Request, res: Response) => {
    const { email, password, displayName } = req.body ?? {};
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res
        .status(400)
        .json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const normEmail = email.trim().toLowerCase();
    if (findUserByEmail(normEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hashHex, saltHex } = hashPassword(password);
    const createdUser = mutateBillingDb((db) => {
      const now = new Date().toISOString();
      const safeName =
        typeof displayName === 'string' && displayName.trim().length > 0
          ? displayName.trim().slice(0, 60)
          : normEmail.split('@')[0];
      const user = {
        id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        email: normEmail,
        displayName: safeName,
        role: 'user' as const,
        passwordHash: hashHex,
        passwordSalt: saltHex,
        createdAt: now,
      };
      db.users.push(user);
      db.subscriptions.push({
        id: `sub-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        userEmail: user.email,
        planId: 'free',
        status: 'Free',
        billingPeriod: 'monthly',
        startedAt: now,
        expiresAt: null,
        cancelledAt: null,
        updatedAt: now,
      });
      appendAuditLog(db, {
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: 'user',
        action: 'USER_REGISTERED',
        targetUserId: user.id,
        details: 'Registered new MyTradeMetrics billing account on Free plan.',
      });
      return user;
    });

    const session = issueSessionToken(createdUser);
    res.status(201).json({
      token: session.token,
      user: {
        id: createdUser.id,
        email: createdUser.email,
        displayName: createdUser.displayName,
        role: createdUser.role,
      },
    });
  });

  router.post('/auth/login', loginLimiter, (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    if (!isValidEmail(email) || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const user = findUserByEmail(email);
    if (
      !user ||
      user.role !== 'user' ||
      !user.passwordHash ||
      !user.passwordSalt ||
      !verifyPassword(password, user.passwordHash, user.passwordSalt)
    ) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const session = issueSessionToken(user);
    res.json({
      token: session.token,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      },
    });
  });

  router.post('/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) revokeSessionToken(token);
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.billingSession!;
    res.json({
      user: {
        id: session.userId,
        email: session.email,
        displayName: session.displayName,
        role: session.role,
      },
    });
  });

  // 3. Authenticated User Subscription & Entitlements
  router.get('/subscription', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.billingSession!;
    const sub =
      expireSubscriptionIfElapsed(session.userId) ??
      ensureUserSubscription(session.userId, session.email);
    const effectivePlanId = resolveEffectivePlanId(sub);
    const effectivePlan = getPlanById(effectivePlanId) ?? SUBSCRIPTION_PLANS[0];

    // Expire any stale open orders belonging to this user
    const rawOrders = getOrdersForUser(session.userId);
    const orders = rawOrders.map((o) => expireOrderIfElapsed(o.id) ?? o);

    res.json({
      subscription: sub,
      effectivePlanId,
      plan: effectivePlan,
      entitlements: effectivePlan.entitlements,
      orders,
    });
  });

  router.post('/entitlements/check', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.billingSession!;
    const sub =
      expireSubscriptionIfElapsed(session.userId) ??
      ensureUserSubscription(session.userId, session.email);
    const { feature, requestedAccounts, requestedPsychologyEntries } = req.body ?? {};

    if (typeof feature === 'string') {
      const check = evaluateFeatureEntitlement(sub, feature as FeatureKey);
      res.json(check);
      return;
    }
    if (typeof requestedAccounts === 'number' && Number.isFinite(requestedAccounts)) {
      const check = evaluateAccountLimitEntitlement(sub, requestedAccounts);
      res.json(check);
      return;
    }
    if (
      typeof requestedPsychologyEntries === 'number' &&
      Number.isFinite(requestedPsychologyEntries)
    ) {
      const check = evaluatePsychologyLimitEntitlement(sub, requestedPsychologyEntries);
      res.json(check);
      return;
    }

    res.status(400).json({
      error:
        'Provide feature, requestedAccounts, or requestedPsychologyEntries to check.',
    });
  });

  router.post('/subscription/downgrade', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.billingSession!;
    const { targetPlanId } = req.body ?? {};
    if (!isValidPlanId(targetPlanId)) {
      res.status(400).json({ error: 'Invalid target plan ID.' });
      return;
    }

    const currentSub = ensureUserSubscription(session.userId, session.email);
    if (getPlanRank(targetPlanId) >= getPlanRank(currentSub.planId) && targetPlanId !== 'free') {
      res.status(400).json({
        error:
          'Upgrades to paid tiers require a confirmed USDT (BEP-20) checkout order.',
      });
      return;
    }

    if (targetPlanId !== 'free') {
      res.status(400).json({
        error:
          'Downgrading between paid tiers requires checkout for the next billing cycle or downgrading to Free.',
      });
      return;
    }

    const updated = mutateBillingDb((db) => {
      const target = db.subscriptions.find((s) => s.userId === session.userId);
      const now = new Date().toISOString();
      if (!target) throw new Error('Subscription not found.');
      target.planId = 'free';
      target.status = 'Free';
      target.expiresAt = null;
      target.cancelledAt = null;
      target.updatedAt = now;
      appendAuditLog(db, {
        actorUserId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: 'SUBSCRIPTION_DOWNGRADED_FREE',
        targetUserId: session.userId,
        details: 'Subscription downgraded to Free plan.',
      });
      return target;
    });

    res.json({ subscription: updated });
  });

  router.post('/subscription/cancel', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.billingSession!;
    const sub =
      expireSubscriptionIfElapsed(session.userId) ??
      ensureUserSubscription(session.userId, session.email);
    if (sub.planId === 'free' && (sub.status === 'Free' || sub.status === 'Pending')) {
      res.status(400).json({ error: 'No active sandbox subscription to cancel.' });
      return;
    }
    if (sub.status === 'Cancelled') {
      res.status(400).json({ error: 'Subscription is already cancelled.' });
      return;
    }

    const updated = mutateBillingDb((db) => {
      const target = db.subscriptions.find((s) => s.userId === session.userId);
      if (!target) throw new Error('Subscription not found.');
      const now = new Date().toISOString();
      target.status = 'Cancelled';
      target.cancelledAt = now;
      target.updatedAt = now;
      appendAuditLog(db, {
        actorUserId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: 'SUBSCRIPTION_CANCELLED',
        targetUserId: session.userId,
        details: `Cancelled ${target.planId} (${target.billingPeriod}) subscription.`,
      });
      return target;
    });

    res.json({ subscription: updated });
  });

  // 4. Payment Orders & Sandbox Checkout
  router.post('/orders', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.billingSession!;
    const { planId, billingPeriod } = req.body ?? {};

    if (!isValidPlanId(planId) || planId === 'free') {
      res.status(400).json({
        error:
          planId === 'free'
            ? 'Free plan does not require a crypto checkout order. Use downgrade to switch to Free.'
            : 'Invalid planId. Expected starter, pro, or elite.',
      });
      return;
    }
    if (!isValidBillingPeriod(billingPeriod)) {
      res.status(400).json({
        error: 'Invalid billingPeriod. Expected "monthly" or "annual".',
      });
      return;
    }

    const plan = getPlanById(planId)!;
    const usdAmount = getPlanPriceUsd(plan, billingPeriod);
    const provider = getActivePaymentProvider();
    const depositSpec = provider.createDepositSession(usdAmount);

    const now = new Date().toISOString();
    const orderId = `MTM-ORD-${now.slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const order: PaymentOrder = {
      id: orderId,
      userId: session.userId,
      userEmail: session.email,
      planId,
      billingPeriod,
      usdAmount,
      usdtAmount: depositSpec.usdtAmount,
      currency: 'USD',
      asset: 'USDT',
      network: 'BNB Smart Chain',
      networkStandard: 'BEP-20',
      paymentMethodLabel: 'USDT — BNB Smart Chain (BEP-20)',
      mode: 'sandbox',
      depositAddressLabel: depositSpec.depositAddressLabel,
      depositAddressPlaceholder: depositSpec.depositAddressPlaceholder,
      status: 'Awaiting Payment',
      statusReason:
        'Awaiting USDT (BEP-20) deposit confirmation in sandbox mode. No real crypto transfer occurs.',
      sandboxReference: null,
      createdAt: now,
      expiresAt: depositSpec.expiresAt,
      updatedAt: now,
      confirmedAt: null,
    };

    mutateBillingDb((db) => {
      db.orders.unshift(order);
      const sub = db.subscriptions.find((s) => s.userId === session.userId);
      if (sub && sub.status === 'Free') {
        sub.status = 'Pending';
        sub.updatedAt = now;
      }
      appendAuditLog(db, {
        actorUserId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: 'ORDER_CREATED',
        targetOrderId: order.id,
        targetUserId: session.userId,
        details: `Created sandbox checkout order ${order.id} for ${plan.name} (${billingPeriod}) — $${usdAmount.toFixed(
          2,
        )} USD / ${depositSpec.usdtAmount.toFixed(2)} USDT (BEP-20).`,
      });
    });

    res.status(201).json({ order });
  });

  router.get('/orders/:orderId', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.billingSession!;
    const order = expireOrderIfElapsed(String(req.params.orderId ?? ''));
    if (!order) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }
    if (order.userId !== session.userId && session.role !== 'admin') {
      res.status(403).json({
        error: 'Forbidden: you may only access your own payment orders.',
      });
      return;
    }
    res.json({ order });
  });

  router.post(
    '/orders/:orderId/cancel',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const session = req.billingSession!;
      const orderId = String(req.params.orderId ?? '');
      const existing = expireOrderIfElapsed(orderId);
      if (!existing) {
        res.status(404).json({ error: 'Payment order not found.' });
        return;
      }
      if (existing.userId !== session.userId && session.role !== 'admin') {
        res.status(403).json({
          error: 'Forbidden: cannot cancel another user’s payment order.',
        });
        return;
      }
      if (
        existing.status === 'Subscription Active' ||
        existing.status === 'Payment Confirmed' ||
        existing.status === 'Payment Failed' ||
        existing.status === 'Payment Expired' ||
        existing.status === 'Payment Cancelled'
      ) {
        res.status(400).json({
          error: `Order is already finalized (${existing.status}) and cannot be cancelled.`,
        });
        return;
      }

      const provider = getActivePaymentProvider();
      const verification = provider.verifySandboxTransition(existing, 'cancel');

      const updatedOrder = mutateBillingDb((db) => {
        const target = db.orders.find((o) => o.id === orderId);
        if (!target) throw new Error('Order not found.');
        const now = new Date().toISOString();
        target.status = verification.nextStatus;
        target.statusReason = verification.statusReason;
        target.updatedAt = now;

        const sub = db.subscriptions.find((s) => s.userId === target.userId);
        if (sub && sub.status === 'Pending') {
          sub.status = sub.planId === 'free' ? 'Free' : 'Cancelled';
          sub.updatedAt = now;
        }
        appendAuditLog(db, {
          actorUserId: session.userId,
          actorEmail: session.email,
          actorRole: session.role,
          action: 'ORDER_CANCELLED',
          targetOrderId: target.id,
          targetUserId: target.userId,
          details: `Cancelled payment order ${target.id}.`,
        });
        return target;
      });

      res.json({ order: updatedOrder });
    },
  );

  // Development-only Sandbox Payment Simulator (server-validated state transitions)
  router.post('/sandbox/simulate', requireAuth, (req: AuthedRequest, res: Response) => {
    const mode = (process.env.BILLING_MODE ?? 'sandbox').toLowerCase();
    if (mode === 'production') {
      res.status(403).json({
        error: 'Sandbox payment simulator is disabled in production mode.',
      });
      return;
    }

    const session = req.billingSession!;
    const { orderId, action } = req.body ?? {};
    const validActions: SandboxSimulationAction[] = [
      'pending',
      'confirm',
      'fail',
      'expire',
      'cancel',
    ];
    if (typeof orderId !== 'string' || !validActions.includes(action)) {
      res.status(400).json({
        error: 'Valid orderId and simulation action (pending|confirm|fail|expire|cancel) required.',
      });
      return;
    }

    const existing = expireOrderIfElapsed(orderId);
    if (!existing) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }
    if (existing.userId !== session.userId && session.role !== 'admin') {
      res.status(403).json({
        error: 'Forbidden: cannot simulate payment for another user’s order.',
      });
      return;
    }

    if (
      existing.status === 'Subscription Active' ||
      existing.status === 'Payment Confirmed' ||
      existing.status === 'Payment Failed' ||
      existing.status === 'Payment Expired' ||
      existing.status === 'Payment Cancelled'
    ) {
      res.status(400).json({
        error: `Order ${existing.id} is already finalized (${existing.status}). Start a new checkout order to retry.`,
      });
      return;
    }

    const provider = getActivePaymentProvider();
    let verification;
    try {
      verification = provider.verifySandboxTransition(existing, action);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid sandbox transition.',
      });
      return;
    }

    const outcome = mutateBillingDb((db) => {
      const target = db.orders.find((o) => o.id === orderId);
      if (!target) throw new Error('Order not found.');
      const now = new Date();
      const nowIso = now.toISOString();

      target.status = verification.nextStatus;
      target.statusReason = verification.statusReason;
      target.sandboxReference = verification.sandboxReference;
      target.updatedAt = nowIso;

      let sub = db.subscriptions.find((s) => s.userId === target.userId) ?? null;
      if (verification.activateSubscription) {
        target.confirmedAt = nowIso;
        const durationDays = target.billingPeriod === 'annual' ? 365 : 30;
        const expiresIso =
          target.planId === 'free'
            ? null
            : new Date(
                now.getTime() + durationDays * 24 * 60 * 60 * 1000,
              ).toISOString();

        if (!sub) {
          sub = {
            id: `sub-${Date.now()}`,
            userId: target.userId,
            userEmail: target.userEmail,
            planId: target.planId,
            status: 'Active (Sandbox)',
            billingPeriod: target.billingPeriod,
            startedAt: nowIso,
            expiresAt: expiresIso,
            cancelledAt: null,
            updatedAt: nowIso,
          };
          db.subscriptions.push(sub);
        } else {
          sub.planId = target.planId;
          sub.status = 'Active (Sandbox)';
          sub.billingPeriod = target.billingPeriod;
          sub.startedAt = nowIso;
          sub.expiresAt = expiresIso;
          sub.cancelledAt = null;
          sub.updatedAt = nowIso;
        }
      } else if (
        (action === 'fail' || action === 'expire' || action === 'cancel') &&
        sub &&
        sub.status === 'Pending'
      ) {
        sub.status = sub.planId === 'free' ? 'Free' : 'Expired';
        sub.updatedAt = nowIso;
      }

      appendAuditLog(db, {
        actorUserId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: `SANDBOX_SIM_${action.toUpperCase()}`,
        targetOrderId: target.id,
        targetUserId: target.userId,
        details: `Sandbox verification transitioned order ${target.id} to "${target.status}".`,
      });

      return { order: target, subscription: sub };
    });

    res.json(outcome);
  });

  // 5. Admin Authentication & Admin-Only Billing Dashboard Routes
  router.get('/admin/status', (_req: Request, res: Response) => {
    res.json(getAdminAuthStatus());
  });

  // First-run admin claim when ADMIN_PASSCODE env var is unset in non-production environments
  router.post('/admin/claim', adminClaimLimiter, (req: Request, res: Response) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({
        error:
          'First-run admin claiming is disabled in production. Configure ADMIN_PASSCODE in server environment variables.',
      });
      return;
    }

    const status = getAdminAuthStatus();
    if (!status.requiresFirstRunClaim) {
      res.status(409).json({
        error:
          'Admin access is already configured. Please sign in with the admin passcode.',
      });
      return;
    }

    const { password, email } = req.body ?? {};
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({
        error: 'Admin password must be at least 8 characters long.',
      });
      return;
    }

    const adminEmail =
      typeof email === 'string' && isValidEmail(email)
        ? email.trim().toLowerCase()
        : 'admin@mytrademetrics.local';

    const { hashHex, saltHex } = hashPassword(password);
    mutateBillingDb((db) => {
      if (db.adminCredential) {
        throw new Error('Admin credential already claimed.');
      }
      const now = new Date().toISOString();
      db.adminCredential = {
        passwordHash: hashHex,
        passwordSalt: saltHex,
        claimedAt: now,
        claimedByEmail: adminEmail,
      };
      appendAuditLog(db, {
        actorUserId: 'usr-billing-admin',
        actorEmail: adminEmail,
        actorRole: 'admin',
        action: 'ADMIN_CREDENTIAL_CLAIMED',
        details: 'First-run billing administrator credential claimed and hashed on server.',
      });
    });

    const adminUser = getOrProvisionUserAdminRecord(adminEmail);
    const session = issueSessionToken(adminUser);

    res.status(201).json({
      token: session.token,
      user: {
        id: adminUser.id,
        email: adminUser.email,
        displayName: adminUser.displayName,
        role: adminUser.role,
      },
    });
  });

  router.post('/admin/login', adminLoginLimiter, (req: Request, res: Response) => {
    const isProd = process.env.NODE_ENV === 'production';
    const envPass = (process.env.ADMIN_PASSCODE ?? '').trim();

    if (isProd && envPass.length === 0) {
      res.status(503).json({
        error:
          'Administrator login is disabled: ADMIN_PASSCODE secret must be configured on the server in production.',
      });
      return;
    }

    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || passcode.length === 0) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }

    const db = getBillingDb();

    let authorized = false;
    let adminEmail = 'admin@mytrademetrics.local';

    if (envPass.length > 0) {
      // Configured env var always takes precedence
      authorized = verifyPlaintextSecret(passcode, envPass);
    } else if (!isProd && db.adminCredential) {
      authorized = verifyPassword(
        passcode,
        db.adminCredential.passwordHash,
        db.adminCredential.passwordSalt,
      );
      adminEmail = db.adminCredential.claimedByEmail;
    } else {
      res.status(409).json({
        error: 'Admin credential has not been claimed yet. Complete first-run setup first.',
      });
      return;
    }

    if (!authorized) {
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    const adminUser = getOrProvisionUserAdminRecord(adminEmail);
    const session = issueSessionToken(adminUser);

    mutateBillingDb((state) => {
      appendAuditLog(state, {
        actorUserId: adminUser.id,
        actorEmail: adminUser.email,
        actorRole: 'admin',
        action: 'ADMIN_LOGIN',
        details: 'Authenticated administrator session opened.',
      });
    });

    res.json({
      token: session.token,
      user: {
        id: adminUser.id,
        email: adminUser.email,
        displayName: adminUser.displayName,
        role: adminUser.role,
      },
    });
  });

  router.get('/admin/overview', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const snapshotDb = getBillingDb();
    // Refresh expiration status for both orders and elapsed subscriptions before returning
    snapshotDb.orders.forEach((o) => {
      expireOrderIfElapsed(o.id);
    });
    snapshotDb.subscriptions.forEach((s) => {
      expireSubscriptionIfElapsed(s.userId);
    });
    const db = getBillingDb();
    const orders = db.orders;
    const pendingOrders = orders.filter(
      (o) => o.status === 'Awaiting Payment' || o.status === 'Payment Pending',
    );
    const failedOrders = orders.filter(
      (o) =>
        o.status === 'Payment Failed' ||
        o.status === 'Payment Expired' ||
        o.status === 'Payment Cancelled',
    );

    const sanitizedUsers = db.users.map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      role: u.role,
      createdAt: u.createdAt,
    }));

    res.json({
      users: sanitizedUsers,
      subscriptions: db.subscriptions,
      orders,
      pendingOrders,
      failedOrders,
      auditLogs: db.auditLogs,
      summary: {
        totalUsers: sanitizedUsers.length,
        activePaidSubscriptions: db.subscriptions.filter(
          (s) =>
            (s.status === 'Active' || s.status === 'Active (Sandbox)') &&
            s.planId !== 'free',
        ).length,
        pendingTransactions: pendingOrders.length,
        failedOrExpiredTransactions: failedOrders.length,
        confirmedSandboxVolumeUsd: orders
          .filter(
            (o) =>
              o.status === 'Subscription Active' || o.status === 'Payment Confirmed',
          )
          .reduce((sum, o) => sum + o.usdAmount, 0),
      },
    });
  });

  // Admin-only subscription cancellation for sandbox management
  router.post(
    '/admin/subscriptions/:userId/cancel',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const session = req.billingSession!;
      const targetUserId = String(req.params.userId ?? '');
      const existingSub = getSubscriptionForUser(targetUserId);
      if (!existingSub) {
        res.status(404).json({ error: 'Subscription not found for user.' });
        return;
      }
      if (
        existingSub.planId === 'free' &&
        (existingSub.status === 'Free' || existingSub.status === 'Pending')
      ) {
        res.status(400).json({
          error: 'Cannot cancel a Free tier subscription without an active paid plan.',
        });
        return;
      }
      if (existingSub.status === 'Cancelled') {
        res.status(400).json({ error: 'Subscription is already cancelled.' });
        return;
      }

      const updated = mutateBillingDb((db) => {
        const sub = db.subscriptions.find((s) => s.userId === targetUserId);
        if (!sub) throw new Error('Subscription not found.');
        const now = new Date().toISOString();
        sub.status = 'Cancelled';
        sub.cancelledAt = now;
        sub.updatedAt = now;
        appendAuditLog(db, {
          actorUserId: session.userId,
          actorEmail: session.email,
          actorRole: 'admin',
          action: 'ADMIN_CANCELLED_SUBSCRIPTION',
          targetUserId,
          details: `Administrator cancelled ${sub.userEmail} sandbox subscription (${sub.planId} · ${sub.billingPeriod}).`,
        });
        return sub;
      });

      res.json({ subscription: updated });
    },
  );

  // Also allow checking findUserById sanity in case needed by admin lookup
  router.get('/admin/users/:userId', requireAdmin, (req: AuthedRequest, res: Response) => {
    const user = findUserById(String(req.params.userId ?? ''));
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        createdAt: user.createdAt,
      },
      subscription: getSubscriptionForUser(user.id),
      orders: getOrdersForUser(user.id),
    });
  });

  return router;
}
