import { MetadataRoute } from "next";
import { getRawFileJobs, filterActiveJobs, deduplicateJobs } from "@/lib/jobs.server";
import { ALL_LANDING_PAGES } from "@/lib/landing-pages";

export const revalidate = false; // Pure SSG (generated statically at build time; refreshed on daily deployments)

const STATIC_UPDATED_DATE = new Date("2026-12-28T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://www.frontendengineers.com";

  let activeJobs = [] as ReturnType<typeof deduplicateJobs>;
  let latestJobDate = STATIC_UPDATED_DATE;
  try {
    activeJobs = deduplicateJobs(filterActiveJobs(getRawFileJobs()));
    for (const job of activeJobs) {
      if (job.postedAt) {
        const d = new Date(job.postedAt);
        if (!Number.isNaN(d.getTime()) && d > latestJobDate) {
          latestJobDate = d;
        }
      }
    }
  } catch (error) {
    console.error("Error loading jobs for sitemap:", error);
  }

  // ─── 1. Core Static Pages ─────────────────────────────
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: latestJobDate,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/reports`,
      lastModified: latestJobDate,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/reports/remote-frontend-hiring-december-2026`,
      lastModified: latestJobDate,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: STATIC_UPDATED_DATE,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/employers/pricing`,
      lastModified: STATIC_UPDATED_DATE,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: STATIC_UPDATED_DATE,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: STATIC_UPDATED_DATE,
      changeFrequency: "yearly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: STATIC_UPDATED_DATE,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/blog/how-to-get-remote-frontend-job-2026`,
      lastModified: STATIC_UPDATED_DATE,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/legal/privacy-policy`,
      lastModified: new Date("2026-08-28T00:00:00.000Z"),
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/legal/terms-of-service`,
      lastModified: new Date("2026-10-03T00:00:00.000Z"),
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/legal/refund-policy`,
      lastModified: new Date("2026-08-29T00:00:00.000Z"),
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/legal/disclaimer`,
      lastModified: new Date("2026-10-03T00:00:00.000Z"),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  // ─── 2. Category Landing Pages ────────────────────────
  const landingPages: MetadataRoute.Sitemap = ALL_LANDING_PAGES.map((page) => ({
    url: `${baseUrl}/${page.slug}`,
    lastModified: latestJobDate,
    changeFrequency: "daily",
    priority: 0.9,
  }));

  // ─── 3. Active Deduplicated Job Detail Pages ──────────
  const jobPages: MetadataRoute.Sitemap = activeJobs.map((job) => ({
    url: `${baseUrl}/jobs/${job.slug || job.id}`,
    lastModified: job.postedAt ? new Date(job.postedAt) : latestJobDate,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  return [...staticPages, ...landingPages, ...jobPages];
}
