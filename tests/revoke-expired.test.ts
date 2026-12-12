/**
 * tests/revoke-expired.test.ts
 *
 * Automated unit tests for scripts/revoke-expired.js.
 *
 * Usage:
 *   npx tsx tests/revoke-expired.test.ts
 */

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { parseExpiryDate, shouldRevokeUser, resolveDodoExpiredAction, revokeExpiredUsers } = require('../scripts/revoke-expired');

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

class MockFirestore {
  users = new Map<string, Record<string, unknown>>();

  seed(id: string, data: Record<string, unknown>) {
    this.users.set(id, { ...data });
  }

  getUser(id: string) {
    return this.users.get(id);
  }

  collection(name: string) {
    if (name !== 'users') {
      throw new Error(`Unexpected collection: ${name}`);
    }
    return {
      doc: (id: string) => ({
        set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
          const prev = opts?.merge ? this.users.get(id) || {} : {};
          this.users.set(id, { ...prev, ...data });
        },
      }),
      where: (field: string, op: string, value: unknown) => ({
        get: async () => {
          const docs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
          for (const [id, data] of this.users.entries()) {
            if (op === '==' && data[field] === value) {
              docs.push({ id, data: () => ({ ...data }) });
            }
          }
          return { docs };
        },
      }),
    };
  }
}

