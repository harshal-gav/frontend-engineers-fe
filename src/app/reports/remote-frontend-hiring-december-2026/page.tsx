import Link from "next/link";
import type { Metadata } from "next";
import {
  formatDisplayDate,
  formatUsdShort,
  getMonthlyHiringReportStats,
} from "@/lib/job-insights.server";

export const revalidate = false;

const REPORT_SLUG = "remote-frontend-hiring-december-2026";
const REPORT_URL = `https://www.frontendengineers.com/reports/${REPORT_SLUG}`;

export const metadata: Metadata = {
  title: "Remote Frontend Hiring Report (Dec 2026) | FrontendEngineers",
  description:
    "Data report analyzing remote frontend developer demand by framework, country restrictions, seniority mix, and employer-disclosed USD salaries.",
  alternates: {
    canonical: `/reports/${REPORT_SLUG}`,
  },
  openGraph: {
    title: "Remote Frontend Hiring Report — December 2026",
    description:
      "Empirical analysis of active remote frontend listings: framework share, region restrictions, seniority, and disclosed compensation.",
    type: "article",
    url: REPORT_URL,
    siteName: "FrontendEngineers.com",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "Remote Frontend Hiring Report December 2026" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Remote Frontend Hiring Report — December 2026",
    description:
      "Empirical analysis of active remote frontend listings: framework share, region restrictions, seniority, and disclosed compensation.",
    images: ["/og-image.jpg"],
  },
};

