import type { Job } from "./jobs";
import { deduplicateJobs, filterActiveJobs, getRawFileJobs } from "./jobs.server";

export interface DisclosedSalarySummary {
  sampleSize: number;
  minObserved: number;
  maxObserved: number;
  medianMin: number;
  medianMax: number;
}

export interface CategoryLiveInsights {
  openCount: number;
  globalCount: number;
  regionalCount: number;
  countryCount: number;
  topLocations: Array<{ label: string; count: number }>;
  seniorityMix: Array<{ label: string; count: number; pct: number }>;
  lastUpdatedIso: string | null;
  lastUpdatedFormatted: string;
  salarySummary: DisclosedSalarySummary | null;
}

export interface HiringReportStats {
  totalActiveJobs: number;
  uniqueCompanies: number;
  windowStartIso: string | null;
  windowEndIso: string | null;
  generatedIso: string;
  frameworkDemand: Array<{ key: string; label: string; count: number; pct: number }>;
  seniorityBreakdown: Array<{ label: string; count: number; pct: number }>;
  remoteScopeBreakdown: Array<{ label: string; count: number; pct: number }>;
  employmentBreakdown: Array<{ label: string; count: number; pct: number }>;
  topCountries: Array<{ country: string; count: number; pct: number }>;
  salarySummary: DisclosedSalarySummary | null;
  disclosedSalaryBySeniority: Array<{
    seniority: string;
    sampleSize: number;
    medianMin: number;
    medianMax: number;
  }>;
}

export function extractAnnualUsdSalaryRange(
  description: string | null | undefined
): { min: number; max: number } | null {
  if (!description) return null;
  const match = description.match(
    /\$\s*(\d{2,3}),(\d{3})\s*[-–to]+\s*\$?\s*(\d{2,3}),(\d{3})/
  );
  if (!match) return null;

  const min = parseInt(match[1] + match[2], 10);
  const max = parseInt(match[3] + match[4], 10);

  if (
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min < 20000 ||
    max < min ||
    max > 1000000
  ) {
    return null;
  }

  return { min, max };
}

function summarizeSalaries(
  ranges: Array<{ min: number; max: number }>,
  minSampleSize = 5
): DisclosedSalarySummary | null {
  if (ranges.length < minSampleSize) return null;

  const mins = ranges.map((r) => r.min).sort((a, b) => a - b);
  const maxs = ranges.map((r) => r.max).sort((a, b) => a - b);
  const mid = Math.floor(ranges.length / 2);

  return {
    sampleSize: ranges.length,
    minObserved: mins[0],
    maxObserved: maxs[maxs.length - 1],
    medianMin: mins[mid],
    medianMax: maxs[mid],
  };
}

export function formatUsdShort(amount: number): string {
  return `$${Math.round(amount / 1000)}k`;
}

export function formatDisplayDate(iso: string | null): string {
  if (!iso) return "Recently";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Recently";
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function getCategoryLiveInsights(jobs: Job[]): CategoryLiveInsights {
  let globalCount = 0;
  let regionalCount = 0;
  let countryCount = 0;

  const locMap = new Map<string, number>();
  const seniorityMap = new Map<string, number>();
  const salaryRanges: Array<{ min: number; max: number }> = [];

  let newestMs = 0;
  let newestIso: string | null = null;

  for (const job of jobs) {
    const scope = job.aiTags?.remoteScope;
    if (scope === "GLOBAL") globalCount++;
    else if (scope === "REGION") regionalCount++;
    else countryCount++;

    const loc = (job.country || "Remote").trim();
    if (loc && loc.toLowerCase() !== "remote") {
      locMap.set(loc, (locMap.get(loc) || 0) + 1);
    }

    const sen = job.aiTags?.seniority || "mid";
    seniorityMap.set(sen, (seniorityMap.get(sen) || 0) + 1);

    if (job.postedAt) {
      const ms = new Date(job.postedAt).getTime();
      if (!Number.isNaN(ms) && ms > newestMs) {
        newestMs = ms;
        newestIso = job.postedAt;
      }
    }

    const sal = extractAnnualUsdSalaryRange(job.description);
    if (sal) salaryRanges.push(sal);
  }

  const total = jobs.length || 1;
  const seniorityLabels: Record<string, string> = {
    senior: "Senior",
    mid: "Mid-Level",
    junior: "Junior / Entry",
    lead: "Lead",
    principal: "Principal / Staff",
    manager: "Manager",
  };

  const seniorityMix = [...seniorityMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({
      label: seniorityLabels[key] || key,
      count,
      pct: Math.round((count / total) * 100),
    }));

  const topLocations = [...locMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, count]) => ({ label, count }));

  return {
    openCount: jobs.length,
    globalCount,
    regionalCount,
    countryCount,
    topLocations,
    seniorityMix,
    lastUpdatedIso: newestIso,
    lastUpdatedFormatted: formatDisplayDate(newestIso),
    salarySummary: summarizeSalaries(salaryRanges, 5),
  };
}

export function getCleanActiveJobs(): Job[] {
  return deduplicateJobs(filterActiveJobs(getRawFileJobs()));
}

