import { NextRequest, NextResponse } from "next/server";
import { PRO_PRICE_USD } from "@/lib/currency";
import { getLocalCurrencyEstimate } from "@/lib/currency.server";

function getGeoCountryHeader(request: NextRequest): string | null {
  const headerNames = [
    "x-vercel-ip-country",
    "cf-ipcountry",
    "cloudfront-viewer-country",
    "x-country-code",
    "x-appengine-country",
  ];

  for (const name of headerNames) {
    const value = request.headers.get(name)?.trim();
    if (value && value !== "XX" && value !== "T1") {
      return value;
    }
  }
  return null;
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

    const estimate = await getLocalCurrencyEstimate({
      headerCountry: getGeoCountryHeader(request),
      timeZone: searchParams.get("tz"),
      locale: searchParams.get("locale"),
      acceptLanguage: request.headers.get("accept-language"),
      currencyOverride: searchParams.get("currency"),
      usdAmount,
    });

    return NextResponse.json(estimate, {
      headers: {
        "Cache-Control": "private, no-store",
        Vary: "x-vercel-ip-country, cf-ipcountry, accept-language",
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
          "Cache-Control": "private, no-store",
        },
      }
    );
  }
}
