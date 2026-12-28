"use client";

import React, { Suspense, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useLocalPrice } from "@/context/CurrencyContext";
import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import JobCard from "@/components/JobCard";
import FilterSidebar, {
  createDefaultFilters,
  type FilterState,
  type SavedPreset,
} from "@/components/FilterSidebar";
import BottomSheet from "@/components/BottomSheet";
import UpgradeModal, { type UpgradeContext } from "@/components/UpgradeModal";
import { trackEvent } from "@/lib/analytics";

import type { Job } from "@/lib/jobs";

// Global cache for instant back-navigation without duplicate /api/jobs fetches
let globalJobsCache: Job[] | null = null;
let globalJobsCacheKey: string | null = null;

// ─── Skeleton ────────────────────────────────────────────

function JobCardSkeleton() {
  return (
    <div className="glass-card h-full p-4 sm:p-5 flex flex-col">
      <div className="flex items-start gap-3 sm:gap-4 flex-1">
        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl skeleton flex-shrink-0" />
        <div className="flex-1 flex flex-col h-full">
          <div className="h-5 w-3/4 skeleton mb-2" />
          <div className="h-4 w-1/3 skeleton mb-3" />
          <div className="flex gap-2">
            <div className="h-6 w-20 skeleton rounded-full" />
            <div className="h-6 w-24 skeleton rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Facets computation ──────────────────────────────────

function computeFacets(jobs: Job[]) {
  const facets = {
    remoteType: {} as Record<string, number>,
  };
  for (const job of jobs) {
    if (job.remoteType) {
      facets.remoteType[job.remoteType] =
        (facets.remoteType[job.remoteType] || 0) + 1;
    }
  }
  return facets;
}

function SearchParamsSync({
  onParams,
}: {
  onParams: (paramsString: string) => void;
}) {
  const searchParams = useSearchParams();
  const paramsString = searchParams?.toString() || "";

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        onParams(paramsString);
      }
    });
    return () => {
      active = false;
    };
  }, [paramsString, onParams]);

  return null;
}

// ─── Main Component ──────────────────────────────────────

interface JobsClientPageProps {
  initialJobs?: Job[];
  initialTotalJobs?: number;
}