async function runTests() {
  console.log('Running Revoke Expired Tests...\n');
  const now = new Date('2026-12-07T00:00:00.000Z');

  // 1. parseExpiryDate supports ISO strings, Date, Firestore Timestamps, and invalid values
  assert(
    parseExpiryDate('2026-12-06T00:00:00.000Z')?.toISOString() === '2026-12-06T00:00:00.000Z',
    'parseExpiryDate parses ISO strings'
  );
  assert(
    parseExpiryDate({ toDate: () => new Date('2026-12-05T12:00:00.000Z') })?.toISOString() ===
      '2026-12-05T12:00:00.000Z',
    'parseExpiryDate parses Firestore Timestamp objects'
  );
  assert(
    parseExpiryDate({ _seconds: 1796515200 }) instanceof Date,
    'parseExpiryDate parses serialized _seconds timestamps'
  );
  assert(parseExpiryDate('not-a-date') === null, 'parseExpiryDate returns null for invalid dates');

  // 2. shouldRevokeUser edge cases
  assert(
    shouldRevokeUser(
      { paymentGateway: 'admin', subscriptionPaymentStatus: 'failed', subscriptionExpiresAt: null },
      now
    ).revoke === false,
    'Admin account is never auto-revoked'
  );

  assert(
    shouldRevokeUser(
      {
        isPremium: true,
        subscriptionPaymentStatus: 'active',
        subscriptionExpiresAt: { toDate: () => new Date('2026-12-06T23:59:59.000Z') },
      },
      now
    ).revoke === true,
    'Expired Firestore Timestamp is flagged for revocation'
  );

  assert(
    shouldRevokeUser(
      {
        isPremium: true,
        subscriptionPaymentStatus: 'on_hold',
        subscriptionExpiresAt: '2027-01-01T00:00:00.000Z',
      },
      now
    ).revoke === true,
    'Non-admin user with on_hold status is revoked even if subscriptionExpiresAt is in the future'
  );

  assert(
    shouldRevokeUser(
      {
        isPremium: true,
        subscriptionPaymentStatus: 'succeeded',
        subscriptionExpiresAt: '2026-12-20T00:00:00.000Z',
      },
      now
    ).revoke === false,
    'Active paid user with future expiry is kept'
  );

  assert(
    shouldRevokeUser(
      {
        isPremium: true,
        subscriptionPaymentStatus: 'processing',
        cancel_at_period_end: false,
        subscriptionExpiresAt: '2026-12-05T12:00:00.000Z', // 36h before now
      },
      now
    ).revoke === false,
    'Processing renewal within 72h grace window is NOT revoked'
  );

  assert(
    shouldRevokeUser(
      {
        isPremium: true,
        subscriptionPaymentStatus: 'processing',
        cancel_at_period_end: false,
        subscriptionExpiresAt: '2026-12-03T23:59:59.000Z', // >72h before now
      },
      now
    ).revoke === true,
    'Processing renewal past 72h grace window IS revoked'
  );

  assert(
    shouldRevokeUser(
      {
        isPremium: true,
        subscriptionPaymentStatus: 'processing',
        processingGraceApplied: true,
        subscriptionExpiresAt: '2026-12-06T23:59:59.000Z',
      },
      now
    ).revoke === true,
    'Already-extended processing grace expiry is revoked without stacking another 72h'
  );

  assert(
    shouldRevokeUser(
      {
        isPremium: true,
        subscriptionPaymentStatus: 'processing',
        cancel_at_period_end: true,
        subscriptionExpiresAt: '2026-12-06T23:59:59.000Z',
      },
      now
    ).revoke === true,
    'Cancelled subscription past expiry is revoked even if status was processing'
  );

  // 3. End-to-end revokeExpiredUsers on MockFirestore
  const db = new MockFirestore();
  db.seed('expired_str', {
    email: 'expired@example.com',
    isPremium: true,
    isSubscribed: true,
    isEmployer: true,
    subscriptionExpiresAt: '2026-12-06T12:00:00.000Z',
    subscriptionPaymentStatus: 'active',
  });
  db.seed('expired_ts', {
    email: 'ts@example.com',
    isPremium: true,
    isSubscribed: false,
    subscriptionExpiresAt: { toDate: () => new Date('2026-12-01T00:00:00.000Z') },
  });
  db.seed('stuck_on_hold', {
    email: 'hold@example.com',
    isPremium: false,
    isSubscribed: true,
    subscriptionPaymentStatus: 'on_hold',
    subscriptionExpiresAt: '2027-01-01T00:00:00.000Z',
  });
  db.seed('admin_acc', {
    email: 'admin@example.com',
    isPremium: true,
    isSubscribed: true,
    isEmployer: true,
    paymentGateway: 'admin',
    subscriptionPaymentStatus: 'failed',
    subscriptionExpiresAt: null,
  });
  db.seed('valid_paid', {
    email: 'paid@example.com',
    isPremium: true,
    isSubscribed: true,
    subscriptionPaymentStatus: 'succeeded',
    subscriptionExpiresAt: '2027-01-05T00:00:00.000Z',
  });

  const result = await revokeExpiredUsers(db, { now });
  assert(
    result.checkedCount === 5 && result.revokedCount === 3,
    'revokeExpiredUsers revokes expired string, expired Timestamp, and stuck isSubscribed on_hold accounts'
  );
  assert(
    db.getUser('expired_str')?.isPremium === false &&
      db.getUser('expired_str')?.isSubscribed === false &&
      db.getUser('expired_str')?.isEmployer === false &&
      db.getUser('expired_str')?.subscriptionExpiresAt === null,
    'Revoked user has isPremium, isSubscribed, isEmployer, and subscriptionExpiresAt cleared'
  );
  assert(
    db.getUser('admin_acc')?.isPremium === true && db.getUser('valid_paid')?.isPremium === true,
    'Admin and valid paid users remain intact'
  );

  // 4. Dodo live verification during revocation: processing renewal, missed succeeded webhook, failed renewal, and API error fallback
  const dodoDb = new MockFirestore();
  dodoDb.seed('dodo_processing', {
    email: 'proc@example.com',
    isPremium: true,
    isSubscribed: true,
    paymentGateway: 'dodo',
    dodoSubscriptionId: 'sub_proc',
    subscriptionPaymentStatus: 'active',
    subscriptionExpiresAt: '2026-12-06T12:00:00.000Z',
  });
  dodoDb.seed('dodo_missed_webhook', {
    email: 'synced@example.com',
    isPremium: true,
    isSubscribed: true,
    paymentGateway: 'dodo',
    dodoSubscriptionId: 'sub_sync',
    subscriptionPaymentStatus: 'active',
    subscriptionExpiresAt: '2026-12-06T12:00:00.000Z',
  });
  dodoDb.seed('dodo_stale_processing', {
    email: 'stale@example.com',
    isPremium: true,
    isSubscribed: true,
    paymentGateway: 'dodo',
    dodoSubscriptionId: 'sub_stale',
    subscriptionPaymentStatus: 'active',
    subscriptionExpiresAt: '2026-12-02T12:00:00.000Z',
  });
  dodoDb.seed('dodo_api_err_recent', {
    email: 'recent_err@example.com',
    isPremium: true,
    isSubscribed: true,
    paymentGateway: 'dodo',
    dodoSubscriptionId: 'sub_err',
    subscriptionPaymentStatus: 'active',
    subscriptionExpiresAt: '2026-12-06T12:00:00.000Z',
  });

  const dodoStates: Record<string, Record<string, unknown>> = {
    sub_proc: {
      subscriptionStatus: 'active',
      nextBillingDate: '2027-01-06T12:00:00.000Z',
      cancelAtNextBillingDate: false,
      latestPaymentStatus: 'processing',
      latestPaymentCreatedAt: '2026-12-06T12:00:10.000Z',
    },
    sub_sync: {
      subscriptionStatus: 'active',
      nextBillingDate: '2027-01-06T12:00:00.000Z',
      cancelAtNextBillingDate: false,
      latestPaymentStatus: 'succeeded',
      latestPaymentCreatedAt: '2026-12-06T12:00:10.000Z',
    },
    sub_stale: {
      subscriptionStatus: 'active',
      nextBillingDate: '2027-01-02T12:00:00.000Z',
      cancelAtNextBillingDate: false,
      latestPaymentStatus: 'processing',
      latestPaymentCreatedAt: '2026-12-02T12:00:10.000Z',
    },
  };

  const dodoResult = await revokeExpiredUsers(dodoDb, {
    now,
    checkDodoSubscription: async (subId: string) => {
      if (subId === 'sub_err') throw new Error('Dodo 503');
      return dodoStates[subId];
    },
  });

  assert(
    dodoResult.checkedCount === 4 &&
      dodoResult.revokedCount === 1 &&
      dodoResult.graceExtendedCount === 1 &&
      dodoResult.syncedCount === 1,
    'revokeExpiredUsers handles processing grace, missed succeeded sync, stale processing revocation, and recent API error skip'
  );
  assert(
    dodoDb.getUser('dodo_processing')?.isPremium === true &&
      dodoDb.getUser('dodo_processing')?.subscriptionPaymentStatus === 'processing' &&
      dodoDb.getUser('dodo_processing')?.processingGraceApplied === true &&
      dodoDb.getUser('dodo_processing')?.subscriptionExpiresAt === '2026-12-09T12:00:10.000Z',
    'Dodo processing renewal grants temporary grace until 72h after payment creation'
  );
  assert(
    dodoDb.getUser('dodo_missed_webhook')?.isPremium === true &&
      dodoDb.getUser('dodo_missed_webhook')?.subscriptionPaymentStatus === 'succeeded' &&
      dodoDb.getUser('dodo_missed_webhook')?.subscriptionExpiresAt === '2027-01-06T12:00:00.000Z',
    'Dodo succeeded renewal with missed webhook syncs next billing date without revoking'
  );
  assert(
    dodoDb.getUser('dodo_stale_processing')?.isPremium === false &&
      dodoDb.getUser('dodo_stale_processing')?.subscriptionPaymentStatus === 'expired',
    'Dodo processing renewal older than 72h is revoked'
  );
  assert(
    dodoDb.getUser('dodo_api_err_recent')?.isPremium === true,
    'Transient Dodo API error within 72h of expiry skips revocation conservatively'
  );
  assert(
    resolveDodoExpiredAction(
      {
        subscriptionStatus: 'active',
        nextBillingDate: '2027-01-06T12:00:00.000Z',
        cancelAtNextBillingDate: false,
        latestPaymentStatus: 'succeeded',
        latestPaymentCreatedAt: '2026-11-06T12:00:00.000Z',
      },
      { subscriptionExpiresAt: '2026-12-06T12:00:00.000Z' },
      now
    ).action === 'revoke',
    'Previous-cycle succeeded payment (>10 days old) does not falsely count as current cycle renewal'
  );

  console.log('\n🎉 All Revoke Expired tests passed successfully!');
}

runTests().catch((err) => {
  console.error('Test runner failed:', err);
  process.exit(1);
});
