"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  convertUsdToLocal,
  PRO_PRICE_USD,
  type ConvertedLocalPrice,
  type CurrencyEstimate,
} from "@/lib/currency";

const SESSION_CACHE_KEY = "fe_currency_estimate_v1";
const SESSION_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

interface CurrencyContextValue {
  estimate: CurrencyEstimate | null;
  loading: boolean;
  ensureLoaded: () => void;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  estimate: null,
  loading: false,
  ensureLoaded: () => {},
});

function getClientHints(): {
  timeZone: string;
  locale: string;
  currencyOverride: string | null;
} {
  if (typeof window === "undefined") {
    return { timeZone: "", locale: "", currencyOverride: null };
  }

  let timeZone = "";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    timeZone = "";
  }

  const locale =
    (Array.isArray(navigator.languages) && navigator.languages[0]) ||
    navigator.language ||
    "";

  let currencyOverride: string | null = null;
  try {
    const param = new URLSearchParams(window.location.search)
      .get("currency")
      ?.trim()
      .toUpperCase();
    if (param && /^[A-Z]{3}$/.test(param)) {
      currencyOverride = param;
    }
  } catch {
    currencyOverride = null;
  }

  return { timeZone, locale, currencyOverride };
}

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [estimate, setEstimate] = useState<CurrencyEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const loadedKeyRef = useRef<string | null>(null);
  const inFlightPromiseRef = useRef<Promise<void> | null>(null);

  const ensureLoaded = useCallback(() => {
    if (typeof window === "undefined") return;

    const { timeZone, locale, currencyOverride } = getClientHints();
    const cacheKey = `${currencyOverride || "auto"}|${timeZone}|${locale}`;

    if (loadedKeyRef.current === cacheKey) {
      return;
    }

    if (inFlightPromiseRef.current) {
      return;
    }

    const work = (async () => {
      // Yield a microtask so state updates never run synchronously during effect mount
      await Promise.resolve();

      // Skip session cache when an explicit ?currency= override is used
      if (!currencyOverride) {
        try {
          const cachedRaw = sessionStorage.getItem(SESSION_CACHE_KEY);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw) as {
              cacheKey?: string;
              ts?: number;
              estimate?: CurrencyEstimate;
            };
            if (
              parsed.cacheKey === cacheKey &&
              parsed.estimate &&
              typeof parsed.ts === "number" &&
              Date.now() - parsed.ts < SESSION_CACHE_TTL_MS
            ) {
              loadedKeyRef.current = cacheKey;
              setEstimate(parsed.estimate);
              return;
            }
          }
        } catch {
          // Ignore sessionStorage errors
        }
      }

      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (timeZone) params.set("tz", timeZone);
        if (locale) params.set("locale", locale);
        if (currencyOverride) params.set("currency", currencyOverride);
        params.set("amount", String(PRO_PRICE_USD));

        const res = await fetch(`/api/currency?${params.toString()}`);
        if (!res.ok) return;

        const data = (await res.json()) as CurrencyEstimate;
        if (data && typeof data.currency === "string" && typeof data.rate === "number") {
          loadedKeyRef.current = cacheKey;
          setEstimate(data);

          if (!currencyOverride) {
            try {
              sessionStorage.setItem(
                SESSION_CACHE_KEY,
                JSON.stringify({
                  cacheKey,
                  ts: Date.now(),
                  estimate: data,
                })
              );
            } catch {
              // Ignore sessionStorage quota errors
            }
          }
        }
      } catch {
        // Silently degrade to base USD pricing
      } finally {
        setLoading(false);
      }
    })();

    inFlightPromiseRef.current = work.finally(() => {
      if (inFlightPromiseRef.current === work) {
        inFlightPromiseRef.current = null;
      }
    });
  }, []);

  const value = useMemo(
    () => ({ estimate, loading, ensureLoaded }),
    [estimate, loading, ensureLoaded]
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}

/**
 * Returns the live-converted local currency estimate for a USD price,
 * or null while loading / when the user's local currency is already USD.
 */
export function useLocalPrice(usdAmount: number = PRO_PRICE_USD): ConvertedLocalPrice | null {
  const { estimate, ensureLoaded } = useContext(CurrencyContext);

  useEffect(() => {
    ensureLoaded();
  }, [ensureLoaded]);

  return useMemo(() => {
    if (!estimate || estimate.currency === "USD" || estimate.rate <= 0) {
      return null;
    }

    if (usdAmount === estimate.usdAmount) {
      return {
        currency: estimate.currency,
        country: estimate.country,
        rate: estimate.rate,
        usdAmount: estimate.usdAmount,
        convertedAmount: estimate.convertedAmount,
        formatted: estimate.formatted,
        updatedAt: estimate.updatedAt,
      };
    }

    const converted = convertUsdToLocal(usdAmount, estimate.currency, estimate.rate);
    if (!converted) return null;

    return {
      currency: estimate.currency,
      country: estimate.country,
      rate: estimate.rate,
      usdAmount,
      convertedAmount: converted.convertedAmount,
      formatted: converted.formatted,
      updatedAt: estimate.updatedAt,
    };
  }, [estimate, usdAmount]);
}
