/**
 * tests/dodo-webhook.test.ts
 *
 * Automated unit tests for Dodo webhook lifecycle handling.
 *
 * Usage:
 *   npx tsx tests/dodo-webhook.test.ts
 */

import type { firestore } from 'firebase-admin';
import { handleDodoWebhookPayload } from '../src/lib/dodo-webhook';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

class MockFirestore {
  collections = new Map<string, Map<string, Record<string, unknown>>>();

  seed(col: string, id: string, data: Record<string, unknown>) {
    if (!this.collections.has(col)) {
      this.collections.set(col, new Map());
    }
    this.collections.get(col)!.set(id, { ...data });
  }

  getDoc(col: string, id: string): Record<string, unknown> | undefined {
    return this.collections.get(col)?.get(id);
  }

  collection(colName: string) {
    if (!this.collections.has(colName)) {
      this.collections.set(colName, new Map());
    }
    const store = this.collections.get(colName)!;

    return {
      doc: (id: string) => ({
        get: async () => {
          const val = store.get(id);
          return {
            id,
            exists: val !== undefined,
            data: () => (val ? { ...val } : undefined),
          };
        },
        set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
          const prev = opts?.merge ? store.get(id) || {} : {};
          store.set(id, { ...prev, ...data });
        },
      }),
      where: (field: string, op: string, value: unknown) => ({
        limit: (n: number) => ({
          get: async () => {
            const matches: Array<{ id: string; data: () => Record<string, unknown> }> = [];
            for (const [docId, docData] of store.entries()) {
              if (op === '==' && docData[field] === value) {
                matches.push({ id: docId, data: () => ({ ...docData }) });
                if (matches.length >= n) break;
              }
            }
            return {
              empty: matches.length === 0,
              docs: matches,
            };
          },
        }),
      }),
    };
  }
}

