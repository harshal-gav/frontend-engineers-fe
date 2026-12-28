import Link from "next/link";
import type { Job } from "@/lib/jobs";
import type { LandingPageConfig } from "@/lib/landing-pages";
import {
  formatUsdShort,
  getCategoryLiveInsights,
} from "@/lib/job-insights.server";
import FaqSchema from "@/components/FaqSchema";
import LandingJobList from "@/components/LandingJobList";

export const CATEGORY_PAGE_SIZE = 50;

function stripDescriptionsForList(jobs: Job[]): Job[] {
  return jobs.map((job) => ({
    ...job,
    description: null,
  }));
}

function Breadcrumbs({
  label,
  slug,
  currentPage,
}: {
  label: string;
  slug: string;
  currentPage: number;
}) {
  const itemListElement = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: "https://www.frontendengineers.com",
    },
    {
      "@type": "ListItem",
      position: 2,
      name: label,
      item: `https://www.frontendengineers.com/${slug}`,
    },
  ];

  if (currentPage > 1) {
    itemListElement.push({
      "@type": "ListItem",
      position: 3,
      name: `Page ${currentPage}`,
      item: `https://www.frontendengineers.com/${slug}/page/${currentPage}`,
    });
  }

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <nav aria-label="Breadcrumb" className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-2">
        <ol className="flex items-center gap-1.5 text-sm text-gray-500 flex-wrap">
          <li>
            <Link href="/" className="hover:text-[#2563eb] transition-colors">
              Home
            </Link>
          </li>
          <li aria-hidden="true" className="text-gray-400">
            ›
          </li>
          {currentPage > 1 ? (
            <>
              <li>
                <Link href={`/${slug}`} className="hover:text-[#2563eb] transition-colors">
                  {label}
                </Link>
              </li>
              <li aria-hidden="true" className="text-gray-400">
                ›
              </li>
              <li className="text-gray-700 font-medium" aria-current="page">
                Page {currentPage}
              </li>
            </>
          ) : (
            <li className="text-gray-700 font-medium" aria-current="page">
              {label}
            </li>
          )}
        </ol>
      </nav>
    </>
  );
}

