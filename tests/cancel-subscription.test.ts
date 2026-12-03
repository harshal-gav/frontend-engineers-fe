/**
 * tests/cancel-subscription.test.ts
 *
 * Automated unit tests for PayPal subscription cancellation logic.
 *
 * Usage:
 *   npx tsx tests/cancel-subscription.test.ts
 */

import { cancelPayPalSubscription, getPayPalApiUrl } from "../src/lib/paypal";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

function makeResponse(status: number, body?: unknown): Response {
  const raw = body === undefined ? null : typeof body === "string" ? body : JSON.stringify(body);
  return new Response(raw, {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function runTests() {
  console.log("Running PayPal Cancellation Tests...\n");

  const origClientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
  const origSecret = process.env.PAYPAL_SECRET_KEY;
  const origMode = process.env.PAYPAL_MODE;

  process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID = "test-client-id";
  process.env.PAYPAL_SECRET_KEY = "test-secret";

  try {
    // 1. Mode normalization
    process.env.PAYPAL_MODE = " live ";
    assert(getPayPalApiUrl() === "https://api-m.paypal.com", "getPayPalApiUrl handles whitespace around live");

    process.env.PAYPAL_MODE = "sandbox";
    assert(getPayPalApiUrl() === "https://api-m.sandbox.paypal.com", "getPayPalApiUrl uses sandbox URL");

    // 2. Active subscription cancels cleanly with 204
    const mockSuccessFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/oauth2/token")) {
        return makeResponse(200, { access_token: "tok_123" });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-ACTIVE123/cancel") && init?.method === "POST") {
        return makeResponse(204);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const resActive = await cancelPayPalSubscription("I-ACTIVE123", "cancel", mockSuccessFetch);
    assert(resActive.ok === true && resActive.alreadyCancelled === false, "Active subscription cancels with 204");

    // 3. Already CANCELLED in PayPal (POST returns 422, GET returns CANCELLED)
    const mockAlreadyCancelledFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/oauth2/token")) {
        return makeResponse(200, { access_token: "tok_123" });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-CANCELLED/cancel") && init?.method === "POST") {
        return makeResponse(422, {
          name: "UNPROCESSABLE_ENTITY",
          details: [{ issue: "SUBSCRIPTION_STATUS_INVALID" }],
        });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-CANCELLED") && init?.method === "GET") {
        return makeResponse(200, { id: "I-CANCELLED", status: "CANCELLED" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const resAlreadyCancelled = await cancelPayPalSubscription(" I-CANCELLED ", "cancel", mockAlreadyCancelledFetch);
    assert(
      resAlreadyCancelled.ok === true &&
        resAlreadyCancelled.alreadyCancelled === true &&
        resAlreadyCancelled.paypalStatus === "CANCELLED" &&
        resAlreadyCancelled.revokeImmediately === false,
      "Already-cancelled PayPal subscription succeeds idempotently without immediate revocation"
    );

    // 4. EXPIRED in PayPal (POST returns 422, GET returns EXPIRED)
    const mockExpiredFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/oauth2/token")) {
        return makeResponse(200, { access_token: "tok_123" });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-EXPIRED/cancel")) {
        return makeResponse(422, { name: "UNPROCESSABLE_ENTITY" });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-EXPIRED") && init?.method === "GET") {
        return makeResponse(200, { id: "I-EXPIRED", status: "EXPIRED" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const resExpired = await cancelPayPalSubscription("I-EXPIRED", "cancel", mockExpiredFetch);
    assert(
      resExpired.ok === true &&
        resExpired.alreadyCancelled === true &&
        resExpired.paypalStatus === "EXPIRED" &&
        resExpired.revokeImmediately === true,
      "Expired PayPal subscription marks immediate revocation"
    );

    // 5. Subscription NOT_FOUND (404) in current PayPal mode
    const mockNotFoundFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/oauth2/token")) {
        return makeResponse(200, { access_token: "tok_123" });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-MISSING/cancel")) {
        return makeResponse(404, { name: "RESOURCE_NOT_FOUND" });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-MISSING") && init?.method === "GET") {
        return makeResponse(404, { name: "RESOURCE_NOT_FOUND" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const resNotFound = await cancelPayPalSubscription("I-MISSING", "cancel", mockNotFoundFetch);
    assert(
      resNotFound.ok === true &&
        resNotFound.alreadyCancelled === true &&
        resNotFound.paypalStatus === "NOT_FOUND",
      "Missing PayPal subscription syncs local cancellation cleanly"
    );

    // 6. Still ACTIVE in PayPal when cancel fails -> returns ok: false
    const mockStillActiveFailureFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/v1/oauth2/token")) {
        return makeResponse(200, { access_token: "tok_123" });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-STUCK/cancel")) {
        return makeResponse(500, { message: "PayPal internal failure" });
      }
      if (url.endsWith("/v1/billing/subscriptions/I-STUCK") && init?.method === "GET") {
        return makeResponse(200, { id: "I-STUCK", status: "ACTIVE" });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const resStillActive = await cancelPayPalSubscription("I-STUCK", "cancel", mockStillActiveFailureFetch);
    assert(
      resStillActive.ok === false && resStillActive.upstreamStatus === 500,
      "Active PayPal subscription that rejects cancel returns failure"
    );

    console.log("\n🎉 All PayPal Cancellation tests passed successfully!");
  } finally {
    process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID = origClientId;
    process.env.PAYPAL_SECRET_KEY = origSecret;
    process.env.PAYPAL_MODE = origMode;
  }
}

runTests().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