export function getMonthlyHiringReportStats(): HiringReportStats {
  const jobs = getCleanActiveJobs();
  const total = jobs.length || 1;

  const companies = new Set(
    jobs.map((j) => (j.company?.name || "").trim().toLowerCase()).filter(Boolean)
  );

  let minMs = Infinity;
  let maxMs = 0;
  let windowStartIso: string | null = null;
  let windowEndIso: string | null = null;

  const stackCounts = new Map<string, number>();
  const seniorityCounts = new Map<string, number>();
  const scopeCounts = new Map<string, number>();
  const empCounts = new Map<string, number>();
  const countryCounts = new Map<string, number>();
  const salaryRanges: Array<{ min: number; max: number }> = [];
  const salaryBySeniority = new Map<string, Array<{ min: number; max: number }>>();

  for (const job of jobs) {
    if (job.postedAt) {
      const ms = new Date(job.postedAt).getTime();
      if (!Number.isNaN(ms)) {
        if (ms < minMs) {
          minMs = ms;
          windowStartIso = job.postedAt;
        }
        if (ms > maxMs) {
          maxMs = ms;
          windowEndIso = job.postedAt;
        }
      }
    }

    for (const tag of job.aiTags?.stack || []) {
      stackCounts.set(tag, (stackCounts.get(tag) || 0) + 1);
    }

    const sen = job.aiTags?.seniority || "mid";
    seniorityCounts.set(sen, (seniorityCounts.get(sen) || 0) + 1);

    const scope = job.aiTags?.remoteScope || "COUNTRY";
    scopeCounts.set(scope, (scopeCounts.get(scope) || 0) + 1);

    const emp = job.aiTags?.employmentType || "fulltime";
    empCounts.set(emp, (empCounts.get(emp) || 0) + 1);

    const ctry = (job.country || "Remote").trim();
    if (ctry && ctry.toLowerCase() !== "remote") {
      countryCounts.set(ctry, (countryCounts.get(ctry) || 0) + 1);
    }

    const sal = extractAnnualUsdSalaryRange(job.description);
    if (sal) {
      salaryRanges.push(sal);
      const list = salaryBySeniority.get(sen) || [];
      list.push(sal);
      salaryBySeniority.set(sen, list);
    }
  }

  const stackDisplay: Record<string, string> = {
    react: "React",
    javascript: "JavaScript",
    typescript: "TypeScript",
    css: "CSS",
    html: "HTML",
    accessibility: "Accessibility (WCAG / a11y)",
    angular: "Angular",
    redux: "Redux",
    jest: "Jest",
    nextjs: "Next.js",
    vue: "Vue.js",
    graphql: "GraphQL",
    sass: "Sass / SCSS",
    figma: "Figma",
    playwright: "Playwright",
    tailwind: "Tailwind CSS",
    cypress: "Cypress",
    svelte: "Svelte",
  };

  const frameworkDemand = [...stackCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([key, count]) => ({
      key,
      label: stackDisplay[key] || key,
      count,
      pct: Math.round((count / total) * 1000) / 10,
    }));

  const senLabels: Record<string, string> = {
    senior: "Senior",
    mid: "Mid-Level",
    junior: "Junior / Entry",
    lead: "Lead",
    principal: "Principal / Staff",
    manager: "Manager",
  };

  const seniorityBreakdown = [...seniorityCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, count]) => ({
      label: senLabels[k] || k,
      count,
      pct: Math.round((count / total) * 1000) / 10,
    }));

  const scopeLabels: Record<string, string> = {
    COUNTRY: "Country-Restricted Remote",
    REGION: "Region / Timezone-Restricted Remote",
    GLOBAL: "Worldwide / Global Remote",
  };

  const remoteScopeBreakdown = [...scopeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, count]) => ({
      label: scopeLabels[k] || k,
      count,
      pct: Math.round((count / total) * 1000) / 10,
    }));

  const empLabels: Record<string, string> = {
    fulltime: "Full-Time",
    contract: "Contract / Freelance",
    b2b: "B2B",
    internship: "Internship",
    parttime: "Part-Time",
  };

  const employmentBreakdown = [...empCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, count]) => ({
      label: empLabels[k] || k,
      count,
      pct: Math.round((count / total) * 1000) / 10,
    }));

  const topCountries = [...countryCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([country, count]) => ({
      country,
      count,
      pct: Math.round((count / total) * 1000) / 10,
    }));

  const disclosedSalaryBySeniority = [...salaryBySeniority.entries()]
    .map(([sen, list]) => {
      const sum = summarizeSalaries(list, 3);
      if (!sum) return null;
      return {
        seniority: senLabels[sen] || sen,
        sampleSize: sum.sampleSize,
        medianMin: sum.medianMin,
        medianMax: sum.medianMax,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    totalActiveJobs: jobs.length,
    uniqueCompanies: companies.size,
    windowStartIso,
    windowEndIso,
    generatedIso: windowEndIso || new Date().toISOString(),
    frameworkDemand,
    seniorityBreakdown,
    remoteScopeBreakdown,
    employmentBreakdown,
    topCountries,
    salarySummary: summarizeSalaries(salaryRanges, 5),
    disclosedSalaryBySeniority,
  };
}
