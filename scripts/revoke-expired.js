const admin = require('firebase-admin');
let DodoPayments = null;
try {
  DodoPayments = require('dodopayments');
} catch {
  // Optional when running without dodopayments installed
}

const PROCESSING_GRACE_HOURS = 72;
const PROCESSING_GRACE_MS = PROCESSING_GRACE_HOURS * 60 * 60 * 1000;
const DODO_SYNC_PAYMENT_MAX_AGE_MS = 10 * 24 * 60 * 60 * 1000;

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

  const paymentStatus =
    typeof userData.subscriptionPaymentStatus === 'string'
      ? userData.subscriptionPaymentStatus.toLowerCase()
      : '';

  const expiresAt = parseExpiryDate(userData.subscriptionExpiresAt);
  if (expiresAt !== null && expiresAt < now) {
    // Allow a single bounded grace window when a non-cancelled renewal is processing
    if (
      paymentStatus === 'processing' &&
      !userData.cancel_at_period_end &&
      !userData.processingGraceApplied &&
      now.getTime() - expiresAt.getTime() <= PROCESSING_GRACE_MS
    ) {
      return { revoke: false, reason: 'processing_grace', expiresAt };
    }

    return { revoke: true, reason: 'expired', expiresAt };
  }

  if (REVOCATION_PAYMENT_STATUSES.has(paymentStatus)) {
    return { revoke: true, reason: paymentStatus, expiresAt };
  }

  return { revoke: false, reason: null };
}

function resolveDodoExpiredAction(dodoState, userData, now = new Date()) {
  if (!dodoState) return { action: 'revoke', reason: 'expired' };

  const subStatus =
    typeof dodoState.subscriptionStatus === 'string'
      ? dodoState.subscriptionStatus.toLowerCase()
      : '';
  const cancelScheduled = Boolean(dodoState.cancelAtNextBillingDate);
  const nextBillingDate = parseExpiryDate(dodoState.nextBillingDate);
  const latestPaymentStatus =
    typeof dodoState.latestPaymentStatus === 'string'
      ? dodoState.latestPaymentStatus.toLowerCase()
      : '';
  const latestPaymentCreatedAt = parseExpiryDate(dodoState.latestPaymentCreatedAt);
  const expiresAt = parseExpiryDate(userData?.subscriptionExpiresAt);

  if (subStatus === 'active' && !cancelScheduled) {
    // Recover missed payment.succeeded / subscription.renewed webhook for the current cycle
    if (
      latestPaymentStatus === 'succeeded' &&
      nextBillingDate &&
      nextBillingDate > now &&
      latestPaymentCreatedAt &&
      now.getTime() - latestPaymentCreatedAt.getTime() <= DODO_SYNC_PAYMENT_MAX_AGE_MS
    ) {
      return {
        action: 'sync_active',
        expiresAt: nextBillingDate,
        paymentStatus: 'succeeded',
      };
    }

    // Keep access active during a bounded grace window while a renewal charge is processing
    if (latestPaymentStatus === 'processing' && !userData?.processingGraceApplied) {
      const graceBase = latestPaymentCreatedAt || expiresAt || now;
      const graceExpiresAt = new Date(graceBase.getTime() + PROCESSING_GRACE_MS);
      if (graceExpiresAt > now) {
        return {
          action: 'grant_processing_grace',
          expiresAt: graceExpiresAt,
          paymentStatus: 'processing',
        };
      }
    }
  }

  return { action: 'revoke', reason: 'expired' };
}

async function fetchDodoSubscriptionState(dodoClient, subscriptionId) {
  const [subscription, paymentPage] = await Promise.all([
    dodoClient.subscriptions.retrieve(subscriptionId),
    dodoClient.payments.list({ subscription_id: subscriptionId, page_size: 20 }),
  ]);

  const payments =
    typeof paymentPage?.getPaginatedItems === 'function'
      ? paymentPage.getPaginatedItems()
      : Array.isArray(paymentPage?.items)
        ? paymentPage.items
        : [];

  let latestPayment = null;
  let latestCreatedMs = -Infinity;
  for (const payment of payments) {
    const createdAt = parseExpiryDate(payment?.created_at);
    const createdMs = createdAt ? createdAt.getTime() : 0;
    if (!latestPayment || createdMs >= latestCreatedMs) {
      latestPayment = payment;
      latestCreatedMs = createdMs;
    }
  }

  return {
    subscriptionStatus: subscription?.status || null,
    nextBillingDate: subscription?.next_billing_date || null,
    cancelAtNextBillingDate: Boolean(subscription?.cancel_at_next_billing_date),
    latestPaymentStatus: latestPayment?.status || null,
    latestPaymentCreatedAt: latestPayment?.created_at || null,
  };
}