export default function JobsClientPage({
  initialJobs = [],
  initialTotalJobs = 0,
}: JobsClientPageProps) {
  const router = useRouter();

  // Auth & Subscription State
  const { user, loading: authLoading, isSubscribed, isEmployer } = useAuth();
  const localPrice = useLocalPrice();

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out", error);
    }
  };

  // State
  const cacheKey = authLoading ? null : user ? `${user.uid}:${isSubscribed}` : "anon";
  const hasCachedFeed = Boolean(cacheKey && globalJobsCache && globalJobsCacheKey === cacheKey);
  const [filters, setFilters] = useState<FilterState>(() => createDefaultFilters());
  const [allJobs, setAllJobs] = useState<Job[]>(() =>
    hasCachedFeed && globalJobsCache ? globalJobsCache : initialJobs
  );
  const [fullFeedLoaded, setFullFeedLoaded] = useState(() => hasCachedFeed);
  const dataLoaded = fullFeedLoaded || initialJobs.length > 0;
  const [page, setPage] = useState(1);
  const [queryString, setQueryString] = useState("");
  const lastSyncedQueryRef = useRef("");

  const handleUrlParams = useCallback((paramsString: string) => {
    if (paramsString === lastSyncedQueryRef.current) return;
    lastSyncedQueryRef.current = paramsString;
    setQueryString(paramsString);
    const parsed = new URLSearchParams(paramsString);
    const p = parsed.get("page");
    setPage(p ? parseInt(p, 10) || 1 : 1);
    setFilters(createDefaultFilters(parsed));
  }, []);

  const [showFilters, setShowFilters] = useState(false);
  const [upgradeModalContext, setUpgradeModalContext] = useState<UpgradeContext | null>(null);
  const [savedJobIds, setSavedJobIds] = useState<string[]>([]);
  const [savedPresets, setSavedPresets] = useState<SavedPreset[]>([]);

  // Load jobs from secure API (reusing cached list for the same auth state)
  useEffect(() => {
    // Don't fetch until auth state is resolved to avoid duplicate double-fetching
    if (authLoading || !cacheKey) return;

    let cancelled = false;
    const loadData = async () => {
      try {
        const headers: Record<string, string> = {};
        if (user) {
          const token = await user.getIdToken();
          headers.Authorization = `Bearer ${token}`;

          // Fetch user preferences for saved jobs and presets
          fetch("/api/user/preferences", { headers })
            .then(res => res.json())
            .then(prefs => {
              if (cancelled) return;
              if (prefs && prefs.saved_jobs) {
                setSavedJobIds(prefs.saved_jobs);
              }
              if (prefs && prefs.filter_presets) {
                setSavedPresets(prefs.filter_presets);
              }
            })
            .catch(console.error);
        }

        if (globalJobsCache && globalJobsCacheKey === cacheKey) {
          await Promise.resolve();
          if (!cancelled) {
            setAllJobs(globalJobsCache);
            setFullFeedLoaded(true);
          }
          return;
        }

        const res = await fetch("/api/jobs", { headers });
        if (res.ok && !cancelled) {
          const data = await res.json();
          const jobsData: Job[] = data || [];
          globalJobsCache = jobsData;
          globalJobsCacheKey = cacheKey;
          setAllJobs(jobsData);
        }
      } catch (e) {
        console.error("Failed to load jobs", e);
      } finally {
        if (!cancelled) setFullFeedLoaded(true);
      }
    };
    loadData();
    return () => {
      cancelled = true;
    };
  }, [user, authLoading, cacheKey]);


  const handleSaveJob = async (jobId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isSubscribed) {
      setUpgradeModalContext("save"); // Redirects them to Pro modal
      return;
    }

    const isCurrentlySaved = savedJobIds.includes(jobId);
    const newSavedJobIds = isCurrentlySaved
      ? savedJobIds.filter(id => id !== jobId)
      : [...savedJobIds, jobId];

    setSavedJobIds(newSavedJobIds);
    if (!isCurrentlySaved) {
      trackEvent("job_saved", { jobId });
    }

    try {
      const token = await user?.getIdToken();
      if (!token) throw new Error("No token");
      await fetch("/api/user/preferences", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ saved_jobs: newSavedJobIds })
      });
    } catch (e) {
      console.error("Failed to save job", e);
      // Revert optimistic update
      setSavedJobIds(savedJobIds);
    }
  };

  // Compute facets from all jobs
  const facets = useMemo(() => computeFacets(allJobs), [allJobs]);

  const [mountTime] = useState(() => Date.now());

  // Filter & paginate
  const { jobs, totalJobs, hasMore } = useMemo(() => {
    if (!dataLoaded) return { jobs: [], totalJobs: 0, hasMore: false };

    let filtered: Job[] = [...allJobs];

    // Robust substring search replacing Fuse.js
    if (filters.q && filters.q.length >= 2) {
      const qTokens = filters.q.toLowerCase().split(/\s+/).filter(t => t.length > 0);

      filtered = filtered.filter((j) => {
        const searchableText = [
          j.title,
          j.company?.name,
          j.description,
          j.location,
          ...(j.aiTags?.stack || []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        // Ensure ALL typed words are found somewhere in the job
        return qTokens.every(token => searchableText.includes(token));
      });
    }

    // Framework filter - use AI tags if available, fallback to text search
    if (filters.framework.length > 0) {
      filtered = filtered.filter((j) => {
        if (j.aiTags?.stack && j.aiTags.stack.length > 0) {
          return filters.framework.some((fw) =>
            j.aiTags!.stack.includes(fw)
          );
        }
        // Fallback: text search
        const text = `${j.title} ${j.description || ""}`.toLowerCase();
        return filters.framework.some((fw) =>
          text.includes(fw.toLowerCase())
        );
      });
    }

    // Location filter
    if (filters.location) {
      const loc = filters.location.toLowerCase();
      filtered = filtered.filter(
        (j) =>
          j.location?.toLowerCase().includes(loc) ||
          j.description?.toLowerCase().includes(loc)
      );
    }

    // Remote type
    if (filters.remoteType.length > 0) {
      filtered = filtered.filter((j) =>
        filters.remoteType.includes(j.remoteType)
      );
    }


    // Remote Scope filter (AI-powered)
    if (filters.remoteScope.length > 0) {
      filtered = filtered.filter((j) => {
        if (j.aiTags?.remoteScope) {
          return filters.remoteScope.includes(j.aiTags.remoteScope);
        }
        return true; // Keep jobs without AI tags
      });
    }

    // Seniority filter (AI-powered)
    if (filters.seniority.length > 0) {
      filtered = filtered.filter((j) => {
        if (j.aiTags?.seniority) {
          return filters.seniority.includes(j.aiTags.seniority);
        }
        return true; // Keep jobs without AI tags
      });
    }

    // Employment Type filter (AI-powered)
    if (filters.employmentType.length > 0) {
      filtered = filtered.filter((j) => {
        if (j.aiTags?.employmentType) {
          return filters.employmentType.includes(j.aiTags.employmentType);
        }
        return true; // Keep jobs without AI tags
      });
    }

    // Exclude keywords filter
    if (filters.excludeKeywords) {
      const excludeTerms = filters.excludeKeywords
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      if (excludeTerms.length > 0) {
        filtered = filtered.filter((j) => {
          const searchText = `${j.title} ${j.company?.name || ""} ${j.description || ""}`.toLowerCase();
          return !excludeTerms.some((term) => searchText.includes(term));
        });
      }
    }

    // Posted Within
    if (filters.postedWithin) {
      const map: Record<string, number> = {
        "1d": 24 * 60 * 60 * 1000,
        "7d": 7 * 24 * 60 * 60 * 1000,
        "30d": 30 * 24 * 60 * 60 * 1000,
      };
      const limitMs = map[filters.postedWithin];
      if (limitMs) {
        filtered = filtered.filter((j) => {
          if (!j.postedAt) return false;
          return mountTime - new Date(j.postedAt).getTime() <= limitMs;
        });
      }
    }

    // Sort strictly by date (newest first), handling both string dates and Firestore Timestamp objects
    filtered.sort((a, b) => {
      const getTime = (val: unknown) => {
        if (!val) return 0;
        if (typeof val === "object" && val !== null && "_seconds" in val && typeof (val as { _seconds: number })._seconds === "number") {
          return (val as { _seconds: number })._seconds * 1000;
        }
        if (typeof val === "number") return val;
        if (typeof val === "string") return new Date(val).getTime() || 0;
        return 0;
      };

      const timeA = getTime(a.postedAt);
      const timeB = getTime(b.postedAt);
      return timeB - timeA;
    });

    // Space out companies: same company should not appear on 3 consecutive pages (36 slots gap)
    const PAGE_SIZE = 12;
    const GAP = PAGE_SIZE * 3; // 3 pages worth of jobs
    const spaced: Job[] = [];
    const deferred: Job[] = [];

    for (const job of filtered) {
      const companyId = (job.company?.name || job.company?.id || "unknown").toLowerCase();
      // Check if this company appeared in the last GAP slots
      let tooClose = false;
      const lookback = Math.max(0, spaced.length - GAP);
      for (let i = spaced.length - 1; i >= lookback; i--) {
        const prevCompany = (spaced[i].company?.name || spaced[i].company?.id || "unknown").toLowerCase();
        if (prevCompany === companyId) {
          tooClose = true;
          break;
        }
      }

      if (tooClose) {
        deferred.push(job);
      } else {
        spaced.push(job);
      }
    }

    // Append deferred jobs at the end (they still show, just further down)
    const finalFiltered = [...spaced, ...deferred];
    const hasAnyFilter =
      Boolean(filters.q && filters.q.length >= 2) ||
      filters.framework.length > 0 ||
      Boolean(filters.location) ||
      filters.remoteType.length > 0 ||
      filters.remoteScope.length > 0 ||
      filters.seniority.length > 0 ||
      filters.employmentType.length > 0 ||
      Boolean(filters.excludeKeywords) ||
      Boolean(filters.postedWithin);

    if (!fullFeedLoaded && !hasAnyFilter && page === 1 && initialTotalJobs > finalFiltered.length) {
      return {
        jobs: finalFiltered.slice(0, PAGE_SIZE),
        totalJobs: initialTotalJobs,
        hasMore: initialTotalJobs > PAGE_SIZE,
      };
    }

    const total = finalFiltered.length;
    const startIndex = (page - 1) * PAGE_SIZE;
    const paginated = finalFiltered.slice(startIndex, startIndex + PAGE_SIZE);

    return {
      jobs: paginated,
      totalJobs: total,
      hasMore: startIndex + PAGE_SIZE < total,
    };
  }, [allJobs, filters, page, dataLoaded, mountTime, fullFeedLoaded, initialTotalJobs]);

  const buildQueryString = useCallback((f: FilterState, p: number) => {
    const params = new URLSearchParams();
    if (f.q) params.set("q", f.q);
    if (f.location) params.set("location", f.location);
    if (f.remoteType.length) params.set("remoteType", f.remoteType.join(","));
    if (f.framework.length) params.set("framework", f.framework.join(","));
    if (f.postedWithin) params.set("postedWithin", f.postedWithin);
    if (f.sortBy !== "newest") params.set("sortBy", f.sortBy);
    if (f.remoteScope.length) params.set("remoteScope", f.remoteScope.join(","));
    if (f.seniority.length) params.set("seniority", f.seniority.join(","));
    if (f.employmentType.length) params.set("employmentType", f.employmentType.join(","));
    if (f.excludeKeywords) params.set("excludeKeywords", f.excludeKeywords);
    if (p > 1) params.set("page", p.toString());
    return params.toString();
  }, []);

  // URL sync
  const syncFiltersToUrl = useCallback(
    (f: FilterState, p: number) => {
      const query = buildQueryString(f, p);
      lastSyncedQueryRef.current = query;
      setQueryString(query);
      router.replace(query ? `?${query}` : "/", { scroll: false });
    },
    [buildQueryString, router]
  );

  const handleFilterChange = (newFilters: FilterState) => {
    setFilters(newFilters);
    setPage(1);
    syncFiltersToUrl(newFilters, 1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    syncFiltersToUrl(filters, newPage);
  };

  // Saved presets handlers
  const handleSavePreset = async (name: string) => {
    const filterData = { ...filters };
    delete (filterData as Partial<FilterState>).q;
    const newPreset: SavedPreset = {
      id: Date.now().toString(),
      name,
      filters: filterData,
    };
    const updated = [...savedPresets, newPreset].slice(0, 5); // Max 5 presets
    setSavedPresets(updated);
    try {
      const token = await user?.getIdToken();
      if (token) {
        await fetch("/api/user/preferences", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ filter_presets: updated }),
        });
      }
    } catch (e) { console.error("Failed to save preset", e); }
  };

  const handleLoadPreset = (preset: SavedPreset) => {
    const newFilters: FilterState = {
      ...preset.filters,
      q: filters.q, // Keep current search query
    };
    handleFilterChange(newFilters);
  };

  const handleDeletePreset = async (presetId: string) => {
    const updated = savedPresets.filter((p) => p.id !== presetId);
    setSavedPresets(updated);
    try {
      const token = await user?.getIdToken();
      if (token) {
        await fetch("/api/user/preferences", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ filter_presets: updated }),
        });
      }
    } catch (e) { console.error("Failed to delete preset", e); }
  };

  // Active filter count for mobile badge
  const activeFilterCount = [
    filters.remoteType.length > 0,
    filters.framework.length > 0,
    !!filters.location,
    !!filters.postedWithin,
    filters.remoteScope.length > 0,
    filters.seniority.length > 0,
    filters.employmentType.length > 0,
    !!filters.excludeKeywords,
  ].filter(Boolean).length;

  return (
    <>
      <Suspense fallback={null}>
        <SearchParamsSync onParams={handleUrlParams} />
      </Suspense>
      {/* ─── Header ─────────────────────────── */}
      <header className="border-b border-[#e2e2e6] bg-white sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex flex-col sm:flex-row items-center sm:justify-between gap-3 sm:gap-0">
          <Link
            href="/"
            className="flex items-center justify-center gap-2 sm:gap-3 max-w-full hover:opacity-90 transition-opacity"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-white font-bold text-xs sm:text-sm bg-[#2563eb] shrink-0">
              FE
            </div>
            <span className="text-base sm:text-lg font-bold text-gray-900 tracking-tight truncate">
              FrontendEngineers.com
            </span>
          </Link>
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 relative max-w-full">
            {authLoading ? (
              <div className="w-20 h-8 skeleton rounded" />
            ) : user ? (
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                <Link
                  href={isEmployer ? "/employers/post" : "/employers/pricing"}
                  prefetch={false}
                  className="text-xs sm:text-sm bg-[#2563eb] text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold shadow-md hover:bg-[#1d4ed8] hover:shadow-lg transition-all flex items-center justify-center shrink-0"
                >
                  For Employers
                </Link>

                <Link
                  href="/referrals"
                  prefetch={false}
                  className="text-xs sm:text-sm bg-emerald-50 text-emerald-700 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold hover:bg-emerald-100 transition-colors flex items-center justify-center shrink-0 border border-emerald-200"
                >
                  Referrals
                </Link>

                <Link
                  href="/dashboard"
                  prefetch={false}
                  className="text-xs sm:text-sm bg-gray-100 text-gray-700 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold hover:bg-gray-200 transition-colors flex items-center justify-center shrink-0"
                >
                  Dashboard
                </Link>

                {!isSubscribed && (
                  <Link
                    href="/pricing"
                    prefetch={false}
                    className="text-xs sm:text-sm bg-[#d97706] text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold shadow-md hover:bg-[#b45309] hover:shadow-lg transition-all flex items-center justify-center shrink-0"
                  >
                    ⭐ Pricing
                  </Link>
                )}

                <div className="flex items-center gap-2 sm:gap-3 bg-transparent sm:bg-white/50 sm:border sm:border-[#e2e2e6] rounded-full sm:pl-3 sm:pr-1 sm:py-1 h-[32px] sm:h-[40px]">
                  {/* Pro Badge */}
                  {isSubscribed && (
                    <span className="text-[10px] sm:text-xs bg-[#d97706] text-white px-2 py-0.5 rounded-full font-bold uppercase tracking-wider leading-none">
                      Pro
                    </span>
                  )}

                  {/* Desktop: Email text */}
                  <span className="hidden sm:block text-sm font-semibold text-gray-900 max-w-[120px] truncate" title={user.email || ""}>
                    {user.email}
                  </span>

                  {/* Log Out Button */}
                  <button
                    onClick={handleLogout}
                    className="text-xs sm:text-sm bg-white text-gray-600 hover:bg-[#f5f5f7] hover:text-[#e11d48] px-3 py-1.5 sm:py-1.5 rounded-full transition-colors font-medium flex items-center justify-center border border-[#e2e2e6] sm:border-none shrink-0 h-full"
                    title="Log Out"
                  >
                    Log Out
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                <Link
                  href="/employers/pricing"
                  prefetch={false}
                  className="text-xs sm:text-sm bg-[#2563eb] text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold shadow-md hover:bg-[#1d4ed8] hover:shadow-lg transition-all flex items-center justify-center shrink-0"
                >
                  For Employers
                </Link>
                <Link
                  href="/referrals"
                  prefetch={false}
                  className="text-xs sm:text-sm bg-emerald-50 text-emerald-700 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold hover:bg-emerald-100 transition-colors flex items-center justify-center shrink-0 border border-emerald-200"
                >
                  Referrals
                </Link>
                <Link
                  href="/dashboard"
                  prefetch={false}
                  className="text-xs sm:text-sm bg-gray-100 text-gray-700 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold hover:bg-gray-200 transition-colors flex items-center justify-center shrink-0"
                >
                  Dashboard
                </Link>
                <Link
                  href="/auth/login"
                  prefetch={false}
                  className="text-xs sm:text-sm bg-gray-100 text-gray-700 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold hover:bg-gray-200 transition-colors flex items-center justify-center shrink-0"
                >
                  Log In
                </Link>
                <Link
                  href="/pricing"
                  prefetch={false}
                  className="text-xs sm:text-sm bg-[#d97706] text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-bold shadow-md hover:bg-[#b45309] hover:shadow-lg transition-all flex items-center justify-center shrink-0"
                >
                  ⭐ Pricing
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ─── Hero Section ───────────────────── */}
      <section className="pt-6 sm:pt-10 pb-6 sm:pb-8 px-4 text-center bg-white flex flex-col items-center">
        <div className="inline-flex items-center justify-center gap-1.5 bg-[#f0fdf4] text-[#166534] border border-[#bbf7d0] px-3 sm:px-4 py-1.5 rounded-full text-[10px] sm:text-xs font-bold mb-4 sm:mb-6 shadow-sm uppercase tracking-wider">
          <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
          Aggregated Remote Roles • Updated Daily
        </div>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold mb-3 sm:mb-5 leading-tight text-gray-900 w-full">
          Remote Frontend Developer Jobs
        </h1>
        <p className="text-sm sm:text-base max-w-2xl mx-auto mb-3 text-gray-600">
          Aggregated from remote job boards, company ATS boards, and LinkedIn. Browse React, TypeScript, Next.js, Vue, and Angular roles from remote-first employers.
        </p>

        <div className="mb-4">
          <Link
            href="/referrals"
            prefetch={false}
            className="inline-flex items-center gap-1.5 bg-[#eff6ff] hover:bg-[#dbeafe] text-[#2563eb] border border-[#bfdbfe] px-3.5 py-1 rounded-full text-xs font-bold transition-all shadow-sm group"
          >
            <span>🤝 Community Referrals:</span>
            <span className="font-normal text-blue-700">Post free or unlock with Pro</span>
            <span className="group-hover:translate-x-0.5 transition-transform">→</span>
          </Link>
        </div>

        {!isSubscribed && (
          <div className="flex flex-col items-center justify-center gap-1.5 mb-6 mt-1">
            <Link
              href="/pricing"
              prefetch={false}
              className="w-full sm:w-auto bg-[#d97706] hover:bg-[#b45309] text-white px-6 sm:px-8 py-3.5 rounded-full font-bold shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2 text-sm sm:text-base transition-colors text-center"
            >
              ⭐ Unlock All Jobs & Referrals - $9/mo{localPrice ? ` (~${localPrice.formatted})` : ""}
            </Link>
            {localPrice && (
              <span className="text-xs text-gray-500">
                Approx. {localPrice.formatted}/mo estimated local price ({localPrice.currency})
              </span>
            )}
          </div>
        )}

        {/* Search Bar Container */}
        <div className="w-full max-w-2xl mx-auto mt-2 mb-4 relative">
          <div className="relative flex items-center bg-white border border-[#e2e2e6] hover:border-gray-300 focus-within:border-[#2563eb] focus-within:ring-4 focus-within:ring-blue-500/10 rounded-full shadow-sm hover:shadow-md transition-all duration-200">
            {/* Search Icon */}
            <div className="pl-5 text-gray-400 pointer-events-none flex items-center justify-center">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            {/* Input */}
            <input
              type="text"
              placeholder="Search by title, company, or technology (e.g. React, Senior)..."
              value={filters.q}
              onChange={(e) =>
                handleFilterChange({ ...filters, q: e.target.value })
              }
              aria-label="Search remote frontend jobs"
              className="w-full bg-transparent py-3.5 sm:py-4 pl-3.5 pr-10 text-sm sm:text-base text-gray-900 placeholder:text-gray-400 outline-none border-none ring-0 focus:ring-0"
            />

            {/* Clear Button */}
            {filters.q && (
              <button
                type="button"
                onClick={() => handleFilterChange({ ...filters, q: "" })}
                aria-label="Clear search query"
                className="pr-5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer flex items-center justify-center"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* Popular Tech Quick Filter Pills — spaced with clean breathing room */}
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-2xl mx-auto mb-8 px-2">
          <span className="text-xs text-gray-400 font-medium mr-0.5">Popular:</span>
          {["React", "TypeScript", "Next.js", "Vue", "Angular", "Senior", "Lead"].map((tag) => {
            const isActive = filters.q.toLowerCase() === tag.toLowerCase();
            return (
              <button
                key={tag}
                type="button"
                onClick={() => handleFilterChange({ ...filters, q: isActive ? "" : tag })}
                className={`text-xs px-3.5 py-1.5 rounded-full font-medium transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#2563eb] text-white shadow-sm border border-[#2563eb]"
                    : "bg-white hover:bg-gray-50 text-gray-600 hover:text-gray-900 border border-gray-200 hover:border-gray-300 shadow-xs"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </section>

      {/* ─── Main Content ───────────────────── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 flex-1 bg-white">
        <div className="flex gap-6">

          {/* Results */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-gray-600">
                {!dataLoaded ? (
                  <span className="skeleton inline-block h-4 w-32" />
                ) : (
                  <>
                    <span className="font-semibold text-[#2563eb]">
                      {totalJobs.toLocaleString()}
                    </span>{" "}
                    {totalJobs === 1 ? "job" : "jobs"} found
                  </>
                )}
              </p>
              {/* Filter toggle button */}
              <button
                onClick={() => isSubscribed ? setShowFilters(true) : setUpgradeModalContext("filters")}
                aria-label="Toggle job filters"
                className="btn-secondary inline-flex items-center gap-2 min-h-[40px] px-3 text-sm"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
                </svg>
                Filters
                {activeFilterCount > 0 && (
                  <span className="bg-[#2563eb] text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Job Cards - responsive grid */}
            <div className="relative">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {!dataLoaded
                  ? Array.from({ length: 6 }).map((_, i) => (
                    <JobCardSkeleton key={i} />
                  ))
                  : jobs.map((job, index) => (
                    <React.Fragment key={job.id}>
                      <JobCard
                        job={job}
                        index={index}
                        isSaved={savedJobIds.includes(job.id)}
                        onSave={(e) => handleSaveJob(job.id, e)}
                        queryString={queryString}
                      />

                    </React.Fragment>
                  ))}
              </div>
            </div>

            {/* Empty state with recovery action */}
            {dataLoaded && jobs.length === 0 && (
              <div className="text-center py-16 sm:py-20 text-gray-900 bg-gray-50 rounded-2xl border border-gray-200 p-6">
                <div className="text-5xl mb-4">🔍</div>
                <h3 className="text-lg font-bold mb-2">
                  No matching jobs found
                </h3>
                <p className="text-sm text-gray-600 mb-6 max-w-sm mx-auto">
                  Try broadening your keyword search or clearing active filters to see all available remote roles.
                </p>
                <button
                  type="button"
                  onClick={() => handleFilterChange({ ...filters, q: "" })}
                  className="px-6 py-2.5 bg-[#2563eb] text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Clear Search &amp; View All Jobs
                </button>
              </div>
            )}

            {/* Pagination */}
            {dataLoaded && totalJobs > 0 && (
              <nav aria-label="Jobs pagination" className="flex flex-col sm:flex-row items-center justify-between mt-6 sm:mt-8 border-t border-[#e2e2e6] pt-4 sm:pt-6 gap-3 sm:gap-4">
                {page > 1 ? (
                  <Link
                    href={(() => {
                      const qs = buildQueryString(filters, page - 1);
                      return qs ? `/?${qs}` : "/";
                    })()}
                    prefetch={false}
                    onClick={(e) => {
                      e.preventDefault();
                      handlePageChange(page - 1);
                    }}
                    aria-label="Previous page"
                    className="btn-secondary w-full sm:w-auto px-4 py-2 text-sm min-h-[44px]"
                  >
                    ← Previous
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="btn-secondary w-full sm:w-auto px-4 py-2 text-sm opacity-30 cursor-not-allowed min-h-[44px]"
                  >
                    ← Previous
                  </span>
                )}

                <div className="flex items-center gap-2 order-first sm:order-none">
                  {(() => {
                    const limit = 12;
                    const totalPages = Math.ceil(totalJobs / limit);

                    let startPage = Math.max(1, page - 1);
                    let endPage = Math.min(totalPages, page + 1);

                    // Adjust to always show 3 pages if possible
                    if (endPage - startPage < 2) {
                      if (startPage === 1) {
                        endPage = Math.min(totalPages, 3);
                      } else if (endPage === totalPages) {
                        startPage = Math.max(1, totalPages - 2);
                      }
                    }

                    const pages = [];
                    for (let i = startPage; i <= endPage; i++) {
                      const qs = buildQueryString(filters, i);
                      const href = qs ? `/?${qs}` : "/";
                      pages.push(
                        <Link
                          key={i}
                          href={href}
                          prefetch={false}
                          onClick={(e) => {
                            e.preventDefault();
                            handlePageChange(i);
                          }}
                          aria-label={`Page ${i}`}
                          aria-current={page === i ? "page" : undefined}
                          className={`w-10 h-10 rounded-lg flex items-center justify-center text-sm font-semibold transition-colors ${page === i
                            ? "bg-[#2563eb] text-white"
                            : "bg-white text-gray-600 hover:text-gray-900 border border-[#e2e2e6] hover:border-[#444]"
                            }`}
                        >
                          {i}
                        </Link>
                      );
                    }
                    return pages;
                  })()}
                </div>

                {hasMore ? (
                  <Link
                    href={(() => {
                      const qs = buildQueryString(filters, page + 1);
                      return qs ? `/?${qs}` : "/";
                    })()}
                    prefetch={false}
                    onClick={(e) => {
                      e.preventDefault();
                      handlePageChange(page + 1);
                    }}
                    aria-label="Next page"
                    className="btn-secondary w-full sm:w-auto px-4 py-2 text-sm min-h-[44px]"
                  >
                    Next →
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="btn-secondary w-full sm:w-auto px-4 py-2 text-sm opacity-30 cursor-not-allowed min-h-[44px]"
                  >
                    Next →
                  </span>
                )}
              </nav>
            )}
          </div>
        </div>
      </main>

      {/* ─── Mobile Bottom Sheet for Filters (Pro only) ── */}
      {isSubscribed && (
        <BottomSheet
          isOpen={showFilters}
          onClose={() => setShowFilters(false)}
          title="Filters"
        >
          <FilterSidebar
            filters={filters}
            facets={facets}
            onFilterChange={handleFilterChange}
            onApply={() => setShowFilters(false)}
            totalResults={totalJobs}
            isSubscribed={isSubscribed}
            savedPresets={savedPresets}
            onSavePreset={handleSavePreset}
            onLoadPreset={handleLoadPreset}
            onDeletePreset={handleDeletePreset}
            onUpgradeClick={() => setUpgradeModalContext("filters")}
          />
        </BottomSheet>
      )}

      {/* ─── Upgrade Modal ── */}
      <UpgradeModal
        isOpen={upgradeModalContext !== null}
        onClose={() => setUpgradeModalContext(null)}
        context={upgradeModalContext || "search"}
      />

    </>
  );
}
