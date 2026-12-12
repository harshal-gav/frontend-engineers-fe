import type { firestore } from 'firebase-admin';

export interface DodoWebhookPayloadData {
  uid?: string;
  payment_id?: string;
  subscription_id?: string;
  checkout_session_id?: string;
  refund_id?: string;
  dispute_id?: string;
  status?: string;
  next_billing_date?: string;
  cancel_at_next_billing_date?: boolean;
  total_amount?: number;
  amount?: number;
  currency?: string;
  error_code?: string | null;
  error_message?: string | null;
  reason?: string | null;
  remarks?: string | null;
  is_partial?: boolean;
  metadata?: {
    uid?: string;
    type?: string;
  };
  customer?: {
    email?: string;
  };
}

export interface DodoWebhookPayload {
  type: string;
  data: DodoWebhookPayloadData;
}

export interface DodoWebhookDeps {
  db: firestore.Firestore;
  getUserByEmail?: (email: string) => Promise<{ uid: string } | null>;
  now?: () => Date;
}

const PROCESSING_GRACE_HOURS = 72;
const PROCESSING_GRACE_MS = PROCESSING_GRACE_HOURS * 60 * 60 * 1000;

const REVOCATION_STATUSES = new Set([
  'failed',
  'expired',
  'on_hold',
  'paused',
  'past_due',
]);

