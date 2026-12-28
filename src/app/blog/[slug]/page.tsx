import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  formatDisplayDate,
  getMonthlyHiringReportStats,
} from "@/lib/job-insights.server";

export const revalidate = false;
export const dynamicParams = false;

const PUBLISHED_BLOG_SLUGS = ["how-to-get-remote-frontend-job-2026"];

export function generateStaticParams() {
  return PUBLISHED_BLOG_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!PUBLISHED_BLOG_SLUGS.includes(slug)) {
    return { title: "Post Not Found" };
  }

  const title = "How to Get a Remote Frontend Job in 2026 | FrontendEngineers";
  const description =
    "A data-backed guide to landing a remote frontend developer role in 2026—covering stack demand, country restrictions, and ATS applications.";

  return {
    title,
    description,
    alternates: {
      canonical: `/blog/${slug}`,
    },
    openGraph: {
      title,
      description,
      type: "article",
      url: `https://www.frontendengineers.com/blog/${slug}`,
      siteName: "FrontendEngineers.com",
      images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og-image.jpg"],
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!PUBLISHED_BLOG_SLUGS.includes(slug)) {
    notFound();
  }

  const stats = getMonthlyHiringReportStats();
  const reactRow = stats.frameworkDemand.find((f) => f.key === "react");
  const tsRow = stats.frameworkDemand.find((f) => f.key === "typescript");
  const a11yRow = stats.frameworkDemand.find((f) => f.key === "accessibility");
  const jestRow = stats.frameworkDemand.find((f) => f.key === "jest");
  const globalRow = stats.remoteScopeBreakdown.find((r) =>
    r.label.toLowerCase().includes("worldwide")
  );
  const juniorRow = stats.seniorityBreakdown.find((s) =>
    s.label.toLowerCase().includes("junior")
  );

  const title = "How to Get a Remote Frontend Job in 2026";
  const url = `https://www.frontendengineers.com/blog/${slug}`;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    datePublished: "2026-08-30T00:00:00.000Z",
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
    url,
    mainEntityOfPage: url,
    description:
      "Data-backed strategies for landing a remote frontend engineering role based on active hiring data.",
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.frontendengineers.com" },
      { "@type": "ListItem", position: 2, name: "Blog", item: "https://www.frontendengineers.com/blog" },
      { "@type": "ListItem", position: 3, name: title, item: url },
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
      <div className="min-h-screen bg-white text-gray-700 py-16 px-4">
        <div className="max-w-3xl mx-auto">
          <nav aria-label="Breadcrumb" className="mb-6">
            <ol className="flex items-center gap-1.5 text-sm text-gray-500">
              <li><Link href="/" className="hover:text-[#2563eb] transition-colors">Home</Link></li>
              <li aria-hidden="true" className="text-gray-400">›</li>
              <li><Link href="/blog" className="hover:text-[#2563eb] transition-colors">Blog</Link></li>
              <li aria-hidden="true" className="text-gray-400">›</li>
              <li className="text-gray-700 font-medium truncate max-w-[250px]" aria-current="page">{title}</li>
            </ol>
          </nav>

          <article className="prose prose-lg max-w-none prose-p:text-gray-700 prose-headings:text-gray-900">
            <h1 className="text-4xl font-bold mb-4">{title}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-8 text-sm text-gray-600 not-prose">
              <span>By <strong>FrontendEngineers.com Engineering &amp; Research</strong></span>
              <span>•</span>
              <time dateTime="2026-08-30">Published Aug 30, 2026</time>
              <span>•</span>
              <time dateTime={stats.generatedIso}>Updated {formatDisplayDate(stats.generatedIso)}</time>
            </div>

            <p>
              Landing a remote frontend role starts with matching how remote employers actually hire rather than treating every &ldquo;remote&rdquo; badge as work-from-anywhere. Across{" "}
              <strong>{stats.totalActiveJobs}</strong> active remote frontend listings currently tracked on FrontendEngineers.com, only{" "}
              <strong>{globalRow ? `${globalRow.pct}% (${globalRow.count} roles)` : "a small share"}</strong> have zero country restrictions—most roles require legal work eligibility or timezone overlap inside a specific country or region.
            </p>

            <h2>1. Align Your Core Stack With Real Employer Demand</h2>
            <p>
              In our current active dataset,{" "}
              <strong>React</strong> appears in {reactRow ? `${reactRow.pct}% (${reactRow.count})` : "most"} listings and{" "}
              <strong>TypeScript</strong> appears in {tsRow ? `${tsRow.pct}% (${tsRow.count})` : "over half"} of openings. Beyond core UI frameworks, employers increasingly screen for production engineering skills:
            </p>
            <ul>
              <li>
                <strong>Accessibility (WCAG / ARIA):</strong> Mentioned in {a11yRow ? `${a11yRow.pct}% (${a11yRow.count})` : "a large share"} of listings—know keyboard navigation, semantic landmarks, and focus management.
              </li>
              <li>
                <strong>Automated Testing:</strong> Tools like Jest ({jestRow ? `${jestRow.count} roles` : "widely listed"}) and Playwright/Cypress show you can ship safely without synchronous hand-holding.
              </li>
              <li>
                <strong>SSR &amp; Performance:</strong> Next.js, Core Web Vitals, bundle optimization, and caching patterns differentiate senior candidates from tutorial-level portfolios.
              </li>
            </ul>

            <h2>2. Filter for Eligible Regions Before Applying</h2>
            <p>
              Applying blindly to US-only or EU-only postings wastes hours. Start from a region-filtered view—such as{" "}
              <Link href="/remote-frontend-jobs-usa">USA</Link>,{" "}
              <Link href="/remote-frontend-jobs-europe">Europe</Link>,{" "}
              <Link href="/remote-frontend-jobs-latam">LATAM</Link>,{" "}
              <Link href="/remote-frontend-jobs-india">India</Link>, or{" "}
              <Link href="/remote-frontend-jobs-worldwide">Worldwide</Link>—and check whether international roles hire via EOR or B2B contracts.
            </p>

            <h2>3. Calibrate for Seniority Supply</h2>
            <p>
              Entry-level remote roles remain scarce: junior positions represent{" "}
              <strong>{juniorRow ? `${juniorRow.pct}% (${juniorRow.count})` : "under 10%"}</strong> of active listings, while senior roles dominate. If you are early in your career, look at contract/internship roles, target less-crowded stacks like Vue or Angular where per-listing competition is lower, and ship one complete, accessible TypeScript project with tests you can walk through in detail.
            </p>

            <h2>4. Watch Monthly Hiring Shifts</h2>
            <p>
              We publish live market breakdowns directly from our aggregated job data in the{" "}
              <Link href="/reports/remote-frontend-hiring-december-2026">
                Remote Frontend Hiring Report (December 2026)
              </Link>
              , covering stack demand, regional restrictions, and disclosed USD compensation.
            </p>
          </article>
        </div>
      </div>
    </>
  );
}
