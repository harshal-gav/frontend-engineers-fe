import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { cancelPayPalSubscription } from '@/lib/paypal';
import DodoPayments from 'dodopayments';

function computeHasRemainingTime(expiresAt: unknown): boolean {
  if (!expiresAt) return false;
  if (typeof expiresAt === 'string' || expiresAt instanceof Date) {
    const date = new Date(expiresAt);
    return !Number.isNaN(date.getTime()) && date > new Date();
  }
  const maybeTimestamp = expiresAt as { toDate?: () => Date };
  if (typeof maybeTimestamp.toDate === 'function') {
    return maybeTimestamp.toDate() > new Date();
  }
  return false;
}

async function syncCancelledUserDoc(
  adminDb: ReturnType<typeof getAdminDb>,
  uid: string,
  userData: FirebaseFirestore.DocumentData | undefined,
  revokeImmediately = false
) {
  const hasRemainingTime = !revokeImmediately && computeHasRemainingTime(userData?.subscriptionExpiresAt);
  await adminDb.collection('users').doc(uid).set(
    {
      cancel_at_period_end: true,
      isSubscribed: false,
      isPremium: hasRemainingTime,
      ...(revokeImmediately && { isEmployer: false }),
      updatedAt: new Date(),
    },
    { merge: true }
  );
}

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const token = authHeader.split('Bearer ')[1];
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    const decodedToken = await adminAuth.verifyIdToken(token);
    const uid = decodedToken.uid;

    const userDoc = await adminDb.collection('users').doc(uid).get();
    if (!userDoc.exists) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const userData = userDoc.data();
    const paymentGateway =
      userData?.paymentGateway ||
      (userData?.dodoSubscriptionId && !userData?.paypalSubscriptionId ? 'dodo' : 'paypal');

    if (paymentGateway === 'paypal') {
      const subscriptionId =
        typeof userData?.paypalSubscriptionId === 'string'
          ? userData.paypalSubscriptionId.trim()
          : '';

      if (!subscriptionId) {
        return NextResponse.json({ error: 'No active PayPal subscription found' }, { status: 400 });
      }

      const result = await cancelPayPalSubscription(subscriptionId);
      if (result.ok) {
        await syncCancelledUserDoc(adminDb, uid, userData, result.revokeImmediately);
        return NextResponse.json({
          success: true,
          alreadyCancelled: result.alreadyCancelled,
          cancel_at_period_end: true,
          subscriptionExpiresAt: userData?.subscriptionExpiresAt || null,
        });
      }

      return NextResponse.json(
        { error: 'Failed to cancel subscription with PayPal', details: result.details },
        { status: 502 }
      );
    } else if (paymentGateway === 'dodo') {
      const subscriptionId =
        typeof userData?.dodoSubscriptionId === 'string'
          ? userData.dodoSubscriptionId.trim()
          : '';

      if (!subscriptionId) {
        return NextResponse.json({ error: 'No active Dodo subscription found' }, { status: 400 });
      }

      const dodoClient = new DodoPayments({
        bearerToken: process.env.DODO_PAYMENTS_API_KEY,
        environment: 'live_mode',
      });

      let revokeImmediately = false;
      let alreadyCancelled = false;

      try {
        await dodoClient.subscriptions.update(subscriptionId, {
          cancel_at_next_billing_date: true,
        });
      } catch (err) {
        console.error('Failed to cancel Dodo subscription upstream:', err);
        try {
          const existing = await dodoClient.subscriptions.retrieve(subscriptionId);
          if (
            existing.status === 'cancelled' ||
            existing.status === 'expired' ||
            existing.cancel_at_next_billing_date
          ) {
            alreadyCancelled = true;
            revokeImmediately = existing.status === 'expired';
          } else {
            return NextResponse.json(
              { error: 'Failed to cancel subscription with Dodo Payments' },
              { status: 502 }
            );
          }
        } catch (retrieveErr) {
          console.error('Failed to inspect Dodo subscription after cancel error:', retrieveErr);
          return NextResponse.json(
            { error: 'Failed to cancel subscription with Dodo Payments' },
            { status: 502 }
          );
        }
      }

      await syncCancelledUserDoc(adminDb, uid, userData, revokeImmediately);
      return NextResponse.json({
        success: true,
        alreadyCancelled,
        cancel_at_period_end: true,
        subscriptionExpiresAt: userData?.subscriptionExpiresAt || null,
        message: 'Subscription cancelled successfully.',
      });
    }

    return NextResponse.json({ error: 'Unknown payment gateway' }, { status: 400 });
  } catch (error) {
    console.error('Error in cancel-subscription:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