function initDodoClientFromEnv() {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey || !DodoPayments) return null;
  return new DodoPayments({
    bearerToken: apiKey,
    environment: 'live_mode',
  });
}

async function revokeExpiredUsers(db, options = {}) {
  const now = options.now || new Date();
  const dryRun = Boolean(options.dryRun);
  const dodoClient = options.dodoClient || null;
  const checkDodoSubscription =
    options.checkDodoSubscription ||
    (dodoClient ? (subId) => fetchDodoSubscriptionState(dodoClient, subId) : null);

  const [premiumSnapshot, subscribedSnapshot] = await Promise.all([
    db.collection('users').where('isPremium', '==', true).get(),
    db.collection('users').where('isSubscribed', '==', true).get(),
  ]);

  const candidateDocs = new Map();
  for (const doc of [...premiumSnapshot.docs, ...subscribedSnapshot.docs]) {
    candidateDocs.set(doc.id, doc.data());
  }

  let revokedCount = 0;
  let graceExtendedCount = 0;
  let syncedCount = 0;

  for (const [uid, data] of candidateDocs.entries()) {
    const decision = shouldRevokeUser(data, now);
    if (!decision.revoke) {
      if (decision.reason === 'processing_grace') {
        const expiryLabel = decision.expiresAt ? decision.expiresAt.toISOString() : 'none';
        console.log(
          `User ${uid} (${data.email || 'no email'}) kept active during processing grace window (expiresAt=${expiryLabel}).`
        );
      }
      continue;
    }

    if (
      decision.reason === 'expired' &&
      data.paymentGateway === 'dodo' &&
      data.dodoSubscriptionId &&
      !data.cancel_at_period_end &&
      checkDodoSubscription
    ) {
      let skipRevocation = false;
      try {
        const dodoState = await checkDodoSubscription(data.dodoSubscriptionId);
        const dodoAction = resolveDodoExpiredAction(dodoState, data, now);

        if (dodoAction.action === 'grant_processing_grace') {
          const graceIso = dodoAction.expiresAt.toISOString();
          console.log(
            `User ${uid} (${data.email || 'no email'}) has Dodo renewal processing; ${dryRun ? '[DRY RUN] would grant' : 'granting'} grace until ${graceIso}.`
          );
          if (!dryRun) {
            await db.collection('users').doc(uid).set(
              {
                isPremium: true,
                isSubscribed: true,
                subscriptionPaymentStatus: 'processing',
                subscriptionExpiresAt: graceIso,
                processingGraceApplied: true,
                updatedAt: now,
              },
              { merge: true }
            );
          }
          graceExtendedCount++;
          skipRevocation = true;
        } else if (dodoAction.action === 'sync_active') {
          const nextIso = dodoAction.expiresAt.toISOString();
          console.log(
            `User ${uid} (${data.email || 'no email'}) has succeeded Dodo renewal; ${dryRun ? '[DRY RUN] would sync' : 'syncing'} subscriptionExpiresAt to ${nextIso}.`
          );
          if (!dryRun) {
            await db.collection('users').doc(uid).set(
              {
                isPremium: true,
                isSubscribed: true,
                subscriptionPaymentStatus: 'succeeded',
                subscriptionExpiresAt: nextIso,
                processingGraceApplied: false,
                updatedAt: now,
              },
              { merge: true }
            );
          }
          syncedCount++;
          skipRevocation = true;
        }
      } catch (err) {
        const elapsedMs = decision.expiresAt ? now.getTime() - decision.expiresAt.getTime() : Infinity;
        console.warn(
          `⚠️ Failed to check Dodo subscription ${data.dodoSubscriptionId} for user ${uid}:`,
          err?.message || err
        );
        if (elapsedMs <= PROCESSING_GRACE_MS) {
          console.log(
            `Skipping revocation for user ${uid} while within ${PROCESSING_GRACE_HOURS}h grace window due to Dodo lookup failure.`
          );
          skipRevocation = true;
        }
      }

      if (skipRevocation) continue;
    }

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
          processingGraceApplied: false,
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
  return { checkedCount: candidateDocs.size, revokedCount, graceExtendedCount, syncedCount };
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
    const dodoClient = initDodoClientFromEnv();
    await revokeExpiredUsers(db, { dryRun, dodoClient });
  } catch (err) {
    console.error('❌ Revoke expired script failed:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  PROCESSING_GRACE_HOURS,
  PROCESSING_GRACE_MS,
  REVOCATION_PAYMENT_STATUSES,
  parseExpiryDate,
  shouldRevokeUser,
  resolveDodoExpiredAction,
  fetchDodoSubscriptionState,
  revokeExpiredUsers,
};
