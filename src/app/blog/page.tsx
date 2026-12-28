import Link from "next/link";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Frontend Engineering Blog – Remote Job Data & Guides",
  description:
    "Data-backed guides and monthly hiring reports for remote frontend developers working with React, TypeScript, Next.js, Vue, and Angular.",
  alternates: {
    canonical: "/blog",
  },
  openGraph: {
    title: "Frontend Engineering Blog – Remote Job Data & Guides",
    description:
      "Data-backed guides and monthly hiring reports for remote frontend developers working with React, TypeScript, Next.js, Vue, and Angular.",
    url: "https://www.frontendengineers.com/blog",
    siteName: "FrontendEngineers.com",
    type: "website",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "Frontend Engineering Blog" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Frontend Engineering Blog – Remote Job Data & Guides",
    description:
      "Data-backed guides and monthly hiring reports for remote frontend developers working with React, TypeScript, Next.js, Vue, and Angular.",
    images: ["/og-image.jpg"],
  },
};

export default function BlogIndex() {
  const posts = [
    {
      href: "/reports/remote-frontend-hiring-december-2026",
      badge: "Hiring Report",
      title: "Remote Frontend Hiring Report — December 2026",
      excerpt:
        "Monthly data snapshot of active remote frontend listings: framework demand, country vs. worldwide restrictions, seniority mix, and employer-disclosed USD salaries.",
      date: "2026-12-28",
    },
    {
      href: "/blog/how-to-get-remote-frontend-job-2026",
      badge: "Career Guide",
      title: "How to Get a Remote Frontend Job in 2026",
      excerpt:
        "A data-backed guide to aligning with employer stack demand, navigating regional hiring rules, and focusing on remote-first teams.",
      date: "2026-12-28",
    },
  ];

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.frontendengineers.com" },
      { "@type": "ListItem", position: 2, name: "Blog", item: "https://www.frontendengineers.com/blog" },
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
              <li className="text-gray-700 font-medium" aria-current="page">Blog</li>
            </ol>
          </nav>

          <h1 className="text-4xl font-bold mb-4 text-gray-900">Frontend Engineering Blog</h1>
          <p className="mb-12 text-gray-600">
            Market reports and practical career guides written by FrontendEngineers.com Engineering &amp; Research.
          </p>

          <div className="space-y-8">
            {posts.map((post) => (
              <article key={post.href} className="border-b border-[#e2e2e6] pb-8">
                <Link href={post.href} className="block group">
                  <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#2563eb] mb-2">
                    {post.badge}
                  </span>
                  <h2 className="text-2xl font-bold text-gray-900 group-hover:text-[#2563eb] transition-colors mb-2">
                    {post.title}
                  </h2>
                  <time className="text-sm text-gray-500 mb-3 block" dateTime={post.date}>
                    Updated {post.date}
                  </time>
                  <p className="text-gray-600 leading-relaxed">{post.excerpt}</p>
                </Link>
              </article>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
