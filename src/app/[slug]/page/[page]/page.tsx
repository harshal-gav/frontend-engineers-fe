import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { ALL_LANDING_PAGES, getLandingPageConfig } from "@/lib/landing-pages";
import { loadJobsFromFile, filterActiveJobs, deduplicateJobs } from "@/lib/jobs.server";
import CategoryLandingView, { CATEGORY_PAGE_SIZE } from "@/components/CategoryLandingView";

export const revalidate = false;
export const dynamicParams = false;

export function generateStaticParams() {
  const activeJobs = deduplicateJobs(filterActiveJobs(loadJobsFromFile()));
  const params: Array<{ slug: string; page: string }> = [];

  for (const config of ALL_LANDING_PAGES) {
    const count = activeJobs.filter(config.filterFn).length;
    const totalPages = Math.ceil(count / CATEGORY_PAGE_SIZE);
    for (let p = 2; p <= totalPages; p++) {
      params.push({ slug: config.slug, page: String(p) });
    }
  }

  return params;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; page: string }>;
}): Promise<Metadata> {
  const { slug, page } = await params;
  const config = getLandingPageConfig(slug);
  const pageNum = parseInt(page, 10);

  if (!config || !Number.isFinite(pageNum) || pageNum < 2) {
    return { title: "Not Found" };
  }

  const title = `${config.h1} – Page ${pageNum} | FrontendEngineers`;
  const trimmedTitle = title.length > 60 ? `${config.h1} (Page ${pageNum})` : title;

  return {
    title: trimmedTitle,
    description: `${config.description} Page ${pageNum} of active remote listings.`,
    alternates: {
      canonical: `/${config.slug}/page/${pageNum}`,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function CategoryPaginatedPage({
  params,
}: {
  params: Promise<{ slug: string; page: string }>;
}) {
  const { slug, page } = await params;
  const config = getLandingPageConfig(slug);
  const pageNum = parseInt(page, 10);

  if (!config || !Number.isFinite(pageNum) || pageNum < 1) {
    notFound();
  }

  if (pageNum === 1 || config.slug !== slug) {
    permanentRedirect(pageNum === 1 ? `/${config.slug}` : `/${config.slug}/page/${pageNum}`);
  }

  const activeJobs = deduplicateJobs(filterActiveJobs(loadJobsFromFile()));
  const filteredJobs = activeJobs.filter(config.filterFn);
  const totalPages = Math.ceil(filteredJobs.length / CATEGORY_PAGE_SIZE);

  if (filteredJobs.length === 0 || pageNum > totalPages) {
    notFound();
  }

  return <CategoryLandingView config={config} filteredJobs={filteredJobs} currentPage={pageNum} />;
}