export default function CategoryLandingView({
  config,
  filteredJobs,
  currentPage = 1,
}: {
  config: LandingPageConfig;
  filteredJobs: Job[];
  currentPage?: number;
}) {
  const insights = getCategoryLiveInsights(filteredJobs);
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / CATEGORY_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * CATEGORY_PAGE_SIZE;
  const pageJobs = stripDescriptionsForList(
    filteredJobs.slice(startIndex, startIndex + CATEGORY_PAGE_SIZE)
  );

  const topSenText = insights.seniorityMix
    .slice(0, 3)
    .map((s) => `${s.label} (${s.pct}%)`)
    .join(", ");

  const topLocText = insights.topLocations
    .slice(0, 3)
    .map((l) => `${l.label} (${l.count})`)
    .join(", ");

  const directAnswer = `FrontendEngineers.com currently lists ${insights.openCount} active ${config.directAnswerSubject}, last updated ${insights.lastUpdatedFormatted}. Of these openings, ${insights.globalCount} have no country restrictions while ${insights.countryCount + insights.regionalCount} target specific countries or regions${topLocText ? ` (led by ${topLocText})` : ""}${topSenText ? `, with a seniority mix of ${topSenText}` : ""}.`;

  const pageHref = (p: number) => (p <= 1 ? `/${config.slug}` : `/${config.slug}/page/${p}`);

  return (
    <>
      <Breadcrumbs label={config.h1} slug={config.slug} currentPage={safePage} />

      <div className="min-h-screen bg-white">
        {/* Hero Section */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-8 sm:pt-10 sm:pb-10">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center gap-1.5 bg-[#f0fdf4] text-[#166534] border border-[#bbf7d0] px-3 sm:px-4 py-1.5 rounded-full text-[10px] sm:text-xs font-bold mb-4 sm:mb-6 shadow-sm uppercase tracking-wider">
              <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              {insights.openCount} Open Remote Roles • Updated {insights.lastUpdatedFormatted}
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold mb-4 sm:mb-5 leading-tight text-gray-900">
              {config.h1}
              {safePage > 1 ? ` — Page ${safePage}` : ""}
            </h1>

            {/* 2-3 Sentence Direct Answer */}
            <p className="text-sm sm:text-base max-w-3xl mx-auto text-gray-800 font-medium leading-relaxed mb-4">
              {directAnswer}
            </p>
            <p className="text-sm max-w-3xl mx-auto text-gray-600 leading-relaxed">
              {config.intro}
            </p>
          </div>

          {/* Live Database Summary Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 bg-gray-50 border border-[#e2e2e6] rounded-2xl p-4 sm:p-5">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                Open Roles
              </div>
              <div className="text-lg sm:text-xl font-bold text-gray-900 mt-0.5">
                {insights.openCount}
              </div>
              <div className="text-xs text-gray-500">
                Hybrid &amp; on-site excluded
              </div>
            </div>

            <div>
              <div className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                Eligible Regions
              </div>
              <div className="text-sm font-bold text-gray-900 mt-1">
                {insights.globalCount} Global · {insights.countryCount + insights.regionalCount} Regional
              </div>
              <div className="text-xs text-gray-500 truncate">
                {topLocText || "Remote"}
              </div>
            </div>

            <div>
              <div className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                Seniority Mix
              </div>
              <div className="text-sm font-bold text-gray-900 mt-1 truncate">
                {insights.seniorityMix[0]
                  ? `${insights.seniorityMix[0].label} (${insights.seniorityMix[0].pct}%)`
                  : "All Levels"}
              </div>
              <div className="text-xs text-gray-500 truncate">
                {insights.seniorityMix
                  .slice(1, 3)
                  .map((s) => `${s.label} ${s.pct}%`)
                  .join(" · ") || "Active roles"}
              </div>
            </div>

            <div>
              <div className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                {insights.salarySummary ? "Disclosed USD Pay" : "Last Updated"}
              </div>
              {insights.salarySummary ? (
                <>
                  <div className="text-sm font-bold text-gray-900 mt-1">
                    {formatUsdShort(insights.salarySummary.medianMin)}–{formatUsdShort(insights.salarySummary.medianMax)} median
                  </div>
                  <div className="text-xs text-gray-500">
                    Based on {insights.salarySummary.sampleSize} disclosed roles
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm font-bold text-gray-900 mt-1">
                    {insights.lastUpdatedFormatted}
                  </div>
                  <div className="text-xs text-gray-500">
                    Daily automated feed
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Job List */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-12">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6">
            <h2 className="text-2xl font-bold text-gray-900">
              Latest {config.h1} ({startIndex + 1}–{Math.min(startIndex + pageJobs.length, filteredJobs.length)} of {filteredJobs.length})
            </h2>
            <Link
              href={config.filterHref}
              prefetch={false}
              className="text-sm font-semibold text-[#2563eb] hover:underline"
            >
              Open in Interactive Search →
            </Link>
          </div>

          <LandingJobList jobs={pageJobs} />

          {/* Pagination + Filtered View All */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#e2e2e6] pt-6">
            <div className="flex items-center gap-2 flex-wrap justify-center">
              {safePage > 1 && (
                <Link
                  href={pageHref(safePage - 1)}
                  prefetch={false}
                  className="px-4 py-2 rounded-lg border border-[#e2e2e6] text-sm font-medium text-gray-700 hover:border-[#2563eb] hover:text-[#2563eb] transition-colors"
                >
                  ← Previous
                </Link>
              )}

              {totalPages > 1 &&
                Array.from({ length: totalPages }, (_, idx) => idx + 1).map((p) => (
                  <Link
                    key={p}
                    href={pageHref(p)}
                    prefetch={false}
                    aria-current={p === safePage ? "page" : undefined}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm font-semibold transition-colors ${
                      p === safePage
                        ? "bg-[#2563eb] text-white"
                        : "bg-white text-gray-600 border border-[#e2e2e6] hover:border-[#2563eb] hover:text-[#2563eb]"
                    }`}
                  >
                    {p}
                  </Link>
                ))}

              {safePage < totalPages && (
                <Link
                  href={pageHref(safePage + 1)}
                  prefetch={false}
                  className="px-4 py-2 rounded-lg border border-[#e2e2e6] text-sm font-medium text-gray-700 hover:border-[#2563eb] hover:text-[#2563eb] transition-colors"
                >
                  Next →
                </Link>
              )}
            </div>

            {safePage < totalPages ? (
              <Link
                href={pageHref(safePage + 1)}
                prefetch={false}
                className="inline-flex items-center gap-2 bg-[#2563eb] text-white px-6 py-2.5 rounded-full text-sm font-bold hover:bg-[#1d4ed8] transition-colors"
              >
                View All {filteredJobs.length} Jobs (Page {safePage + 1}) →
              </Link>
            ) : (
              <Link
                href={config.filterHref}
                prefetch={false}
                className="inline-flex items-center gap-2 bg-[#2563eb] text-white px-6 py-2.5 rounded-full text-sm font-bold hover:bg-[#1d4ed8] transition-colors"
              >
                Filter All {filteredJobs.length} Matching Jobs →
              </Link>
            )}
          </div>
        </section>

        {/* Related Pages */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Browse Related Job Categories &amp; Reports</h2>
          <div className="flex flex-wrap gap-2">
            {config.relatedPages.map((page) => (
              <Link
                key={page.href}
                href={page.href}
                prefetch={false}
                className="inline-flex items-center bg-gray-100 hover:bg-[#2563eb] hover:text-white text-gray-700 px-4 py-2 rounded-full text-sm font-medium transition-colors"
              >
                {page.label}
              </Link>
            ))}
            <Link
              href="/reports/remote-frontend-hiring-december-2026"
              prefetch={false}
              className="inline-flex items-center bg-blue-50 hover:bg-[#2563eb] hover:text-white text-[#2563eb] px-4 py-2 rounded-full text-sm font-medium transition-colors border border-blue-100"
            >
              Monthly Remote Frontend Hiring Report
            </Link>
          </div>
        </section>

        {/* FAQ Section */}
        <section className="max-w-4xl mx-auto px-4 pb-16">
          <FaqSchema items={config.faq} title={`FAQ: ${config.h1}`} />
        </section>
      </div>
    </>
  );
}
