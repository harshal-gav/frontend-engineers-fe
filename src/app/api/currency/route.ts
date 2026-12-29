import { NextRequest, NextResponse } from "next/server";
import { PRO_PRICE_USD } from "@/lib/currency";
import {
  getLocalCurrencyEstimate,
  isPrivateOrLoopbackIp,
  lookupCountryByIp,
  normalizeCountryCode,
  timezoneToCountry,
} from "@/lib/currency.server";

export const dynamic = "force-dynamic";

function getGeoCountryHeader(request: NextRequest): string | null {
  const headerNames = [
    "x-vercel-ip-country",
    "cf-ipcountry",
    "cloudfront-viewer-country",
    "x-country-code",
    "x-appengine-country",
  ];

  for (const name of headerNames) {
    const normalized = normalizeCountryCode(request.headers.get(name));
    if (normalized) {
      return normalized;
    }
  }
  return null;
}

function getClientIp(request: NextRequest): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }

  const candidates = [
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-real-ip"),
  ];
  for (const value of candidates) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

function isLocalhostRequest(request: NextRequest, clientIp: string | null): boolean {
  const rawHost =
    request.headers.get("host") || request.nextUrl.hostname || "";
  const host = rawHost.trim().toLowerCase();
  const isLoopbackHost =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]") ||
    host === "::1";

  return isLoopbackHost && isPrivateOrLoopbackIp(clientIp);
}

function hasSpoofedLocalTimeZone(clientTimeZone: string | null): boolean {
  if (!clientTimeZone) return false;
  try {
    const serverTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const serverCountry = timezoneToCountry(serverTimeZone);
    if (!serverCountry) return false;
    const clientCountry = timezoneToCountry(clientTimeZone);
    return clientCountry !== serverCountry;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const rawAmount = searchParams.get("amount");
    const parsedAmount = rawAmount ? Number(rawAmount) : PRO_PRICE_USD;
    const usdAmount =
      Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= 100000
        ? parsedAmount
        : PRO_PRICE_USD;

    const currencyOverride = searchParams.get("currency");
    const countryOverride = searchParams.get("country");
    const timeZone = searchParams.get("tz");
    const locale = searchParams.get("locale");
    const acceptLanguage = request.headers.get("accept-language");

    const hasExplicitCurrency = Boolean(
      currencyOverride && /^[A-Z]{3}$/i.test(currencyOverride.trim())
    );
    const hasExplicitCountry = Boolean(normalizeCountryCode(countryOverride));

    let headerCountry = getGeoCountryHeader(request);
    if (!hasExplicitCurrency && !hasExplicitCountry && !headerCountry) {
      const clientIp = getClientIp(request);
      const isLocal = isLocalhostRequest(request, clientIp);
      const hasPublicIp = Boolean(clientIp && !isPrivateOrLoopbackIp(clientIp));

      // When running without CDN geo headers (e.g. local dev with a VPN or behind a plain proxy),
      // resolve country from IP unless the developer explicitly spoofed a foreign timezone in DevTools.
      if (hasPublicIp || (isLocal && !hasSpoofedLocalTimeZone(timeZone))) {
        headerCountry = await lookupCountryByIp({
          clientIp,
          allowSelfIpLookup: isLocal,
        });
      }
    }

    const estimate = await getLocalCurrencyEstimate({
      headerCountry,
      timeZone,
      locale,
      acceptLanguage,
      countryOverride,
      currencyOverride,
      usdAmount,
    });

    return NextResponse.json(estimate, {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        Vary: "x-vercel-ip-country, cf-ipcountry, cloudfront-viewer-country, x-country-code, x-appengine-country, accept-language",
      },
    });
  } catch (error) {
    console.error("Currency API error:", error);
    return NextResponse.json(
      {
        currency: "USD",
        country: null,
        rate: 1,
        usdAmount: PRO_PRICE_USD,
        convertedAmount: PRO_PRICE_USD,
        formatted: `$${PRO_PRICE_USD}`,
        updatedAt: null,
        source: "error-fallback",
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      }
    );
  }
}
