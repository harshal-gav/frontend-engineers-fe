"use client";

import { PRO_PRICE_USD } from "@/lib/currency";
import { useLocalPrice } from "@/context/CurrencyContext";

interface LocalPriceInlineProps {
  usdAmount?: number;
  suffix?: string;
  className?: string;
}

/**
 * Renders an inline estimated local currency suffix (e.g. " (approx. ₹837/mo)")
 * inside Server Components without breaking static rendering or hydration.
 */
export default function LocalPriceInline({
  usdAmount = PRO_PRICE_USD,
  suffix = "",
  className = "",
}: LocalPriceInlineProps) {
  const localPrice = useLocalPrice(usdAmount);
  if (!localPrice) return null;

  return (
    <span className={className}>
      {" "}(approx. {localPrice.formatted}{suffix})
    </span>
  );
}
