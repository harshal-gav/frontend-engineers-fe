/**
 * tests/seo-audit-fixes.test.ts
 *
 * Automated tests verifying SEO, AEO, GEO, data quality, category filter fixes,
 * and AI referral detection.
 *
 * Usage:
 *   npx tsx tests/seo-audit-fixes.test.ts
 */

import { ALL_LANDING_PAGES, getLandingPageConfig } from "../src/lib/landing-pages";
import {
  extractAnnualUsdSalaryRange,
  getCleanActiveJobs,
  getMonthlyHiringReportStats,
} from "../src/lib/job-insights.server";
import { detectAiReferralSource } from "../src/lib/analytics";
import type { Job } from "../src/lib/jobs";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASS: ${message}`);
}

function makeJob(partial: Partial<Job>): Job {
  return {
    id: "j1",
    title: "Frontend Developer",
    description: "Build web interfaces.",
    location: "Remote",
    country: "United States",
    remoteType: "REMOTE",
    postedAt: "2026-12-20T00:00:00.000Z",
    sourceHash: "h1",
    applyUrl: "https://example.com/apply",
    company: {
      id: "acme",
      name: "Acme Corp",
      logoUrl: null,
      industry: "Technology",
      website: null,
    },
    ...partial,
  };
}

function runTests() {
  console.log("Running SEO, AEO & Data Quality Tests...\n");

  // 1. Category page titles, filterHref, and count invariants
  assert(ALL_LANDING_PAGES.length === 17, `Expected 17 category pages (got ${ALL_LANDING_PAGES.length})`);

  for (const page of ALL_LANDING_PAGES) {
    assert(
      !page.title.endsWith("| Frontend"),
      `Title for /${page.slug} is not truncated (${page.title})`
    );
    assert(
      page.title.length <= 60,
      `Title for /${page.slug} is <= 60 chars (${page.title.length})`
    );
    assert(
      page.filterHref.startsWith("/?"),
      `filterHref for /${page.slug} points to filtered list (${page.filterHref})`
    );
  }

  // 2. Word-boundary filter fixes (no "ts" in Payments or "us" in Austria/Australia)
  const tsConfig = getLandingPageConfig("remote-typescript-jobs")!;
  const paymentsJob = makeJob({
    title: "Senior Software Engineer, Frontend (Consumer - Payments)",
    aiTags: { stack: ["react"], remoteScope: "COUNTRY", eligibleRegions: ["United States"], seniority: "senior", employmentType: "fulltime" },
  });
  assert(
    tsConfig.filterFn(paymentsJob) === false,
    "remote-typescript-jobs does not false-match 'Payments' via 'ts'"
  );

  const usaConfig = getLandingPageConfig("remote-frontend-jobs-usa")!;
  for (const country of ["Austria", "Australia", "Belarus", "Cyprus", "Russia"]) {
    const nonUsJob = makeJob({
      country,
      aiTags: { stack: ["react"], remoteScope: "COUNTRY", eligibleRegions: [country], seniority: "mid", employmentType: "fulltime" },
    });
    assert(
      usaConfig.filterFn(nonUsJob) === false,
      `remote-frontend-jobs-usa does not false-match '${country}' via 'us'`
    );
  }

  // 3. Clean active dataset checks
  const activeJobs = getCleanActiveJobs();
  assert(activeJobs.length >= 600, `Clean active dataset has sufficient roles (${activeJobs.length})`);
  assert(
    !activeJobs.some((j) => /^(unknown|unknown company|company|technology company)$/i.test(j.company.name)),
    "Zero Unknown/generic company records remain in active dataset"
  );
  assert(
    !activeJobs.some((j) => j.company.name.toLowerCase() === j.title.toLowerCase()),
    "Zero company===title records remain in active dataset"
  );
  assert(
    !activeJobs.some((j) => (j.company.logoUrl || "").includes("logo.clearbit.com")),
    "Zero dead logo.clearbit.com URLs remain in active dataset"
  );

  // Every category page has substantial real supply (>= 25 roles)
  for (const page of ALL_LANDING_PAGES) {
    const count = activeJobs.filter(page.filterFn).length;
    assert(count >= 25, `Category /${page.slug} has sufficient real supply (${count} jobs)`);
  }

  // 4. Salary extraction & Hiring Report stats
  const parsedSal = extractAnnualUsdSalaryRange("Compensation: $120,000 - $165,000 annually");
  assert(
    parsedSal !== null && parsedSal.min === 120000 && parsedSal.max === 165000,
    "extractAnnualUsdSalaryRange parses annual USD range accurately"
  );
  assert(
    extractAnnualUsdSalaryRange("Hourly rate $45/hr") === null,
    "extractAnnualUsdSalaryRange ignores non-annual hourly amounts"
  );

  const report = getMonthlyHiringReportStats();
  assert(
    report.totalActiveJobs === activeJobs.length && report.frameworkDemand.length > 0,
    "getMonthlyHiringReportStats derives exact sample count from active jobs"
  );

  // 5. AI referral detection
  assert(
    detectAiReferralSource("https://chatgpt.com/c/123", "") === "chatgpt",
    "Detects chatgpt.com referrer"
  );
  assert(
    detectAiReferralSource("", "?utm_source=perplexity.ai") === "perplexity",
    "Detects perplexity utm_source"
  );
  assert(
    detectAiReferralSource("https://www.google.com/", "") === null,
    "Does not tag regular search referrers as AI"
  );

  console.log("\n🎉 All SEO, AEO & Data Quality tests passed!");
}

runTests();
