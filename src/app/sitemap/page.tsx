import Link from "next/link";
import { Metadata } from "next";
import type { Job } from "@/lib/jobs";
import { loadJobsFromFile, filterActiveJobs, deduplicateJobs } from "@/lib/jobs.server";
import {
  TECH_LANDING_PAGES,
  REGION_LANDING_PAGES,
  TECH_REGION_LANDING_PAGES,
} from "@/lib/landing-pages";

export const revalidate = false;

export const metadata: Metadata = {
  title: "Sitemap | FrontendEngineers.com",
  description: "Navigate all job categories, hiring reports, guides, and active remote frontend job listings on FrontendEngineers.com.",
  alternates: {
    canonical: "/sitemap",
  },
};

export default function HTMLSitemapPage() {
  let jobs: Job[] = [];
  try {
    jobs = deduplicateJobs(filterActiveJobs(loadJobsFromFile()));
  } catch (e) {
    console.error("Failed to load jobs for sitemap", e);
  }

  return (
    <div className="min-h-screen bg-white text-gray-700 py-16 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="mb-6">
          <ol className="flex items-center gap-1.5 text-sm text-gray-500">
            <li><Link href="/" className="hover:text-[#2563eb] transition-colors">Home</Link></li>
            <li aria-hidden="true" className="text-gray-400">›</li>
            <li className="text-gray-700 font-medium" aria-current="page">Sitemap</li>
          </ol>
        </nav>

        <h1 className="text-4xl font-bold text-gray-900 mb-8">HTML Sitemap</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          {/* Main Pages */}
          <div>
            <h2 className="text-2xl font-semibold text-gray-900 mb-4 border-b border-[#e2e2e6] pb-2">Main Pages</h2>
            <ul className="space-y-2.5 text-sm">
              <li><Link href="/" prefetch={false} className="hover:text-[#2563eb]">Home – Browse Remote Frontend Jobs</Link></li>
              <li><Link href="/reports/remote-frontend-hiring-december-2026" prefetch={false} className="hover:text-[#2563eb]">Monthly Remote Frontend Hiring Report (Dec 2026)</Link></li>
              <li><Link href="/reports" prefetch={false} className="hover:text-[#2563eb]">Hiring Reports Archive</Link></li>
              <li><Link href="/blog" prefetch={false} className="hover:text-[#2563eb]">Frontend Engineering Blog</Link></li>
              <li><Link href="/blog/how-to-get-remote-frontend-job-2026" prefetch={false} className="hover:text-[#2563eb]">How to Get a Remote Frontend Job in 2026</Link></li>
              <li><Link href="/about" prefetch={false} className="hover:text-[#2563eb]">About FrontendEngineers.com</Link></li>
              <li><Link href="/pricing" prefetch={false} className="hover:text-[#2563eb]">Pricing / Pro Membership</Link></li>
              <li><Link href="/employers/pricing" prefetch={false} className="hover:text-[#2563eb]">For Employers</Link></li>
              <li><Link href="/contact" prefetch={false} className="hover:text-[#2563eb]">Contact Support</Link></li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h2 className="text-2xl font-semibold text-gray-900 mb-4 border-b border-[#e2e2e6] pb-2">Legal</h2>
            <ul className="space-y-2.5 text-sm">
              <li><Link href="/legal/terms-of-service" prefetch={false} className="hover:text-[#2563eb]">Terms of Service</Link></li>
              <li><Link href="/legal/privacy-policy" prefetch={false} className="hover:text-[#2563eb]">Privacy Policy</Link></li>
              <li><Link href="/legal/refund-policy" prefetch={false} className="hover:text-[#2563eb]">Cancellation and Refund Policy</Link></li>
              <li><Link href="/legal/disclaimer" prefetch={false} className="hover:text-[#2563eb]">Job Board Disclaimer</Link></li>
            </ul>
          </div>
        </div>

        {/* Category Pages */}
        <div className="mt-12">
          <h2 className="text-2xl font-semibold text-gray-900 mb-4 border-b border-[#e2e2e6] pb-2">Remote Frontend Job Categories</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">By Technology &amp; Seniority</h3>
              <ul className="space-y-2">
                {TECH_LANDING_PAGES.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/${p.slug}`} prefetch={false} className="hover:text-[#2563eb]">{p.h1}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">By Region</h3>
              <ul className="space-y-2">
                {REGION_LANDING_PAGES.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/${p.slug}`} prefetch={false} className="hover:text-[#2563eb]">{p.h1}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">By Stack &amp; Region</h3>
              <ul className="space-y-2">
                {TECH_REGION_LANDING_PAGES.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/${p.slug}`} prefetch={false} className="hover:text-[#2563eb]">{p.h1}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* All Jobs List */}
        <div className="mt-12">
          <h2 className="text-2xl font-semibold text-gray-900 mb-4 border-b border-[#e2e2e6] pb-2">Recent Remote Jobs</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
            {jobs.slice(0, 100).map((job) => (
              <div key={job.id} className="truncate">
                <Link href={`/jobs/${job.slug || job.id}`} prefetch={false} className="text-sm hover:text-[#2563eb]">
                  {job.title} at {job.company.name}
                </Link>
              </div>
            ))}
          </div>
          {jobs.length > 100 && (
            <p className="mt-4 text-sm text-gray-600 italic">
              Showing the 100 most recent jobs. Browse category pages above or search on the <Link href="/" className="text-[#2563eb] hover:underline">homepage</Link> to see all {jobs.length} active roles.
            </p>
          )}
        </div>

      </div>
    </div>
  );
}
