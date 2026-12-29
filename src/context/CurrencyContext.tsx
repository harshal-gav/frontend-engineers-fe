"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  convertUsdToLocal,
  PRO_PRICE_USD,
  type ConvertedLocalPrice,
  type CurrencyEstimate,
} from "@/lib/currency";

const LEGACY_SESSION_CACHE_KEY = "fe_currency_estimate_v1";
const REVALIDATE_COOLDOWN_MS = 5000;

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
  countryOverride: string | null;
  currencyOverride: string | null;
} {
  if (typeof window === "undefined") {
    return {
      timeZone: "",
      locale: "",
      countryOverride: null,
      currencyOverride: null,
    };
  }

  let timeZone = "";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    timeZone = "";
  }

  const locale =
    (Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages.join(",")
      : navigator.language) || "";

  let countryOverride: string | null = null;
  let currencyOverride: string | null = null;
  try {
    const search = new URLSearchParams(window.location.search);
    const rawCountry = search.get("country")?.trim().toUpperCase();
    if (
      rawCountry &&
      /^[A-Z]{2}$/.test(rawCountry) &&
      rawCountry !== "XX" &&
      rawCountry !== "T1"
    ) {
      countryOverride = rawCountry;
    }

    const rawCurrency = search.get("currency")?.trim().toUpperCase();
    if (rawCurrency && /^[A-Z]{3}$/.test(rawCurrency)) {
      currencyOverride = rawCurrency;
    }
  } catch {
    countryOverride = null;
    currencyOverride = null;
  }

  return { timeZone, locale, countryOverride, currencyOverride };
}

function isSameEstimate(a: CurrencyEstimate | null, b: CurrencyEstimate): boolean {
  if (!a) return false;
  return (
    a.currency === b.currency &&
    a.country === b.country &&
    a.rate === b.rate &&
    a.usdAmount === b.usdAmount &&
    a.convertedAmount === b.convertedAmount &&
    a.formatted === b.formatted
  );
}

function CurrencySearchParamsListener({
  onSearchChange,
}: {
  onSearchChange: () => void;
}) {
  const searchParams = useSearchParams();
  const searchString = searchParams.toString();

  useEffect(() => {
    onSearchChange();
  }, [searchString, onSearchChange]);

  return null;
}

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [estimate, setEstimate] = useState<CurrencyEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const hasActivatedRef = useRef(false);
  const loadedKeyRef = useRef<string | null>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const requestIdRef = useRef(0);
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);

  useEffect(() => {
    try {
      sessionStorage.removeItem(LEGACY_SESSION_CACHE_KEY);
    } catch {
      // Ignore sessionStorage errors
    }
  }, []);

  const fetchEstimate = useCallback((force = false) => {
    if (typeof window === "undefined") return;

    const { timeZone, locale, countryOverride, currencyOverride } = getClientHints();
    const cacheKey = `${currencyOverride || ""}|${countryOverride || ""}|${timeZone}|${locale}`;
    const keyChanged = loadedKeyRef.current !== cacheKey;

    if (!force && !keyChanged) {
      const ageMs = Date.now() - lastFetchedAtRef.current;
      if (ageMs < REVALIDATE_COOLDOWN_MS) {
        return;
      }
    }

    if (inFlightRef.current && inFlightRef.current.key === cacheKey) {
      return;
    }

    const requestId = ++requestIdRef.current;
    const isInitialForKey = keyChanged;

    const work = (async () => {
      // Yield a microtask so state updates never run synchronously during effect mount
      await Promise.resolve();

      if (isInitialForKey) {
        setLoading(true);
      }
      try {
        const params = new URLSearchParams();
        if (timeZone) params.set("tz", timeZone);
        if (locale) params.set("locale", locale);
        if (countryOverride) params.set("country", countryOverride);
        if (currencyOverride) params.set("currency", currencyOverride);
        params.set("amount", String(PRO_PRICE_USD));

        const res = await fetch(`/api/currency?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;

        const data = (await res.json()) as CurrencyEstimate;
        if (requestId !== requestIdRef.current) return;

        if (data && typeof data.currency === "string" && typeof data.rate === "number") {
          loadedKeyRef.current = cacheKey;
          lastFetchedAtRef.current = Date.now();
          setEstimate((prev) => (isSameEstimate(prev, data) ? prev : data));
        }
      } catch {
        // Silently degrade to base USD pricing
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    })();

    const tracked = work.finally(() => {
      if (inFlightRef.current?.promise === tracked) {
        inFlightRef.current = null;
      }
    });
    inFlightRef.current = { key: cacheKey, promise: tracked };
  }, []);

  const ensureLoaded = useCallback(() => {
    hasActivatedRef.current = true;
    fetchEstimate(false);
  }, [fetchEstimate]);

  const handleSearchChange = useCallback(() => {
    if (!hasActivatedRef.current) return;
    fetchEstimate(false);
  }, [fetchEstimate]);

  useEffect(() => {
    const handleOnline = () => {
      if (!hasActivatedRef.current) return;
      lastFetchedAtRef.current = 0;
      fetchEstimate(true);
    };

    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [fetchEstimate]);

  const value = useMemo(
    () => ({ estimate, loading, ensureLoaded }),
    [estimate, loading, ensureLoaded]
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <CurrencySearchParamsListener onSearchChange={handleSearchChange} />
      </Suspense>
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
