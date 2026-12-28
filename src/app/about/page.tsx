import Link from "next/link";
import { Metadata } from "next";
import LocalPriceInline from "@/components/LocalPriceInline";

export const metadata: Metadata = {
  title: "About FrontendEngineers.com – Methodology & Editorial Policy",
  description:
    "Learn who runs FrontendEngineers.com and how we aggregate, filter, deduplicate, and refresh remote frontend developer jobs daily.",
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    title: "About FrontendEngineers.com – Methodology & Editorial Policy",
    description:
      "Learn who runs FrontendEngineers.com and how we aggregate, filter, deduplicate, and refresh remote frontend developer jobs daily.",
    url: "https://www.frontendengineers.com/about",
    siteName: "FrontendEngineers.com",
    type: "website",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "About FrontendEngineers.com" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "About FrontendEngineers.com – Methodology & Editorial Policy",
    description:
      "Learn who runs FrontendEngineers.com and how we aggregate, filter, deduplicate, and refresh remote frontend developer jobs daily.",
    images: ["/og-image.jpg"],
  },
};

export default function AboutPage() {
  const aboutGraphJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "AboutPage",
        "@id": "https://www.frontendengineers.com/about#webpage",
        url: "https://www.frontendengineers.com/about",
        name: "About FrontendEngineers.com",
        about: { "@id": "https://www.frontendengineers.com/#organization" },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://www.frontendengineers.com" },
          { "@type": "ListItem", position: 2, name: "About", item: "https://www.frontendengineers.com/about" },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutGraphJsonLd) }}
      />
      <div className="min-h-screen bg-white text-gray-700 py-16 px-4">
        <div className="max-w-4xl mx-auto">
          {/* Breadcrumbs */}
          <nav aria-label="Breadcrumb" className="mb-6">
            <ol className="flex items-center gap-1.5 text-sm text-gray-500">
              <li><Link href="/" className="hover:text-[#2563eb] transition-colors">Home</Link></li>
              <li aria-hidden="true" className="text-gray-400">›</li>
              <li className="text-gray-700 font-medium" aria-current="page">About</li>
            </ol>
          </nav>

          <div className="prose prose-base md:prose-lg max-w-none break-words overflow-hidden w-full prose-p:text-gray-700 prose-headings:text-gray-900">
            <h1 className="text-4xl font-bold mb-6">About FrontendEngineers.com</h1>

            <p className="text-gray-700 leading-relaxed mb-4">
              FrontendEngineers.com is a specialized job board focused strictly on remote frontend developer roles—covering React, TypeScript, Next.js, Vue, Angular, and UI engineering positions.
            </p>
            <p className="mb-6 text-gray-600 leading-relaxed">
              Generic job boards mix backend, DevOps, fullstack, and hybrid listings together. Our automated aggregation and filtering pipeline narrows listings down to remote frontend roles so engineers spend less time sifting through mismatched openings.
            </p>

            {/* Who Runs It */}
            <h2 className="text-2xl font-semibold mt-10 mb-4 text-gray-900">Who Runs FrontendEngineers.com</h2>
            <p className="mb-6 text-gray-600 leading-relaxed">
              FrontendEngineers.com is built and operated by the <strong>FrontendEngineers.com Engineering &amp; Research</strong> team. We maintain the daily aggregation pipeline, publish transparent monthly hiring reports derived from our job database, and respond directly to support and listing reports via{" "}
              <a href="mailto:frontendengineersupport@gmail.com" className="text-[#2563eb] hover:underline">
                frontendengineersupport@gmail.com
              </a>.
            </p>

            {/* How Jobs Are Sourced and Checked */}
            <h2 className="text-2xl font-semibold mt-10 mb-4 text-gray-900">How Jobs Are Sourced &amp; Checked</h2>
            <div className="space-y-4 mb-8 not-prose">
              <div className="p-5 rounded-xl border border-[#e2e2e6] bg-[#f9fafb]">
                <h3 className="font-semibold text-gray-900 mb-1">1. Multi-Source Aggregation</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  Our daily pipeline collects remote listings from public remote job APIs and RSS feeds (such as Remote OK, Himalayas, Jobicy, Remotive, We Work Remotely, Arbeitnow, Working Nomads, and 4DayWeek), direct employer ATS boards (Greenhouse, Ashby, and Lever), LinkedIn&apos;s public guest API, and direct employer submissions.
                </p>
              </div>
              <div className="p-5 rounded-xl border border-[#e2e2e6] bg-[#f9fafb]">
                <h3 className="font-semibold text-gray-900 mb-1">2. Role &amp; Remote-First Filtering</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  Listings are screened automatically to keep frontend and UI roles while excluding backend-only, fullstack, DevOps, QA, and data roles. We also scan titles, locations, and descriptions to reject hybrid, on-site, and mandatory in-office work arrangements, as well as missing-company or invalid records.
                </p>
              </div>
              <div className="p-5 rounded-xl border border-[#e2e2e6] bg-[#f9fafb]">
                <h3 className="font-semibold text-gray-900 mb-1">3. Deduplication &amp; 30-Day Freshness Pruning</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  Records are deduplicated by canonical application URL (with tracking parameters stripped) and normalized <code>company + title</code> so multi-city duplicates collapse into one listing. Scraped jobs older than 30 days are automatically pruned during daily updates, and users can flag broken or non-remote roles on any job page.
                </p>
              </div>
            </div>

            {/* Who we serve */}
            <h2 className="text-2xl font-semibold mt-10 mb-4 text-gray-900">Who We Serve</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div className="p-6 rounded-xl border border-[#e2e2e6] bg-[#f9fafb]">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">For Frontend Developers</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  Browse job titles, companies, tech stacks, and category reports for free. Pro members ($9/mo<LocalPriceInline suffix="/mo" />) unlock full job descriptions, 1-click apply links, advanced AI filters, community referrals, saved jobs, and daily alerts.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-[#e2e2e6] bg-[#f9fafb]">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">For Employers &amp; Hiring Managers</h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  Connect directly with frontend engineers specializing in React, TypeScript, Next.js, Vue, and Angular. Post unlimited remote frontend roles for $99/mo with direct ATS links.
                </p>
              </div>
            </div>

            {/* Market Research */}
            <h2 className="text-2xl font-semibold mt-10 mb-4 text-gray-900">Monthly Market Reports</h2>
            <p className="mb-8 text-gray-600 leading-relaxed">
              Every month we publish our{" "}
              <Link href="/reports/remote-frontend-hiring-december-2026" className="text-[#2563eb] hover:underline font-medium">
                Remote Frontend Hiring Report
              </Link>{" "}
              using exact counts from our active deduplicated job database—covering framework demand, regional restrictions, seniority mix, and employer-disclosed compensation where provided.
            </p>

            {/* Contact */}
            <h2 className="text-2xl font-semibold mt-10 mb-4 text-gray-900">Contact Us</h2>
            <p className="mb-4 text-gray-600 leading-relaxed">
              Have questions, data feedback, or partnership inquiries? Reach out directly:
            </p>
            <ul className="space-y-2 text-gray-600 mb-8 list-none pl-0">
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                <a href="mailto:frontendengineersupport@gmail.com" className="text-[#2563eb] hover:underline">frontendengineersupport@gmail.com</a>
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-gray-500" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
                <a href="https://www.linkedin.com/company/frontend-engineers-fe/" target="_blank" rel="noopener noreferrer" className="text-[#2563eb] hover:underline">Follow us on LinkedIn</a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