async function runTests() {
  console.log('Running Dodo Webhook Tests...\n');

  // 1. Initial checkout: subscription.updated(active) must NOT grant Pro without payment.succeeded
  {
    const mockDb = new MockFirestore();
    const t0 = new Date('2026-12-06T10:00:00.000Z');
    mockDb.seed('users', 'u1', { email: 'u1@example.com', isPremium: false, isSubscribed: false });

    await handleDodoWebhookPayload(
      {
        type: 'subscription.updated',
        data: {
          subscription_id: 'sub_1',
          status: 'active',
          next_billing_date: '2027-01-05T10:00:00.000Z',
          metadata: { uid: 'u1' },
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => t0 }
    );

    const afterUpdated = mockDb.getDoc('users', 'u1');
    assert(
      afterUpdated?.isPremium === false && afterUpdated?.subscriptionExpiresAt === undefined,
      'subscription.updated(active) does not grant Pro access to unpaid user'
    );

    // Then payment.succeeded arrives -> grants Pro access
    await handleDodoWebhookPayload(
      {
        type: 'payment.succeeded',
        data: {
          payment_id: 'pay_1',
          subscription_id: 'sub_1',
          total_amount: 900,
          currency: 'USD',
          next_billing_date: '2027-01-05T10:00:00.000Z',
          metadata: { uid: 'u1' },
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => t0 }
    );

    const afterPaid = mockDb.getDoc('users', 'u1');
    assert(
      afterPaid?.isPremium === true &&
        afterPaid?.isSubscribed === true &&
        afterPaid?.subscriptionExpiresAt === '2027-01-05T10:00:00.000Z' &&
        afterPaid?.lastPaymentAt === t0.toISOString(),
      'payment.succeeded grants Pro access and records subscriptionExpiresAt and lastPaymentAt'
    );
  }

  // 2. Failed renewal sequence (the production bug):
  //    subscription.updated(active) -> payment.failed -> subscription.on_hold -> subscription.updated(on_hold)
  {
    const mockDb = new MockFirestore();
    const origExpiry = '2026-12-06T10:00:00.000Z';
    const renewalTime = new Date('2026-12-06T10:00:10.000Z');
    mockDb.seed('users', 'u2', {
      email: 'u2@example.com',
      isPremium: true,
      isSubscribed: true,
      isEmployer: false,
      dodoSubscriptionId: 'sub_2',
      paymentGateway: 'dodo',
      subscriptionExpiresAt: origExpiry,
      subscriptionPaymentStatus: 'active',
    });

    // Step A: Dodo sends subscription.updated(active) with next month's billing date before charging
    await handleDodoWebhookPayload(
      {
        type: 'subscription.updated',
        data: {
          subscription_id: 'sub_2',
          status: 'active',
          next_billing_date: '2027-01-06T10:00:00.000Z',
          metadata: { uid: 'u2' },
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => renewalTime }
    );

    const afterPreChargeUpdate = mockDb.getDoc('users', 'u2');
    assert(
      afterPreChargeUpdate?.subscriptionExpiresAt === origExpiry,
      'subscription.updated(active) does NOT extend subscriptionExpiresAt ahead of payment'
    );

    // Step B: Charge fails -> payment.failed
    await handleDodoWebhookPayload(
      {
        type: 'payment.failed',
        data: {
          payment_id: 'pay_fail_2',
          subscription_id: 'sub_2',
          total_amount: 900,
          currency: 'USD',
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => renewalTime }
    );

    const afterFail = mockDb.getDoc('users', 'u2');
    assert(
      afterFail?.isPremium === false &&
        afterFail?.isSubscribed === false &&
        afterFail?.subscriptionExpiresAt === null &&
        afterFail?.subscriptionPaymentStatus === 'failed',
      'payment.failed revokes Pro access when prior period expired'
    );

    // Step C: Even if prior expiry had 10 minutes left, subscription.on_hold revokes immediately
    mockDb.seed('users', 'u2_early', {
      email: 'u2e@example.com',
      isPremium: true,
      isSubscribed: true,
      isEmployer: true,
      dodoSubscriptionId: 'sub_2e',
      subscriptionExpiresAt: '2026-12-06T10:15:00.000Z',
    });

    await handleDodoWebhookPayload(
      {
        type: 'subscription.on_hold',
        data: {
          subscription_id: 'sub_2e',
          status: 'on_hold',
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => renewalTime }
    );

    const afterOnHold = mockDb.getDoc('users', 'u2_early');
    assert(
      afterOnHold?.isPremium === false &&
        afterOnHold?.isSubscribed === false &&
        afterOnHold?.isEmployer === false &&
        afterOnHold?.subscriptionExpiresAt === null &&
        afterOnHold?.subscriptionPaymentStatus === 'on_hold',
      'subscription.on_hold immediately revokes Pro and Employer access'
    );
  }

  // 3. subscription.updated(on_hold) also revokes access
  {
    const mockDb = new MockFirestore();
    const now = new Date('2026-12-06T10:00:00.000Z');
    mockDb.seed('users', 'u3', {
      isPremium: true,
      isSubscribed: true,
      dodoSubscriptionId: 'sub_3',
      subscriptionExpiresAt: '2026-12-20T10:00:00.000Z',
    });

    await handleDodoWebhookPayload(
      {
        type: 'subscription.updated',
        data: { subscription_id: 'sub_3', status: 'on_hold' },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => now }
    );

    const afterHoldUpdate = mockDb.getDoc('users', 'u3');
    assert(
      afterHoldUpdate?.isPremium === false &&
        afterHoldUpdate?.isSubscribed === false &&
        afterHoldUpdate?.subscriptionPaymentStatus === 'on_hold',
      'subscription.updated(on_hold) revokes Pro access'
    );
  }

  // 4. Failed second checkout must NOT revoke an existing active subscription
  {
    const mockDb = new MockFirestore();
    const now = new Date('2026-12-06T10:00:00.000Z');
    mockDb.seed('users', 'u4', {
      isPremium: true,
      isSubscribed: true,
      dodoSubscriptionId: 'sub_existing',
      subscriptionExpiresAt: '2026-12-25T10:00:00.000Z',
      subscriptionPaymentStatus: 'succeeded',
    });

    await handleDodoWebhookPayload(
      {
        type: 'payment.failed',
        data: {
          payment_id: 'pay_other',
          subscription_id: 'sub_new_failed',
          metadata: { uid: 'u4' },
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => now }
    );

    const afterOtherFail = mockDb.getDoc('users', 'u4');
    assert(
      afterOtherFail?.isPremium === true &&
        afterOtherFail?.dodoSubscriptionId === 'sub_existing',
      'Failure on a different subscription ID does not revoke existing active subscription'
    );
  }

  // 5. subscription.cancelled with cancel_at_next_billing_date keeps access until period end
  {
    const mockDb = new MockFirestore();
    const now = new Date('2026-12-06T10:00:00.000Z');
    mockDb.seed('users', 'u5', {
      isPremium: true,
      isSubscribed: true,
      dodoSubscriptionId: 'sub_5',
      subscriptionExpiresAt: '2026-12-20T10:00:00.000Z',
    });

    await handleDodoWebhookPayload(
      {
        type: 'subscription.cancelled',
        data: {
          subscription_id: 'sub_5',
          cancel_at_next_billing_date: true,
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => now }
    );

    const afterCancel = mockDb.getDoc('users', 'u5');
    assert(
      afterCancel?.isPremium === true &&
        afterCancel?.isSubscribed === false &&
        afterCancel?.cancel_at_period_end === true,
      'subscription.cancelled at period end retains isPremium until expiry while setting isSubscribed=false'
    );
  }

  // 6. payment.processing grants 72h grace to existing Pro subscriber, revokes immediately if payment.failed follows, and clears flag on payment.succeeded
  {
    const mockDb = new MockFirestore();
    const t0 = new Date('2026-12-11T08:48:38.000Z');
    mockDb.seed('users', 'u6', {
      email: 'u6@example.com',
      isPremium: true,
      isSubscribed: true,
      dodoSubscriptionId: 'sub_6',
      subscriptionExpiresAt: '2026-12-11T08:48:26.000Z',
      subscriptionPaymentStatus: 'active',
    });
    mockDb.seed('users', 'u6_unpaid', {
      email: 'u6u@example.com',
      isPremium: false,
      isSubscribed: false,
    });

    await handleDodoWebhookPayload(
      {
        type: 'payment.processing',
        data: {
          payment_id: 'pay_proc_6',
          subscription_id: 'sub_6',
          metadata: { uid: 'u6' },
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => t0 }
    );

    const afterProcessing = mockDb.getDoc('users', 'u6');
    assert(
      afterProcessing?.isPremium === true &&
        afterProcessing?.subscriptionPaymentStatus === 'processing' &&
        afterProcessing?.processingGraceApplied === true &&
        afterProcessing?.subscriptionExpiresAt === '2026-12-14T08:48:38.000Z',
      'payment.processing grants 72h grace extension to existing renewing subscriber'
    );

    // Unpaid user does not get Pro access from payment.processing
    await handleDodoWebhookPayload(
      {
        type: 'payment.processing',
        data: {
          payment_id: 'pay_proc_unpaid',
          subscription_id: 'sub_unpaid',
          metadata: { uid: 'u6_unpaid' },
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => t0 }
    );
    assert(
      mockDb.getDoc('users', 'u6_unpaid')?.isPremium === false,
      'Unpaid user does not receive Pro access from payment.processing'
    );

    // payment.failed immediately revokes if processingGraceApplied is true
    const tFail = new Date('2026-12-11T12:00:00.000Z');
    await handleDodoWebhookPayload(
      {
        type: 'payment.failed',
        data: {
          payment_id: 'pay_proc_6',
          subscription_id: 'sub_6',
          metadata: { uid: 'u6' },
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => tFail }
    );
    const afterGraceFail = mockDb.getDoc('users', 'u6');
    assert(
      afterGraceFail?.isPremium === false &&
        afterGraceFail?.processingGraceApplied === false &&
        afterGraceFail?.subscriptionPaymentStatus === 'failed',
      'payment.failed revokes immediately when access was on processing grace'
    );

    // payment.succeeded clears processingGraceApplied
    mockDb.seed('users', 'u6_ok', {
      isPremium: true,
      isSubscribed: true,
      dodoSubscriptionId: 'sub_6_ok',
      subscriptionPaymentStatus: 'processing',
      processingGraceApplied: true,
      subscriptionExpiresAt: '2026-12-14T08:48:38.000Z',
    });
    const tSuccess = new Date('2026-12-13T02:00:00.000Z');
    await handleDodoWebhookPayload(
      {
        type: 'payment.succeeded',
        data: {
          payment_id: 'pay_ok_6',
          subscription_id: 'sub_6_ok',
          next_billing_date: '2027-01-11T08:48:26.000Z',
          metadata: { uid: 'u6_ok' },
        },
      },
      { db: mockDb as unknown as firestore.Firestore, now: () => tSuccess }
    );
    const afterSuccess = mockDb.getDoc('users', 'u6_ok');
    assert(
      afterSuccess?.isPremium === true &&
        afterSuccess?.processingGraceApplied === false &&
        afterSuccess?.subscriptionExpiresAt === '2027-01-11T08:48:26.000Z',
      'payment.succeeded clears processingGraceApplied and sets next billing date'
    );
  }

  console.log('\n🎉 All Dodo Webhook tests passed successfully!');
}

runTests().catch((err) => {
  console.error('Test runner failed:', err);
  process.exit(1);
});
