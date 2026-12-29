/**
 * tests/currency.test.ts
 *
 * Automated unit tests for local currency detection, live exchange-rate fetching,
 * fallback behavior, and price formatting.
 *
 * Usage:
 *   npx tsx tests/currency.test.ts
 */

import { convertUsdToLocal, PRO_PRICE_USD } from "../src/lib/currency";
import {
  COUNTRY_TO_CURRENCY,
  TIMEZONE_TO_COUNTRY,
  countryToCurrency,
  getLocalCurrencyEstimate,
  getUsdExchangeRates,
  isPrivateOrLoopbackIp,
  localeToCountry,
  lookupCountryByIp,
  resetExchangeRateCacheForTests,
  resolveCountryFromHints,
} from "../src/lib/currency.server";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

function makeResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function runTests() {
  console.log("Running Local Currency & Exchange Rate Tests...\n");

  // 1. Formatting & conversion precision
  const inr = convertUsdToLocal(PRO_PRICE_USD, "INR", 92.997585);
  assert(
    inr !== null && inr.convertedAmount === 837 && inr.formatted === "₹837",
    `INR converts 9 USD cleanly to ₹837 (got ${inr?.formatted})`
  );

  const eur = convertUsdToLocal(PRO_PRICE_USD, "EUR", 0.934731);
  assert(
    eur !== null && eur.convertedAmount === 8.41 && eur.formatted === "€8.41",
    `EUR converts 9 USD cleanly to €8.41 (got ${eur?.formatted})`
  );

  const gbp = convertUsdToLocal(PRO_PRICE_USD, "GBP", 0.782006);
  assert(
    gbp !== null && gbp.convertedAmount === 7.04 && gbp.formatted === "£7.04",
    `GBP converts 9 USD cleanly to £7.04 (got ${gbp?.formatted})`
  );

  const cad = convertUsdToLocal(PRO_PRICE_USD, "CAD", 1.434428);
  assert(
    cad !== null && cad.convertedAmount === 12.91 && cad.formatted === "CA$12.91",
    `CAD disambiguates dollar symbol as CA$12.91 (got ${cad?.formatted})`
  );

  const jpySmall = convertUsdToLocal(0.5, "JPY", 161.92);
  assert(
    jpySmall !== null && jpySmall.convertedAmount === 81 && jpySmall.formatted === "¥81",
    `JPY uses 0 decimal places even below 100 (got ${jpySmall?.formatted})`
  );

  assert(convertUsdToLocal(0, "INR", 90) === null, "Rejects non-positive USD amount");
  assert(convertUsdToLocal(9, "INR", -1) === null, "Rejects negative rate");
  assert(convertUsdToLocal(9, "INVALID", 1) === null, "Rejects invalid currency code");

  // 2. Country / timezone / locale detection priority
  assert(
    resolveCountryFromHints({
      headerCountry: "DE",
      timeZone: "Asia/Calcutta",
      locale: "en-US",
    }) === "DE",
    "Geo header country takes precedence over timezone and locale"
  );

  assert(
    resolveCountryFromHints({
      headerCountry: "XX",
      timeZone: "Asia/Calcutta",
      locale: "en-US",
    }) === "IN",
    "Ignores XX geo placeholder and falls back to Asia/Calcutta -> IN"
  );

  assert(
    resolveCountryFromHints({
      headerCountry: null,
      timeZone: "Europe/Kiev",
      locale: "en-US",
    }) === "UA",
    "Maps legacy IANA timezone Europe/Kiev -> UA"
  );

  assert(
    resolveCountryFromHints({
      headerCountry: null,
      timeZone: "UTC",
      locale: "en-GB",
    }) === "GB",
    "Falls back to client locale region when timezone is UTC"
  );

  assert(
    localeToCountry("pt-BR,pt;q=0.9,en-US;q=0.8") === "BR",
    "Parses Accept-Language region subtag pt-BR -> BR"
  );

  assert(
    localeToCountry("en,en-GB;q=0.9") === "GB",
    "Scans subsequent locale tags when first language tag lacks a region"
  );

  assert(countryToCurrency("BG") === "EUR", "Bulgaria maps to EUR");

  assert(isPrivateOrLoopbackIp("127.0.0.1"), "Detects IPv4 loopback");
  assert(isPrivateOrLoopbackIp("::1"), "Detects IPv6 loopback");
  assert(isPrivateOrLoopbackIp("::ffff:127.0.0.1"), "Detects IPv4-mapped loopback");
  assert(isPrivateOrLoopbackIp("192.168.1.25"), "Detects private LAN IP");
  assert(!isPrivateOrLoopbackIp("8.8.8.8"), "Recognizes public IP");

  const tzCountries = new Set(Object.values(TIMEZONE_TO_COUNTRY));
  const missingCurrency = [...tzCountries].filter((c) => !(c in COUNTRY_TO_CURRENCY));
  assert(missingCurrency.length === 0, "Every timezone country exists in COUNTRY_TO_CURRENCY");

  // 3. Live exchange-rate fetch, caching & fallback
  resetExchangeRateCacheForTests();
  let primaryCalls = 0;
  const mockPrimaryFetch: typeof fetch = async (input) => {
    primaryCalls++;
    const url = String(input);
    if (url.includes("open.er-api.com")) {
      return makeResponse(200, {
        result: "success",
        time_last_update_unix: 1798416151,
        rates: {
          USD: 1,
          INR: 93,
          EUR: 0.94,
          GBP: 0.78,
          CAD: 1.43,
          AUD: 1.53,
          JPY: 162,
          BRL: 5.65,
          NGN: 1400,
          SGD: 1.3,
          PHP: 64,
        },
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const snap1 = await getUsdExchangeRates(mockPrimaryFetch);
  const snap2 = await getUsdExchangeRates(mockPrimaryFetch);
  assert(
    snap1 !== null && snap2 !== null && primaryCalls === 1 && snap1.rates.INR === 93,
    "Primary fetch succeeds and caches rates in memory without duplicate requests"
  );

  // Stale cache fallback when both upstreams fail later
  resetExchangeRateCacheForTests();
  let fallbackCalls = 0;
  const mockFallbackFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("open.er-api.com")) {
      return makeResponse(503, { error: "unavailable" });
    }
    if (url.includes("currency-api")) {
      fallbackCalls++;
      return makeResponse(200, {
        date: "2026-12-28",
        usd: {
          inr: 92.5,
          eur: 0.93,
          gbp: 0.79,
          cad: 1.44,
          aud: 1.54,
          jpy: 161,
          brl: 5.6,
          ngn: 1390,
          sgd: 1.31,
          php: 63.5,
        },
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const fallbackEstimate = await getLocalCurrencyEstimate({
    timeZone: "Asia/Calcutta",
    locale: "en-US",
    fetchFn: mockFallbackFetch,
  });

  assert(
    fallbackCalls === 1 &&
      fallbackEstimate.currency === "INR" &&
      fallbackEstimate.formatted === "₹833" &&
      fallbackEstimate.source === "currency-api",
    `Falls back to secondary currency API cleanly (got ${fallbackEstimate.formatted} from ${fallbackEstimate.source})`
  );

  // Explicit ?country= override takes precedence over geo header / timezone
  const countryOverrideEstimate = await getLocalCurrencyEstimate({
    headerCountry: "IN",
    timeZone: "Asia/Calcutta",
    countryOverride: "DE",
    fetchFn: mockFallbackFetch,
  });
  assert(
    countryOverrideEstimate.country === "DE" &&
      countryOverrideEstimate.currency === "EUR" &&
      countryOverrideEstimate.formatted === "€8.37",
    `countryOverride overrides IN geo header to DE/EUR (got ${countryOverrideEstimate.formatted})`
  );

  // Explicit ?country=US resolves to USD without hitting FX API
  let overrideUsdFetchCalled = false;
  const countryOverrideUsd = await getLocalCurrencyEstimate({
    headerCountry: "IN",
    countryOverride: "US",
    fetchFn: async () => {
      overrideUsdFetchCalled = true;
      return makeResponse(500, {});
    },
  });
  assert(
    !overrideUsdFetchCalled &&
      countryOverrideUsd.country === "US" &&
      countryOverrideUsd.currency === "USD",
    "countryOverride=US resolves directly to USD"
  );

  // IP lookup (public IP + fallback + self IP on localhost)
  resetExchangeRateCacheForTests();
  let ipLookupCalls = 0;
  const mockIpFetch: typeof fetch = async (input) => {
    ipLookupCalls++;
    const url = String(input);
    if (url === "https://api.country.is/203.0.113.10") {
      return makeResponse(200, { ip: "203.0.113.10", country: "GB" });
    }
    if (url === "https://api.country.is/") {
      return makeResponse(503, {});
    }
    if (url === "https://get.geojs.io/v1/ip/country.json") {
      return makeResponse(200, { country: "CA" });
    }
    throw new Error(`Unexpected IP lookup URL: ${url}`);
  };

  const ipCountry1 = await lookupCountryByIp({
    clientIp: "203.0.113.10",
    fetchFn: mockIpFetch,
  });
  const ipCountry2 = await lookupCountryByIp({
    clientIp: "203.0.113.10",
    fetchFn: mockIpFetch,
  });
  assert(
    ipCountry1 === "GB" && ipCountry2 === "GB" && ipLookupCalls === 1,
    "Public IP lookup resolves country and caches result per IP"
  );

  const skippedPrivateIp = await lookupCountryByIp({
    clientIp: "127.0.0.1",
    allowSelfIpLookup: false,
    fetchFn: mockIpFetch,
  });
  assert(
    skippedPrivateIp === null,
    "Skips IP lookup for loopback when allowSelfIpLookup is false"
  );

  const selfIpFallback = await lookupCountryByIp({
    clientIp: "127.0.0.1",
    allowSelfIpLookup: true,
    fetchFn: mockIpFetch,
  });
  assert(
    selfIpFallback === "CA",
    `Localhost self IP lookup falls back from api.country.is to geojs.io -> CA (got ${selfIpFallback})`
  );

  // Base USD estimate skips external rate fetch
  let unexpectedFetchCalled = false;
  const usdEstimate = await getLocalCurrencyEstimate({
    headerCountry: "US",
    fetchFn: async () => {
      unexpectedFetchCalled = true;
      return makeResponse(500, {});
    },
  });
  assert(
    !unexpectedFetchCalled && usdEstimate.currency === "USD" && usdEstimate.formatted === "$9",
    "US visitors resolve directly to USD without unnecessary exchange-rate fetch"
  );

  // Both APIs failing with empty cache gracefully fall back to USD
  resetExchangeRateCacheForTests();
  const unavailableEstimate = await getLocalCurrencyEstimate({
    headerCountry: "IN",
    fetchFn: async () => makeResponse(500, {}),
  });
  assert(
    unavailableEstimate.currency === "USD" && unavailableEstimate.source === "fallback-unavailable",
    "Gracefully degrades to USD when all live rate APIs fail"
  );

  console.log("\n🎉 All Local Currency & Exchange Rate tests passed successfully!");
}

runTests();
