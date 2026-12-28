"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

const STATS_CACHE_KEY = "fe_stats_job_count_v1";
const STATS_CACHE_TTL_MS = 60 * 60 * 1000;

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const [jobCount, setJobCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadStats() {
      try {
        const cachedRaw = sessionStorage.getItem(STATS_CACHE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw) as { jobCount?: number; ts?: number };
          if (
            typeof parsed.jobCount === "number" &&
            typeof parsed.ts === "number" &&
            Date.now() - parsed.ts < STATS_CACHE_TTL_MS
          ) {
            if (!cancelled) setJobCount(parsed.jobCount);
            return;
          }
        }
      } catch {
        // Ignore sessionStorage errors
      }

      try {
        const res = await fetch("/api/stats");
        if (!res.ok) return;
        const data = (await res.json()) as { jobCount?: number };
        const count = data.jobCount || null;
        if (!cancelled) setJobCount(count);
        if (count) {
          try {
            sessionStorage.setItem(
              STATS_CACHE_KEY,
              JSON.stringify({ jobCount: count, ts: Date.now() })
            );
          } catch {
            // Ignore sessionStorage quota errors
          }
        }
      } catch {
        // Ignore network errors
      }
    }
    loadStats();
    return () => {
      cancelled = true;
    };
  }, []);

  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterStatus, setNewsletterStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [newsletterMsg, setNewsletterMsg] = useState("");

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail || !newsletterEmail.includes("@")) return;

    setNewsletterStatus("loading");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: newsletterEmail, source: "footer" }),
      });
      const data = await res.json();
      if (res.ok) {
        setNewsletterStatus("success");
        setNewsletterMsg(data.message || "Subscribed! Check your inbox.");
        setNewsletterEmail("");
      } else {
        setNewsletterStatus("error");
        setNewsletterMsg(data.error || "Subscription failed.");
      }
    } catch {
      setNewsletterStatus("error");
      setNewsletterMsg("Network error. Please try again.");
    }
  };

  const shareCountText = jobCount ? `${jobCount}+` : "hundreds of";
  const shareText = encodeURIComponent(
    `I found ${shareCountText} remote frontend jobs in one place. No LinkedIn noise. No irrelevant listings. Just React, Vue, Angular & TypeScript roles → frontendengineers.com`
  );
  const shareUrl = encodeURIComponent("https://www.frontendengineers.com");

  return (
    <footer className="relative z-10 bg-[#0f172a] pt-16 pb-8 text-sm mt-20">
      <div className="max-w-6xl mx-auto px-4">
        {/* Newsletter Signup & Bold closing statement */}
        <div className="text-center mb-12 pb-12 border-b border-white/10">
          <p className="text-3xl sm:text-4xl font-extrabold text-white mb-4 leading-tight">
            {jobCount ? `${jobCount}+` : 'Hundreds of'} remote frontend jobs.<br />
            <span className="text-[#60a5fa]">Zero noise.</span>
          </p>
          <p className="text-gray-400 text-base max-w-lg mx-auto mb-6">
            Exclusive remote React, Vue, Angular &amp; TypeScript roles with less competition. Updated every 24 hours.
          </p>

          {/* Email Capture Form */}
          <div className="max-w-md mx-auto mb-8">
            {newsletterStatus === "success" ? (
              <div className="bg-[#1e293b] border border-green-500/30 text-green-400 rounded-xl px-4 py-3 text-sm flex items-center justify-center gap-2">
                <svg className="w-5 h-5 text-green-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                </svg>
                <span>{newsletterMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email for free job alerts..."
                  aria-label="Email address for job alerts"
                  required
                  className="flex-1 bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-white placeholder-gray-400 text-sm focus:outline-none focus:border-[#60a5fa] transition-colors"
                />
                <button
                  type="submit"
                  disabled={newsletterStatus === "loading"}
                  className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors shrink-0 disabled:opacity-50"
                >
                  {newsletterStatus === "loading" ? "Subscribing..." : "Subscribe Free"}
                </button>
              </form>
            )}
            {newsletterStatus === "error" && (
              <p className="text-red-400 text-xs mt-2">{newsletterMsg}</p>
            )}
            <p className="text-xs text-gray-500 mt-2">No spam. Remote frontend developer roles, filtered daily.</p>
          </div>

          {/* Share buttons */}
          <div className="flex items-center justify-center gap-3">
            <span className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Share this</span>
            <a
              href={`https://twitter.com/intent/tweet?text=${shareText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center transition-colors"
              aria-label="Share on X"
            >
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center transition-colors"
              aria-label="Share on LinkedIn"
            >
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-8 mb-8">
          {/* Brand */}
          <div className="col-span-2 sm:col-span-3 md:col-span-1">
            <Link href="/" prefetch={false} className="text-lg font-bold text-white mb-3 block">
              Frontend<span className="text-[#60a5fa]">Engineers</span>
            </Link>
            <p className="text-gray-500 text-xs leading-relaxed">
              A specialized job portal built for frontend developers. Remote React, TypeScript, Vue, Angular &amp; Next.js roles aggregated and filtered daily.
            </p>
          </div>

          {/* Remote by Tech */}
          <div>
            <h3 className="text-white font-semibold mb-3 uppercase tracking-wider text-xs">Remote by Tech</h3>
            <ul className="space-y-2 text-xs">
              <li><Link href="/remote-react-jobs" prefetch={false} className="text-gray-400 hover:text-white transition-colors">React Jobs</Link></li>
              <li><Link href="/remote-nextjs-jobs" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Next.js Jobs</Link></li>
              <li><Link href="/remote-vue-jobs" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Vue.js Jobs</Link></li>
              <li><Link href="/remote-angular-jobs" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Angular Jobs</Link></li>
              <li><Link href="/remote-typescript-jobs" prefetch={false} className="text-gray-400 hover:text-white transition-colors">TypeScript Jobs</Link></li>
              <li><Link href="/remote-senior-frontend-jobs" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Senior Frontend</Link></li>
            </ul>
          </div>

          {/* Remote by Region */}
          <div>
            <h3 className="text-white font-semibold mb-3 uppercase tracking-wider text-xs">Remote by Region</h3>
            <ul className="space-y-2 text-xs">
              <li><Link href="/remote-frontend-jobs-europe" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Europe</Link></li>
              <li><Link href="/remote-frontend-jobs-usa" prefetch={false} className="text-gray-400 hover:text-white transition-colors">USA</Link></li>
              <li><Link href="/remote-frontend-jobs-india" prefetch={false} className="text-gray-400 hover:text-white transition-colors">India</Link></li>
              <li><Link href="/remote-frontend-jobs-latam" prefetch={false} className="text-gray-400 hover:text-white transition-colors">LATAM</Link></li>
              <li><Link href="/remote-frontend-jobs-worldwide" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Worldwide</Link></li>
            </ul>
          </div>

          {/* Platform */}
          <div>
            <h3 className="text-white font-semibold mb-3 uppercase tracking-wider text-xs">Platform</h3>
            <ul className="space-y-2 text-xs">
              <li><Link href="/" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Browse {jobCount ? `${jobCount}+` : ''} Jobs</Link></li>
              <li><Link href="/pricing" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Pricing</Link></li>
              <li><Link href="/employers/pricing" prefetch={false} className="text-gray-400 hover:text-white transition-colors font-medium">For Employers</Link></li>
              <li><Link href="/reports/remote-frontend-hiring-december-2026" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Hiring Report</Link></li>
              <li><Link href="/blog" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Blog</Link></li>
              <li><Link href="/contact" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Contact</Link></li>
              <li><Link href="/about" prefetch={false} className="text-gray-400 hover:text-white transition-colors">About</Link></li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h3 className="text-white font-semibold mb-3 uppercase tracking-wider text-xs">Legal</h3>
            <ul className="space-y-2 text-xs">
              <li><Link href="/legal/terms-of-service" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Terms of Service</Link></li>
              <li><Link href="/legal/privacy-policy" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/legal/refund-policy" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Refund Policy</Link></li>
              <li><Link href="/legal/disclaimer" prefetch={false} className="text-gray-400 hover:text-white transition-colors">Disclaimer</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-gray-500">
          <p>&copy; {currentYear} FrontendEngineers.com</p>
          <div className="flex items-center gap-4">
            <Link href="/contact" prefetch={false} className="hover:text-white transition-colors">Contact Support</Link>
            <a href="https://www.linkedin.com/company/frontend-engineers-fe/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">LinkedIn</a>
            <span className="text-gray-600">Secure payments by Dodo Payments &amp; PayPal</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
