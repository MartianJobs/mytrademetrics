import crypto from 'node:crypto';
import type { PaymentOrder, PaymentStatus } from './types.ts';

export type SandboxSimulationAction =
  | 'pending'
  | 'confirm'
  | 'fail'
  | 'expire'
  | 'cancel';

export interface DepositSessionSpec {
  depositAddressLabel: 'TEST DEPOSIT ADDRESS — SANDBOX ONLY';
  depositAddressPlaceholder: string;
  usdtAmount: number;
  expiresAt: string;
  mode: 'sandbox';
}

export interface PaymentVerificationResult {
  nextStatus: PaymentStatus;
  statusReason: string;
  sandboxReference: string | null;
  verifiedBy: 'sandbox_verifier';
  activateSubscription: boolean;
}

/**
 * Modular payment provider abstraction so a compliant production USDT (BEP-20)
 * processor can be plugged in later without touching subscription or entitlement logic.
 */
export interface CryptoPaymentProvider {
  readonly mode: 'sandbox' | 'production';
  createDepositSession(usdAmount: number): DepositSessionSpec;
  verifySandboxTransition(
    order: PaymentOrder,
    action: SandboxSimulationAction,
  ): PaymentVerificationResult;
}

/**
 * Development-only sandbox provider.
 * - Never generates real blockchain addresses or 0x mainnet hashes
 * - Never holds private keys or seed phrases
 * - Never claims real on-chain settlement
 */
export class SandboxUsdtBep20Provider implements CryptoPaymentProvider {
  readonly mode = 'sandbox' as const;

  createDepositSession(usdAmount: number): DepositSessionSpec {
    // 1:1 USD-pegged reference equivalent in sandbox
    const usdtAmount = Number(usdAmount.toFixed(2));
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    return {
      depositAddressLabel: 'TEST DEPOSIT ADDRESS — SANDBOX ONLY',
      depositAddressPlaceholder:
        usdtAmount <= 0
          ? 'SANDBOX-FREE-TIER-NO-ONCHAIN-DEPOSIT-REQUIRED'
          : 'SANDBOX-BEP20-TEST-DEPOSIT-REFERENCE-ONLY-NO-REAL-FUNDS',
      usdtAmount,
      expiresAt,
      mode: 'sandbox',
    };
  }

  verifySandboxTransition(
    order: PaymentOrder,
    action: SandboxSimulationAction,
  ): PaymentVerificationResult {
    const simRef = `SIM-BEP20-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

    if (
      order.status === 'Subscription Active' ||
      order.status === 'Payment Confirmed' ||
      order.status === 'Payment Failed' ||
      order.status === 'Payment Expired' ||
      order.status === 'Payment Cancelled'
    ) {
      throw new Error(
        `Sandbox order ${order.id} is already finalized (${order.status}). Create a new checkout order to retry.`,
      );
    }

    switch (action) {
      case 'pending':
        return {
          nextStatus: 'Payment Pending',
          statusReason:
            'Sandbox transfer submitted and awaiting simulated BEP-20 confirmation.',
          sandboxReference: simRef,
          verifiedBy: 'sandbox_verifier',
          activateSubscription: false,
        };
      case 'confirm':
        return {
          nextStatus: 'Subscription Active',
          statusReason:
            'Sandbox payment verified on server. Subscription status updated to Active (Sandbox).',
          sandboxReference: order.sandboxReference ?? simRef,
          verifiedBy: 'sandbox_verifier',
          activateSubscription: true,
        };
      case 'fail':
        return {
          nextStatus: 'Payment Failed',
          statusReason:
            'Simulated deposit verification failed (insufficient sandbox amount or mismatched network).',
          sandboxReference: order.sandboxReference ?? simRef,
          verifiedBy: 'sandbox_verifier',
          activateSubscription: false,
        };
      case 'expire':
        return {
          nextStatus: 'Payment Expired',
          statusReason:
            'Payment window elapsed before confirmation in sandbox mode. Generate a fresh order to retry.',
          sandboxReference: order.sandboxReference,
          verifiedBy: 'sandbox_verifier',
          activateSubscription: false,
        };
      case 'cancel':
        return {
          nextStatus: 'Payment Cancelled',
          statusReason:
            'Order cancelled prior to settlement. No subscription change applied.',
          sandboxReference: order.sandboxReference,
          verifiedBy: 'sandbox_verifier',
          activateSubscription: false,
        };
    }
  }
}

export class ProductionUsdtBep20ProviderStub {
  readonly mode = 'production' as const;

  createDepositSession(): never {
    throw new Error(
      'Production crypto deposits are disabled in this development build.',
    );
  }
}

export function getActivePaymentProvider(): CryptoPaymentProvider {
  const configuredMode = (process.env.BILLING_MODE ?? 'sandbox').toLowerCase();
  if (configuredMode === 'production') {
    throw new Error(
      'Production payment mode is intentionally disabled until a compliant processor is wired.',
    );
  }
  return new SandboxUsdtBep20Provider();
}