export default function December2026HiringReportPage() {
  const stats = getMonthlyHiringReportStats();
  const topFw = stats.frameworkDemand[0];
  const tsFw = stats.frameworkDemand.find((f) => f.key === "typescript");
  const globalScope = stats.remoteScopeBreakdown.find((s) =>
    s.label.toLowerCase().includes("worldwide")
  );
  const topSeniority = stats.seniorityBreakdown[0];
  const windowLabel = `${formatDisplayDate(stats.windowStartIso)} – ${formatDisplayDate(stats.windowEndIso)}`;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: "Remote Frontend Hiring Report — December 2026",
    description: `Empirical breakdown of ${stats.totalActiveJobs} deduplicated remote frontend developer listings across ${stats.uniqueCompanies} employers (${windowLabel}).`,
    datePublished: "2026-12-28T00:00:00.000Z",
    dateModified: stats.generatedIso,
    image: ["https://www.frontendengineers.com/og-image.jpg"],
    author: {
      "@type": "Organization",
      "@id": "https://www.frontendengineers.com/#organization",
      name: "FrontendEngineers.com Engineering & Research",
      url: "https://www.frontendengineers.com/about",
    },
    publisher: {
      "@type": "Organization",
      "@id": "https://www.frontendengineers.com/#organization",
      name: "FrontendEngineers.com",
      url: "https://www.frontendengineers.com",
      logo: {
        "@type": "ImageObject",
        url: "https://www.frontendengineers.com/icon.png",
      },
    },
    mainEntityOfPage: REPORT_URL,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.frontendengineers.com" },
      { "@type": "ListItem", position: 2, name: "Hiring Reports", item: "https://www.frontendengineers.com/reports" },
      { "@type": "ListItem", position: 3, name: "December 2026 Report", item: REPORT_URL },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <div className="min-h-screen bg-white text-gray-800 py-12 sm:py-16 px-4">
        <div className="max-w-4xl mx-auto">
          <nav aria-label="Breadcrumb" className="mb-6">
            <ol className="flex items-center gap-1.5 text-sm text-gray-500 flex-wrap">
              <li><Link href="/" className="hover:text-[#2563eb] transition-colors">Home</Link></li>
              <li aria-hidden="true" className="text-gray-400">›</li>
              <li><Link href="/reports" className="hover:text-[#2563eb] transition-colors">Hiring Reports</Link></li>
              <li aria-hidden="true" className="text-gray-400">›</li>
              <li className="text-gray-700 font-medium" aria-current="page">December 2026</li>
            </ol>
          </nav>

          <header className="mb-10">
            <div className="inline-flex items-center gap-2 bg-blue-50 text-[#2563eb] border border-blue-100 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-4">
              Monthly Market Research · n = {stats.totalActiveJobs} active roles
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-gray-900 mb-4 leading-tight">
              Remote Frontend Hiring Report — December 2026
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600 mb-6">
              <span>By <strong>FrontendEngineers.com Engineering &amp; Research</strong></span>
              <span>•</span>
              <time dateTime="2026-12-28">Published Dec 28, 2026</time>
              <span>•</span>
              <span>Data updated {formatDisplayDate(stats.generatedIso)}</span>
            </div>

            {/* Direct Answer Box */}
            <div className="bg-gray-50 border border-[#e2e2e6] rounded-2xl p-5 sm:p-6">
              <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500 mb-2">
                Executive Summary
              </h2>
              <p className="text-base text-gray-800 leading-relaxed">
                Across <strong>{stats.totalActiveJobs}</strong> deduplicated remote frontend developer listings from{" "}
                <strong>{stats.uniqueCompanies}</strong> employers posted between {windowLabel},{" "}
                {topFw ? `${topFw.label} leads framework demand at ${topFw.pct}% (${topFw.count} roles)` : "React leads demand"}
                {tsFw ? `, while ${tsFw.label} is required in ${tsFw.pct}% (${tsFw.count} roles)` : ""}.{" "}
                {globalScope
                  ? `Only ${globalScope.pct}% (${globalScope.count} roles) are explicitly global/worldwide without country restrictions`
                  : "Most roles specify country or regional eligibility"}
                {topSeniority ? `, and ${topSeniority.label} roles account for ${topSeniority.pct}% of all openings.` : "."}
              </p>
            </div>
          </header>

          {/* Methodology & Sample Size */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Method &amp; Sample Size</h2>
            <div className="text-sm text-gray-600 space-y-2 leading-relaxed border-l-4 border-[#2563eb] pl-4">
              <p>
                <strong>Sample:</strong> {stats.totalActiveJobs} active remote frontend listings ({stats.uniqueCompanies} distinct hiring companies) collected between {windowLabel} from public remote job APIs/RSS feeds, company Greenhouse/Ashby/Lever ATS boards, and LinkedIn&apos;s public guest job API.
              </p>
              <p>
                <strong>Cleaning &amp; Deduplication:</strong> Listings are filtered to remove backend-only, fullstack, hybrid, on-site, missing-company, and title-repeating records, and collapsed by canonical application URL plus normalized <code>company + title</code> so multi-city postings of the same role are counted once.
              </p>
              <p>
                <strong>Tagging &amp; Caveats:</strong> Tech stack, seniority, employment type, and region scope are extracted via deterministic pattern matching ([enrich-jobs-ai.js]). Salary statistics reflect <em>only</em> listings where employers explicitly published an annual USD pay band in the job text, which skews toward US pay-transparency jurisdictions.
              </p>
            </div>
          </section>

          {/* 1. Framework & Skill Demand */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">1. Framework &amp; Skill Demand</h2>
            <div className="overflow-x-auto border border-[#e2e2e6] rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b border-[#e2e2e6]">
                  <tr>
                    <th className="px-4 py-3">Technology / Skill</th>
                    <th className="px-4 py-3 text-right">Matching Roles</th>
                    <th className="px-4 py-3 text-right">Share of Listings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e2e6]">
                  {stats.frameworkDemand.map((row) => (
                    <tr key={row.key}>
                      <td className="px-4 py-3 font-medium text-gray-900">{row.label}</td>
                      <td className="px-4 py-3 text-right">{row.count}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#2563eb]">{row.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2. Region Restrictions */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">2. Remote Eligibility &amp; Top Regions</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="border border-[#e2e2e6] rounded-xl p-5">
                <h3 className="font-bold text-gray-900 mb-3">Geographic Scope</h3>
                <ul className="space-y-2.5 text-sm">
                  {stats.remoteScopeBreakdown.map((item) => (
                    <li key={item.label} className="flex items-center justify-between">
                      <span className="text-gray-700">{item.label}</span>
                      <span className="font-semibold text-gray-900">
                        {item.count} ({item.pct}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border border-[#e2e2e6] rounded-xl p-5">
                <h3 className="font-bold text-gray-900 mb-3">Top 10 Countries / Regions</h3>
                <ul className="space-y-2 text-sm">
                  {stats.topCountries.map((c) => (
                    <li key={c.country} className="flex items-center justify-between">
                      <span className="text-gray-700 truncate pr-2">{c.country}</span>
                      <span className="font-semibold text-gray-900 shrink-0">
                        {c.count} ({c.pct}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* 3. Seniority & Employment Type */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">3. Seniority &amp; Employment Structure</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="border border-[#e2e2e6] rounded-xl p-5">
                <h3 className="font-bold text-gray-900 mb-3">Seniority Distribution</h3>
                <ul className="space-y-2.5 text-sm">
                  {stats.seniorityBreakdown.map((s) => (
                    <li key={s.label} className="flex items-center justify-between">
                      <span className="text-gray-700">{s.label}</span>
                      <span className="font-semibold text-gray-900">
                        {s.count} ({s.pct}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border border-[#e2e2e6] rounded-xl p-5">
                <h3 className="font-bold text-gray-900 mb-3">Employment Type</h3>
                <ul className="space-y-2.5 text-sm">
                  {stats.employmentBreakdown.map((e) => (
                    <li key={e.label} className="flex items-center justify-between">
                      <span className="text-gray-700">{e.label}</span>
                      <span className="font-semibold text-gray-900">
                        {e.count} ({e.pct}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* 4. Disclosed Salaries */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">4. Employer-Disclosed USD Compensation</h2>
            {stats.salarySummary ? (
              <>
                <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                  Out of {stats.totalActiveJobs} active roles, <strong>{stats.salarySummary.sampleSize} listings</strong> ({Math.round((stats.salarySummary.sampleSize / stats.totalActiveJobs) * 1000) / 10}%) explicitly included an annual USD salary range in the job text. Across those disclosed ranges, the median midpoint range is{" "}
                  <strong>{formatUsdShort(stats.salarySummary.medianMin)}–{formatUsdShort(stats.salarySummary.medianMax)} USD</strong>{" "}
                  (observed span: {formatUsdShort(stats.salarySummary.minObserved)} to {formatUsdShort(stats.salarySummary.maxObserved)} USD).
                </p>
                {stats.disclosedSalaryBySeniority.length > 0 && (
                  <div className="overflow-x-auto border border-[#e2e2e6] rounded-xl">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b border-[#e2e2e6]">
                        <tr>
                          <th className="px-4 py-3">Seniority Tier</th>
                          <th className="px-4 py-3 text-right">Disclosed Sample (n)</th>
                          <th className="px-4 py-3 text-right">Median Range (USD)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e2e2e6]">
                        {stats.disclosedSalaryBySeniority.map((row) => (
                          <tr key={row.seniority}>
                            <td className="px-4 py-3 font-medium text-gray-900">{row.seniority}</td>
                            <td className="px-4 py-3 text-right">{row.sampleSize}</td>
                            <td className="px-4 py-3 text-right font-semibold text-gray-900">
                              {formatUsdShort(row.medianMin)}–{formatUsdShort(row.medianMax)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-600">
                Insufficient employer-disclosed USD salary ranges in the current snapshot to compute summary statistics.
              </p>
            )}
          </section>

          {/* Explore Live Category Pages */}
          <section className="border-t border-[#e2e2e6] pt-8">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Explore Live Filtered Job Categories</h2>
            <div className="flex flex-wrap gap-2">
              <Link href="/remote-react-jobs" className="px-4 py-2 rounded-full bg-gray-100 hover:bg-[#2563eb] hover:text-white text-sm font-medium transition-colors">Remote React Jobs</Link>
              <Link href="/remote-typescript-jobs" className="px-4 py-2 rounded-full bg-gray-100 hover:bg-[#2563eb] hover:text-white text-sm font-medium transition-colors">Remote TypeScript Jobs</Link>
              <Link href="/remote-nextjs-jobs" className="px-4 py-2 rounded-full bg-gray-100 hover:bg-[#2563eb] hover:text-white text-sm font-medium transition-colors">Remote Next.js Jobs</Link>
              <Link href="/remote-vue-jobs" className="px-4 py-2 rounded-full bg-gray-100 hover:bg-[#2563eb] hover:text-white text-sm font-medium transition-colors">Remote Vue Jobs</Link>
              <Link href="/remote-angular-jobs" className="px-4 py-2 rounded-full bg-gray-100 hover:bg-[#2563eb] hover:text-white text-sm font-medium transition-colors">Remote Angular Jobs</Link>
              <Link href="/remote-frontend-jobs-worldwide" className="px-4 py-2 rounded-full bg-gray-100 hover:bg-[#2563eb] hover:text-white text-sm font-medium transition-colors">Worldwide Remote Jobs</Link>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
