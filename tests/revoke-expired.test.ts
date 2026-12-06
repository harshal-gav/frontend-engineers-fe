/**
 * tests/revoke-expired.test.ts
 *
 * Automated unit tests for scripts/revoke-expired.js.
 *
 * Usage:
 *   npx tsx tests/revoke-expired.test.ts
 */

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { parseExpiryDate, shouldRevokeUser, revokeExpiredUsers } = require('../scripts/revoke-expired');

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

  console.log('\n🎉 All Revoke Expired tests passed successfully!');
}

runTests().catch((err) => {
  console.error('Test runner failed:', err);
  process.exit(1);
});
