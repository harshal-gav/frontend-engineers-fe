import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

// In a real production app, you should verify the PayPal webhook signature.
// For now, this handles PayPal subscription lifecycle events.

async function findUserDocBySubscription(
  db: ReturnType<typeof getAdminDb>,
  subscriptionId?: string,
  customId?: string
) {
  if (subscriptionId) {
    const usersSnapshot = await db
      .collection('users')
      .where('paypalSubscriptionId', '==', subscriptionId)
      .limit(1)
      .get();

    if (!usersSnapshot.empty) {
      return usersSnapshot.docs[0];
    }
  }

  if (customId) {
    const userDoc = await db.collection('users').doc(customId).get();
    if (userDoc.exists) {
      return userDoc;
    }
  }

  return null;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { event_type, resource } = body;
    const db = getAdminDb();

    const resourceStatus = typeof resource?.status === 'string' ? resource.status.toUpperCase() : undefined;

    const isActivationEvent =
      event_type === 'BILLING.SUBSCRIPTION.ACTIVATED' ||
      (event_type === 'BILLING.SUBSCRIPTION.UPDATED' && (!resourceStatus || resourceStatus === 'ACTIVE'));

    const isCancellationEvent =
      event_type === 'BILLING.SUBSCRIPTION.CANCELLED' ||
      (event_type === 'BILLING.SUBSCRIPTION.UPDATED' && resourceStatus === 'CANCELLED');

    const isTerminationEvent =
      event_type === 'BILLING.SUBSCRIPTION.SUSPENDED' ||
      event_type === 'BILLING.SUBSCRIPTION.EXPIRED' ||
      (event_type === 'BILLING.SUBSCRIPTION.UPDATED' &&
        (resourceStatus === 'SUSPENDED' || resourceStatus === 'EXPIRED'));

    if (isActivationEvent) {
      const planId = resource?.plan_id;
      const customId = resource?.custom_id; // we passed user.uid in custom_id

      if (customId) {
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const isEmployer = planId === process.env.NEXT_PUBLIC_PAYPAL_EMPLOYER_PLAN_ID;

        // 1. Update the user document
        await db.collection('users').doc(customId).set(
          {
            isPremium: true,
            isSubscribed: true,
            isEmployer: isEmployer,
            ...(isEmployer && { role: 'employer' }),
            paypalSubscriptionId: resource.id,
            paymentGateway: 'paypal',
            subscriptionExpiresAt: expiresAt,
            cancel_at_period_end: false,
            updatedAt: new Date(),
          },
          { merge: true }
        );

        // 2. Save the transaction record for idempotency and analytics
        await db.collection('paypal_transactions').doc(`${resource.id}_${event_type}`).set(
          {
            uid: customId,
            status: 'activated',
            planId: planId,
            subscriptionId: resource.id,
            amount: isEmployer ? '99.00' : '9.00',
            currency: 'USD',
            createdAt: new Date(),
            eventType: event_type,
          },
          { merge: true }
        );
      }
    } else if (event_type === 'PAYMENT.SALE.COMPLETED') {
      // This event fires when a recurring payment is successfully charged
      const subscriptionId = resource?.billing_agreement_id;
      const userDoc = await findUserDocBySubscription(db, subscriptionId, resource?.custom_id);

      if (userDoc) {
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

        await userDoc.ref.set(
          {
            isPremium: true,
            isSubscribed: true,
            subscriptionExpiresAt: expiresAt,
            cancel_at_period_end: false,
            updatedAt: new Date(),
          },
          { merge: true }
        );

        // Log recurring payment transaction idempotently
        await db.collection('paypal_transactions').doc(`${resource.id || subscriptionId}_sale`).set(
          {
            uid: userDoc.id,
            status: 'sale_completed',
            subscriptionId: subscriptionId,
            transactionId: resource.id,
            amount: resource.amount?.total || '0.00',
            currency: resource.amount?.currency || 'USD',
            createdAt: new Date(),
            eventType: event_type,
          },
          { merge: true }
        );
      }
    } else if (isCancellationEvent) {
      const subscriptionId = resource?.id;
      const userDoc = await findUserDocBySubscription(db, subscriptionId, resource?.custom_id);

      if (userDoc) {
        const userData = userDoc.data();
        const expiresAt = userData?.subscriptionExpiresAt;
        // Retain access until the paid period expires
        const hasRemainingTime = expiresAt ? new Date(expiresAt) > new Date() : false;

        await userDoc.ref.set(
          {
            isSubscribed: false,
            cancel_at_period_end: true,
            isPremium: hasRemainingTime,
            updatedAt: new Date(),
          },
          { merge: true }
        );

        await db.collection('paypal_transactions').doc(`${subscriptionId}_cancelled`).set(
          {
            uid: userDoc.id,
            status: 'cancelled',
            subscriptionId: subscriptionId,
            createdAt: new Date(),
            eventType: event_type,
          },
          { merge: true }
        );
      }
    } else if (isTerminationEvent) {
      const subscriptionId = resource?.id;
      const userDoc = await findUserDocBySubscription(db, subscriptionId, resource?.custom_id);

      if (userDoc) {
        await userDoc.ref.set(
          {
            isSubscribed: false,
            isPremium: false,
            isEmployer: false,
            cancel_at_period_end: true,
            updatedAt: new Date(),
          },
          { merge: true }
        );

        const resolvedStatus =
          event_type === 'BILLING.SUBSCRIPTION.EXPIRED' || resourceStatus === 'EXPIRED'
            ? 'expired'
            : 'suspended';

        await db
          .collection('paypal_transactions')
          .doc(`${subscriptionId}_${resolvedStatus}`)
          .set(
            {
              uid: userDoc.id,
              status: resolvedStatus,
              subscriptionId: subscriptionId,
              createdAt: new Date(),
              eventType: event_type,
            },
            { merge: true }
          );
      }
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error('Error in PayPal webhook:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
