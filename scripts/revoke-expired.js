const admin = require('firebase-admin');

const REVOCATION_PAYMENT_STATUSES = new Set([
  'on_hold',
  'failed',
  'expired',
  'paused',
  'past_due',
  'refunded',
  'disputed',
  'revoked_unpaid',
]);

function parseExpiryDate(expiresAt) {
  if (!expiresAt) return null;
  if (typeof expiresAt === 'string' || expiresAt instanceof Date) {
    const parsed = new Date(expiresAt);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof expiresAt.toDate === 'function') {
    const parsed = expiresAt.toDate();
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof expiresAt._seconds === 'number') {
    const parsed = new Date(expiresAt._seconds * 1000);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof expiresAt.seconds === 'number') {
    const parsed = new Date(expiresAt.seconds * 1000);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function shouldRevokeUser(userData, now = new Date()) {
  if (!userData) return { revoke: false, reason: null };

  // Never auto-revoke manual admin accounts
  if (userData.paymentGateway === 'admin') {
    return { revoke: false, reason: null };
  }

  const expiresAt = parseExpiryDate(userData.subscriptionExpiresAt);
  if (expiresAt !== null && expiresAt < now) {
    return { revoke: true, reason: 'expired', expiresAt };
  }

  const paymentStatus =
    typeof userData.subscriptionPaymentStatus === 'string'
      ? userData.subscriptionPaymentStatus.toLowerCase()
      : '';
  if (REVOCATION_PAYMENT_STATUSES.has(paymentStatus)) {
    return { revoke: true, reason: paymentStatus, expiresAt };
  }

  return { revoke: false, reason: null };
}

async function revokeExpiredUsers(db, options = {}) {
  const now = options.now || new Date();
  const dryRun = Boolean(options.dryRun);

  const [premiumSnapshot, subscribedSnapshot] = await Promise.all([
    db.collection('users').where('isPremium', '==', true).get(),
    db.collection('users').where('isSubscribed', '==', true).get(),
  ]);

  const candidateDocs = new Map();
  for (const doc of [...premiumSnapshot.docs, ...subscribedSnapshot.docs]) {
    candidateDocs.set(doc.id, doc.data());
  }

  let revokedCount = 0;

  for (const [uid, data] of candidateDocs.entries()) {
    const decision = shouldRevokeUser(data, now);
    if (!decision.revoke) continue;

    const expiryLabel = decision.expiresAt ? decision.expiresAt.toISOString() : 'none';
    console.log(
      `User ${uid} (${data.email || 'no email'}) flagged for revocation (reason=${decision.reason}, expiresAt=${expiryLabel}).`
    );

    if (!dryRun) {
      await db.collection('users').doc(uid).set(
        {
          isPremium: false,
          isSubscribed: false,
          isEmployer: false,
          subscriptionExpiresAt: null,
          subscriptionPaymentStatus:
            typeof data.subscriptionPaymentStatus === 'string' &&
            REVOCATION_PAYMENT_STATUSES.has(data.subscriptionPaymentStatus.toLowerCase())
              ? data.subscriptionPaymentStatus.toLowerCase()
              : 'expired',
          updatedAt: now,
        },
        { merge: true }
      );
    }

    revokedCount++;
  }

  console.log(
    `\n${dryRun ? '[DRY RUN] Would revoke' : 'Successfully revoked'} Pro access for ${revokedCount} user(s).`
  );
  return { checkedCount: candidateDocs.size, revokedCount };
}

function initFirestoreFromEnv() {
  if (!admin.apps.length) {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error(
        'Missing Firebase Admin credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).'
      );
    }

    admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });
  }
  return admin.firestore();
}

async function main() {
  try {
    try {
      require('dotenv').config({ path: '.env.local' });
      require('dotenv').config({ path: '.env' });
    } catch {
      // dotenv is optional when env vars are already injected (e.g. GitHub Actions)
    }

    const dryRun = process.argv.includes('--dry-run');
    const db = initFirestoreFromEnv();
    await revokeExpiredUsers(db, { dryRun });
  } catch (err) {
    console.error('❌ Revoke expired script failed:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  REVOCATION_PAYMENT_STATUSES,
  parseExpiryDate,
  shouldRevokeUser,
  revokeExpiredUsers,
};
