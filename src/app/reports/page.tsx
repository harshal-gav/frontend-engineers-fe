import Link from "next/link";
import type { Metadata } from "next";
import { getMonthlyHiringReportStats, formatDisplayDate } from "@/lib/job-insights.server";

export const revalidate = false;

export const metadata: Metadata = {
  title: "Remote Frontend Hiring Reports | FrontendEngineers.com",
  description:
    "Monthly data reports analyzing remote frontend developer job demand by framework, regional restrictions, seniority, and employer-disclosed compensation.",
  alternates: {
    canonical: "/reports",
  },
  openGraph: {
    title: "Remote Frontend Hiring Reports | FrontendEngineers.com",
    description:
      "Monthly data reports analyzing remote frontend developer job demand by framework, regional restrictions, seniority, and employer-disclosed compensation.",
    url: "https://www.frontendengineers.com/reports",
    siteName: "FrontendEngineers.com",
    type: "website",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "Remote Frontend Hiring Reports" }],
  },
};

export default function ReportsIndexPage() {
  const stats = getMonthlyHiringReportStats();
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.frontendengineers.com" },
      { "@type": "ListItem", position: 2, name: "Hiring Reports", item: "https://www.frontendengineers.com/reports" },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="min-h-screen bg-white text-gray-700 py-16 px-4">
        <div className="max-w-4xl mx-auto">
          <nav aria-label="Breadcrumb" className="mb-6">
            <ol className="flex items-center gap-1.5 text-sm text-gray-500">
              <li><Link href="/" className="hover:text-[#2563eb] transition-colors">Home</Link></li>
              <li aria-hidden="true" className="text-gray-400">›</li>
              <li className="text-gray-700 font-medium" aria-current="page">Hiring Reports</li>
            </ol>
          </nav>

          <h1 className="text-4xl font-extrabold text-gray-900 mb-4">
            Remote Frontend Hiring Reports
          </h1>
          <p className="text-gray-600 mb-10 leading-relaxed max-w-2xl">
            Empirical monthly snapshots computed directly from active, deduplicated remote frontend developer listings on FrontendEngineers.com.
          </p>

          <article className="border border-[#e2e2e6] rounded-2xl p-6 sm:p-8 bg-gray-50/50 hover:border-[#2563eb] transition-colors">
            <div className="text-xs font-bold uppercase tracking-wider text-[#2563eb] mb-2">
              December 2026 Edition · Sample size: n = {stats.totalActiveJobs} roles
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-3">
              <Link href="/reports/remote-frontend-hiring-december-2026" className="hover:text-[#2563eb] transition-colors">
                Remote Frontend Hiring Report — December 2026
              </Link>
            </h2>
            <p className="text-sm text-gray-600 mb-4 leading-relaxed">
              Framework demand (React, TypeScript, Angular, Next.js, Vue), country vs. worldwide remote eligibility, seniority breakdown, and employer-disclosed USD pay ranges across {stats.uniqueCompanies} hiring organizations ({formatDisplayDate(stats.windowStartIso)} – {formatDisplayDate(stats.windowEndIso)}).
            </p>
            <Link
              href="/reports/remote-frontend-hiring-december-2026"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2563eb] hover:underline"
            >
              Read Full Report →
            </Link>
          </article>
        </div>
      </div>
    </>
  );
}