export function parseExpiryDate(expiresAt: unknown): Date | null {
  if (!expiresAt) return null;
  if (typeof expiresAt === 'string' || expiresAt instanceof Date) {
    const parsed = new Date(expiresAt);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const maybeTimestamp = expiresAt as { toDate?: () => Date };
  if (typeof maybeTimestamp.toDate === 'function') {
    const parsed = maybeTimestamp.toDate();
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function hasActiveExpiry(expiresAt: unknown, now: Date): boolean {
  const parsed = parseExpiryDate(expiresAt);
  return parsed !== null && parsed > now;
}

export function computeExpiresAt(nextBillingDate: string | undefined, now: Date): string {
  if (nextBillingDate) {
    const nextDate = new Date(nextBillingDate);
    if (!Number.isNaN(nextDate.getTime()) && nextDate > now) {
      return nextDate.toISOString();
    }
  }
  return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
}

function isCurrentDodoSubscription(
  userData: firestore.DocumentData | undefined,
  subscriptionId: string | undefined
): boolean {
  if (!userData?.dodoSubscriptionId) return true;
  return Boolean(subscriptionId && userData.dodoSubscriptionId === subscriptionId);
}

async function resolveUserId(
  payloadData: DodoWebhookPayloadData,
  deps: DodoWebhookDeps
): Promise<string | null> {
  const metadata = payloadData?.metadata || {};
  if (metadata.uid) return metadata.uid;

  if (payloadData?.customer?.email && deps.getUserByEmail) {
    try {
      const userRecord = await deps.getUserByEmail(payloadData.customer.email);
      if (userRecord?.uid) {
        return userRecord.uid;
      }
    } catch {
      console.warn(`Could not find Firebase user by email: ${payloadData.customer.email}`);
    }
  }

  if (payloadData?.subscription_id) {
    try {
      const userQuery = await deps.db
        .collection('users')
        .where('dodoSubscriptionId', '==', payloadData.subscription_id)
        .limit(1)
        .get();
      if (!userQuery.empty) {
        return userQuery.docs[0].id;
      }
    } catch {
      console.warn(`Could not find Firebase user by dodoSubscriptionId: ${payloadData.subscription_id}`);
    }
  }

  return null;
}

async function revokeProAccess(
  db: firestore.Firestore,
  uid: string,
  paymentStatus: string,
  now: Date,
  extraFields: Record<string, unknown> = {}
): Promise<void> {
  await db.collection('users').doc(uid).set(
    {
      isPremium: false,
      isSubscribed: false,
      isEmployer: false,
      subscriptionExpiresAt: null,
      processingGraceApplied: false,
      subscriptionPaymentStatus: paymentStatus,
      updatedAt: now,
      ...extraFields,
    },
    { merge: true }
  );
}

async function grantProAccess(
  db: firestore.Firestore,
  uid: string,
  params: {
    isEmployer: boolean;
    subscriptionId?: string;
    paymentStatus: string;
    expiresAt: string;
    lastPaymentAt?: string;
    now: Date;
  }
): Promise<void> {
  await db.collection('users').doc(uid).set(
    {
      isPremium: true,
      isSubscribed: true,
      isEmployer: params.isEmployer,
      ...(params.isEmployer && { role: 'employer' }),
      ...(params.subscriptionId && { dodoSubscriptionId: params.subscriptionId }),
      paymentGateway: 'dodo',
      subscriptionPaymentStatus: params.paymentStatus,
      subscriptionExpiresAt: params.expiresAt,
      processingGraceApplied: false,
      ...(params.lastPaymentAt && { lastPaymentAt: params.lastPaymentAt }),
      cancel_at_period_end: false,
      updatedAt: params.now,
    },
    { merge: true }
  );
}

export async function handleDodoWebhookPayload(
  payload: DodoWebhookPayload,
  deps: DodoWebhookDeps
): Promise<void> {
  const now = deps.now ? deps.now() : new Date();
  const payloadData = payload.data || {};
  const uid = await resolveUserId(payloadData, deps);

  if (!uid) {
    console.warn(
      'Dodo Webhook received, but no UID found in metadata, customer email, or subscriptionId',
      payloadData
    );
    return;
  }

  const metadata = payloadData.metadata || {};
  const existingUserDoc = await deps.db.collection('users').doc(uid).get();
  const existingUserData = existingUserDoc.data();
  const isEmployer =
    metadata.type === 'employer' ||
    existingUserData?.isEmployer === true ||
    existingUserData?.role === 'employer';

  switch (payload.type) {
    case 'payment.succeeded': {
      await grantProAccess(deps.db, uid, {
        isEmployer,
        subscriptionId: payloadData.subscription_id,
        paymentStatus: 'succeeded',
        expiresAt: computeExpiresAt(payloadData.next_billing_date, now),
        lastPaymentAt: now.toISOString(),
        now,
      });

      await deps.db
        .collection('dodo_transactions')
        .doc(payloadData.payment_id || `pmt_${now.getTime()}`)
        .set(
          {
            uid,
            status: 'succeeded',
            amount: payloadData.total_amount ?? null,
            currency: payloadData.currency ?? null,
            subscriptionId: payloadData.subscription_id || null,
            createdAt: now,
            eventType: payload.type,
          },
          { merge: true }
        );
      break;
    }

    case 'payment.failed':
    case 'payment.cancelled': {
      const pmtStatus = payload.type.split('.')[1];
      await deps.db
        .collection('dodo_transactions')
        .doc(payloadData.payment_id || `pmt_${pmtStatus}_${now.getTime()}`)
        .set(
          {
            uid,
            status: pmtStatus,
            amount: payloadData.total_amount ?? null,
            currency: payloadData.currency ?? null,
            subscriptionId: payloadData.subscription_id || null,
            errorCode: payloadData.error_code || null,
            errorMessage: payloadData.error_message || null,
            createdAt: now,
            eventType: payload.type,
          },
          { merge: true }
        );

      const matchesCurrentSub = Boolean(
        payloadData.subscription_id &&
          existingUserData?.dodoSubscriptionId === payloadData.subscription_id
      );
      const hasNoActiveSubscription =
        !existingUserData?.dodoSubscriptionId &&
        !existingUserData?.paypalSubscriptionId &&
        !existingUserData?.payuSubscriptionId;

      if (matchesCurrentSub || hasNoActiveSubscription) {
        const validExpiry = hasActiveExpiry(existingUserData?.subscriptionExpiresAt, now);
        const alreadyFailing =
          existingUserData?.subscriptionPaymentStatus === 'failed' ||
          existingUserData?.subscriptionPaymentStatus === 'on_hold';

        if (!validExpiry || alreadyFailing || existingUserData?.processingGraceApplied === true) {
          await revokeProAccess(deps.db, uid, pmtStatus, now);
        } else {
          await deps.db.collection('users').doc(uid).set(
            {
              subscriptionPaymentStatus: pmtStatus,
              updatedAt: now,
            },
            { merge: true }
          );
        }
      }
      break;
    }

    case 'subscription.active':
    case 'subscription.renewed': {
      if (payloadData.status === 'active') {
        await grantProAccess(deps.db, uid, {
          isEmployer,
          subscriptionId: payloadData.subscription_id,
          paymentStatus: 'active',
          expiresAt: computeExpiresAt(payloadData.next_billing_date, now),
          now,
        });

        await deps.db
          .collection('dodo_transactions')
          .doc(payloadData.subscription_id || `sub_${now.getTime()}`)
          .set(
            {
              uid,
              status: 'active',
              subscriptionId: payloadData.subscription_id || null,
              createdAt: now,
              eventType: payload.type,
            },
            { merge: true }
          );
      } else {
        console.warn(
          `Ignoring ${payload.type} for ${payloadData.subscription_id} because status is '${payloadData.status}' (not 'active')`
        );
      }
      break;
    }

    case 'subscription.updated': {
      const subStatus =
        typeof payloadData.status === 'string' ? payloadData.status.toLowerCase() : undefined;

      await deps.db
        .collection('dodo_transactions')
        .doc(`${payloadData.subscription_id}_updated_${now.getTime()}`)
        .set(
          {
            uid,
            status: subStatus || 'updated',
            subscriptionId: payloadData.subscription_id || null,
            createdAt: now,
            eventType: payload.type,
          },
          { merge: true }
        );

      const isCurrentSub = isCurrentDodoSubscription(existingUserData, payloadData.subscription_id);
      if (!isCurrentSub) {
        break;
      }

      if (subStatus === 'active') {
        // Never grant Pro access or extend subscriptionExpiresAt on subscription.updated alone:
        // Dodo emits subscription.updated(active) ahead of renewal charges that may fail seconds later.
        const hasValidPro =
          existingUserData?.isPremium === true &&
          hasActiveExpiry(existingUserData?.subscriptionExpiresAt, now);

        if (hasValidPro) {
          const cancelScheduled = payloadData.cancel_at_next_billing_date === true;
          await deps.db.collection('users').doc(uid).set(
            {
              subscriptionPaymentStatus: 'active',
              ...(typeof payloadData.cancel_at_next_billing_date === 'boolean' && {
                cancel_at_period_end: cancelScheduled,
                isSubscribed: !cancelScheduled,
              }),
              updatedAt: now,
            },
            { merge: true }
          );
        }
      } else if (subStatus && REVOCATION_STATUSES.has(subStatus)) {
        await revokeProAccess(deps.db, uid, subStatus, now);
      } else if (subStatus === 'cancelled') {
        if (
          hasActiveExpiry(existingUserData?.subscriptionExpiresAt, now) &&
          payloadData.cancel_at_next_billing_date
        ) {
          await deps.db.collection('users').doc(uid).set(
            {
              isSubscribed: false,
              cancel_at_period_end: true,
              updatedAt: now,
            },
            { merge: true }
          );
        } else {
          await revokeProAccess(deps.db, uid, 'cancelled', now, {
            cancel_at_period_end: false,
          });
        }
      }
      break;
    }

    case 'subscription.cancelled':
    case 'subscription.failed':
    case 'subscription.expired': {
      const eventStatus = payload.type.split('.')[1];
      await deps.db
        .collection('dodo_transactions')
        .doc(`${payloadData.subscription_id}_${payload.type}`)
        .set(
          {
            uid,
            status: eventStatus,
            subscriptionId: payloadData.subscription_id || null,
            createdAt: now,
            eventType: payload.type,
          },
          { merge: true }
        );

      if (
        existingUserData?.dodoSubscriptionId &&
        existingUserData.dodoSubscriptionId !== payloadData.subscription_id
      ) {
        console.log(
          `Ignoring ${payload.type} for subscription ${payloadData.subscription_id} as it is not user ${uid}'s active subscription (${existingUserData.dodoSubscriptionId}).`
        );
        break;
      }

      if (payload.type === 'subscription.cancelled') {
        if (
          hasActiveExpiry(existingUserData?.subscriptionExpiresAt, now) &&
          payloadData.cancel_at_next_billing_date
        ) {
          await deps.db.collection('users').doc(uid).set(
            {
              isSubscribed: false,
              cancel_at_period_end: true,
              updatedAt: now,
            },
            { merge: true }
          );
        } else {
          await revokeProAccess(deps.db, uid, 'cancelled', now, {
            cancel_at_period_end: false,
          });
        }
      } else {
        await revokeProAccess(deps.db, uid, eventStatus, now);
      }
      break;
    }

    case 'subscription.on_hold':
    case 'subscription.paused':
    case 'subscription.past_due': {
      const subState = payload.type.split('.')[1];
      await deps.db
        .collection('dodo_transactions')
        .doc(`${payloadData.subscription_id}_${payload.type}`)
        .set(
          {
            uid,
            status: subState,
            subscriptionId: payloadData.subscription_id || null,
            createdAt: now,
            eventType: payload.type,
          },
          { merge: true }
        );

      if (isCurrentDodoSubscription(existingUserData, payloadData.subscription_id)) {
        // Subscription billing has failed or halted; revoke Pro access immediately until a new payment succeeds.
        await revokeProAccess(deps.db, uid, subState, now);
      }
      break;
    }

    case 'subscription.unpaused':
    case 'subscription.plan_changed': {
      await deps.db
        .collection('dodo_transactions')
        .doc(`${payloadData.subscription_id}_${payload.type}`)
        .set(
          {
            uid,
            status: payload.type.split('.')[1],
            subscriptionId: payloadData.subscription_id || null,
            createdAt: now,
            eventType: payload.type,
          },
          { merge: true }
        );

      if (
        payloadData.status === 'active' &&
        isCurrentDodoSubscription(existingUserData, payloadData.subscription_id) &&
        existingUserData?.isPremium === true &&
        hasActiveExpiry(existingUserData?.subscriptionExpiresAt, now)
      ) {
        await deps.db.collection('users').doc(uid).set(
          {
            isEmployer,
            ...(isEmployer && { role: 'employer' }),
            ...(payloadData.subscription_id && { dodoSubscriptionId: payloadData.subscription_id }),
            paymentGateway: 'dodo',
            subscriptionPaymentStatus: 'active',
            cancel_at_period_end: false,
            updatedAt: now,
          },
          { merge: true }
        );
      }
      break;
    }

    case 'refund.succeeded': {
      await deps.db
        .collection('dodo_transactions')
        .doc(payloadData.refund_id || `ref_${now.getTime()}`)
        .set(
          {
            uid,
            status: 'refunded',
            amount: payloadData.amount ?? null,
            currency: payloadData.currency ?? null,
            paymentId: payloadData.payment_id || null,
            reason: payloadData.reason || null,
            isPartial: payloadData.is_partial || false,
            createdAt: now,
            eventType: payload.type,
          },
          { merge: true }
        );

      if (!payloadData.is_partial) {
        await revokeProAccess(deps.db, uid, 'refunded', now);
      }
      break;
    }

    case 'dispute.opened':
    case 'dispute.lost':
    case 'dispute.accepted': {
      await deps.db
        .collection('dodo_transactions')
        .doc(payloadData.dispute_id || `disp_${now.getTime()}`)
        .set(
          {
            uid,
            status: payload.type.split('.')[1],
            amount: payloadData.amount ?? null,
            currency: payloadData.currency ?? null,
            paymentId: payloadData.payment_id || null,
            remarks: payloadData.remarks || null,
            createdAt: now,
            eventType: payload.type,
          },
          { merge: true }
        );

      await revokeProAccess(deps.db, uid, 'disputed', now);
      break;
    }

    case 'payment.processing': {
      const entityId =
        payloadData.payment_id ||
        payloadData.subscription_id ||
        payloadData.checkout_session_id ||
        `audit_${now.getTime()}`;

      await deps.db
        .collection('dodo_transactions')
        .doc(`${entityId}_${payload.type}`)
        .set(
          {
            uid,
            status: 'processing',
            eventType: payload.type,
            createdAt: now,
          },
          { merge: true }
        );

      const isActiveSubscriber =
        existingUserData?.isPremium === true &&
        Boolean(payloadData.subscription_id) &&
        isCurrentDodoSubscription(existingUserData, payloadData.subscription_id) &&
        !existingUserData?.cancel_at_period_end &&
        existingUserData?.subscriptionPaymentStatus !== 'failed' &&
        existingUserData?.subscriptionPaymentStatus !== 'on_hold';

      if (isActiveSubscriber && !existingUserData?.processingGraceApplied) {
        const graceUntil = new Date(now.getTime() + PROCESSING_GRACE_MS);
        const existingExpiry = parseExpiryDate(existingUserData?.subscriptionExpiresAt);
        const needsGraceExtension = !existingExpiry || existingExpiry < graceUntil;

        await deps.db
          .collection('users')
          .doc(uid)
          .set(
            {
              subscriptionPaymentStatus: 'processing',
              ...(needsGraceExtension && {
                subscriptionExpiresAt: graceUntil.toISOString(),
                processingGraceApplied: true,
              }),
              updatedAt: now,
            },
            { merge: true }
          );
      }
      break;
    }

    case 'abandoned_checkout.detected':
    case 'abandoned_checkout.recovered':
    case 'dunning.started':
    case 'dunning.recovered': {
      const entityId =
        payloadData.payment_id ||
        payloadData.subscription_id ||
        payloadData.checkout_session_id ||
        `audit_${now.getTime()}`;

      await deps.db
        .collection('dodo_transactions')
        .doc(`${entityId}_${payload.type}`)
        .set(
          {
            uid,
            status: payload.type.split('.')[1] || payload.type,
            eventType: payload.type,
            createdAt: now,
          },
          { merge: true }
        );
      break;
    }

    default:
      console.log(`Unhandled event type: ${payload.type}`);
  }
}
