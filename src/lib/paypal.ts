export function getPayPalApiUrl(): string {
  const mode = (process.env.PAYPAL_MODE || '').trim().toLowerCase();
  return mode === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

export function parseJsonSafe(rawText: string): unknown {
  if (!rawText) return null;
  try {
    return JSON.parse(rawText);
  } catch {
    return { raw: rawText };
  }
}

export async function generatePayPalAccessToken(
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID?.trim();
  const secret = process.env.PAYPAL_SECRET_KEY?.trim();

  if (!clientId || !secret) {
    throw new Error('MISSING_API_CREDENTIALS');
  }

  const payPalApiUrl = getPayPalApiUrl();
  const auth = Buffer.from(`${clientId}:${secret}`).toString('base64');

  const response = await fetchImpl(`${payPalApiUrl}/v1/oauth2/token`, {
    method: 'POST',
    body: 'grant_type=client_credentials',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });

  const rawText = await response.text();
  const data = parseJsonSafe(rawText) as { access_token?: string } | null;

  if (!response.ok || !data?.access_token) {
    console.error('PayPal OAuth token request failed:', {
      status: response.status,
      payPalApiUrl,
      details: data,
    });
    throw new Error('Failed to generate Access Token');
  }

  return data.access_token;
}

export interface PayPalCancelResult {
  ok: boolean;
  alreadyCancelled: boolean;
  paypalStatus?: string;
  revokeImmediately?: boolean;
  upstreamStatus?: number;
  details?: unknown;
}

const INACTIVE_PAYPAL_STATUSES = new Set([
  'CANCELLED',
  'EXPIRED',
  'SUSPENDED',
  'APPROVAL_PENDING',
  'APPROVED',
]);

/**
 * Cancels a PayPal subscription and falls back to inspecting the subscription's
 * current state when PayPal rejects the cancel request (e.g. already cancelled).
 */
export async function cancelPayPalSubscription(
  subscriptionId: string,
  reason = 'User requested cancellation via profile settings',
  fetchImpl: typeof fetch = fetch
): Promise<PayPalCancelResult> {
  const trimmedId = subscriptionId.trim();
  const payPalApiUrl = getPayPalApiUrl();
  const accessToken = await generatePayPalAccessToken(fetchImpl);
  const encodedId = encodeURIComponent(trimmedId);

  const cancelRes = await fetchImpl(
    `${payPalApiUrl}/v1/billing/subscriptions/${encodedId}/cancel`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ reason }),
    }
  );

  if (cancelRes.ok || cancelRes.status === 204) {
    return {
      ok: true,
      alreadyCancelled: false,
      paypalStatus: 'CANCELLED',
      revokeImmediately: false,
    };
  }

  const cancelRaw = await cancelRes.text();
  const cancelErrorData = parseJsonSafe(cancelRaw);
  console.error('PayPal cancel subscription failed:', {
    status: cancelRes.status,
    subscriptionId: trimmedId,
    payPalApiUrl,
    details: cancelErrorData,
  });

  // Check the current subscription state in PayPal: if it is already cancelled,
  // expired, suspended, unactivated, or not found in this environment, sync
  // Firestore idempotently instead of returning HTTP 500.
  try {
    const getRes = await fetchImpl(
      `${payPalApiUrl}/v1/billing/subscriptions/${encodedId}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (getRes.ok) {
      const subData = parseJsonSafe(await getRes.text()) as { status?: string } | null;
      const status = subData?.status?.toUpperCase();

      if (status && INACTIVE_PAYPAL_STATUSES.has(status)) {
        return {
          ok: true,
          alreadyCancelled: true,
          paypalStatus: status,
          revokeImmediately: status !== 'CANCELLED',
        };
      }
    } else if (getRes.status === 404) {
      console.warn(
        `PayPal subscription ${trimmedId} was not found at ${payPalApiUrl}; syncing local cancellation.`
      );
      return {
        ok: true,
        alreadyCancelled: true,
        paypalStatus: 'NOT_FOUND',
        revokeImmediately: false,
      };
    } else {
      const getErrorData = parseJsonSafe(await getRes.text());
      console.error('PayPal subscription status check failed:', {
        status: getRes.status,
        subscriptionId: trimmedId,
        details: getErrorData,
      });
    }
  } catch (lookupError) {
    console.error('Failed to inspect PayPal subscription after cancel failure:', lookupError);
  }

  return {
    ok: false,
    alreadyCancelled: false,
    upstreamStatus: cancelRes.status,
    details: cancelErrorData,
  };
}
