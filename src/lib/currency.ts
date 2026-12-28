export const PRO_PRICE_USD = 9;

export interface CurrencyEstimate {
  currency: string;
  country: string | null;
  rate: number;
  usdAmount: number;
  convertedAmount: number;
  formatted: string;
  updatedAt: string | null;
  source: string;
}

export interface ConvertedLocalPrice {
  currency: string;
  country: string | null;
  rate: number;
  usdAmount: number;
  convertedAmount: number;
  formatted: string;
  updatedAt: string | null;
}

/**
 * Convert a USD amount to a target ISO 4217 currency using a live exchange rate.
 * Uses 0 fraction digits for zero-decimal currencies or amounts >= 100 (e.g. ₹837, ¥1,457),
 * and 2 fraction digits for smaller unit amounts (e.g. €8.41, £7.04, CA$12.91).
 */
export function convertUsdToLocal(
  usdAmount: number,
  currency: string,
  rate: number
): { convertedAmount: number; formatted: string } | null {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0) return null;
  if (!Number.isFinite(rate) || rate <= 0) return null;

  const code = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return null;

  const raw = usdAmount * rate;

  try {
    const resolved = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
    }).resolvedOptions();

    const defaultMaxDecimals = resolved.maximumFractionDigits ?? 2;
    const decimals =
      code === "USD"
        ? Number.isInteger(usdAmount)
          ? 0
          : 2
        : defaultMaxDecimals === 0 || raw >= 100
          ? 0
          : Math.min(2, defaultMaxDecimals);

    const factor = 10 ** decimals;
    const convertedAmount = Math.round(raw * factor) / factor;

    const formatted = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(convertedAmount);

    return { convertedAmount, formatted };
  } catch {
    const rounded = raw >= 100 ? Math.round(raw) : Math.round(raw * 100) / 100;
    return {
      convertedAmount: rounded,
      formatted: `${code} ${rounded}`,
    };
  }
}
