"use client";

import { useAuth } from "@/context/AuthContext";
import { useLocalPrice } from "@/context/CurrencyContext";
import { useRouter } from "next/navigation";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import JobCard from "@/components/JobCard";
import type { Job } from "@/lib/jobs";
import { trackEvent } from "@/lib/analytics";
import JobAlertForm from "@/components/JobAlertForm";
import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";

interface UserPreferences {
  saved_jobs?: string[];
  job_alerts?: {
    query?: string;
    location?: string;
    frequency?: string;
  };
  filter_presets?: Array<{
    id: string;
    name: string;
    filters: Record<string, unknown>;
  }>;
}

export default function DashboardPage() {
  const { user, loading, isSubscribed, cancelAtPeriodEnd, subscriptionExpiresAt } = useAuth();
  const localPrice = useLocalPrice();
  const router = useRouter();
  
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [allJobs, setAllJobs] = useState<Job[]>([]);
  const [newTodayCount, setNewTodayCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [showJobAlertForm, setShowJobAlertForm] = useState(false);
  const [mountTime] = useState(() => Date.now());

  // Calculate new jobs posted in the last 24 hours
  const newJobsCount = useMemo(() => {
    if (!isSubscribed) return newTodayCount;
    const twentyFourHoursAgo = new Date(mountTime - 24 * 60 * 60 * 1000);
    return allJobs.filter(j => j.postedAt && new Date(j.postedAt) > twentyFourHoursAgo).length;
  }, [allJobs, mountTime, isSubscribed, newTodayCount]);

  // Guest users are now allowed to view the dashboard

  useEffect(() => {
    async function loadData() {
      if (loading) return;
      trackEvent("dashboard_viewed");
      try {
        let prefsRes, jobsRes, statsRes;
        if (user) {
          const token = await user.getIdToken();
          const headers = { Authorization: `Bearer ${token}` };

          if (isSubscribed) {
            [prefsRes, jobsRes] = await Promise.all([
              fetch("/api/user/preferences", { headers }),
              fetch("/api/jobs", { headers })
            ]);
          } else {
            [prefsRes, statsRes] = await Promise.all([
              fetch("/api/user/preferences", { headers }),
              fetch("/api/stats")
            ]);
          }
        } else {
          statsRes = await fetch("/api/stats");
        }

        if (prefsRes?.ok) {
          const p = await prefsRes.json();
          setPrefs(p);
        }

        if (jobsRes?.ok) {
          setAllJobs(await jobsRes.json());
        }

        if (statsRes?.ok) {
          const statsData = await statsRes.json();
          setNewTodayCount(statsData.newTodayCount || 0);
        }
      } catch (e) {
        console.error("Dashboard error:", e);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [user, loading, isSubscribed]);

  const handleSaveJob = async (jobId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      router.push("/auth/login?redirect=/dashboard");
      return;
    }
    const savedJobIds = prefs?.saved_jobs || [];
    const newSavedJobIds = savedJobIds.includes(jobId)
      ? savedJobIds.filter((id: string) => id !== jobId)
      : [...savedJobIds, jobId];
    
    setPrefs({ ...prefs, saved_jobs: newSavedJobIds });
    
    try {
      const token = await user?.getIdToken();
      await fetch("/api/user/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ saved_jobs: newSavedJobIds })
      });
    } catch (err) {
      console.error(err);
      setPrefs({ ...prefs, saved_jobs: savedJobIds }); // revert
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.push("/");
    } catch (error) {
      console.error("Error signing out", error);
    }
  };

  if (loading || isLoading) {
    return <div className="min-h-screen bg-gray-50 p-8 text-center text-gray-500">Loading your dashboard...</div>;
  }

  const savedJobIds = prefs?.saved_jobs || [];
  const savedJobs = allJobs.filter(j => savedJobIds.includes(j.id));
  
  const alert = prefs?.job_alerts;

  return (
    <div className="min-h-screen bg-[#f8fafc]">
      <header className="border-b border-[#e2e2e6] bg-white sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
          <Link href="/" className="font-bold text-gray-900 text-base sm:text-lg hover:text-[#2563eb] shrink-0">
            ← <span className="hidden sm:inline">Back to Jobs</span><span className="sm:hidden">Back</span>
          </Link>
          <div className="flex items-center gap-3 overflow-hidden">
            <span className="text-sm font-medium text-gray-600 truncate max-w-[120px] sm:max-w-[200px]">{user?.email || "Guest"}</span>
            {user ? (
              <button onClick={handleLogout} className="text-sm font-bold text-red-500 hover:underline shrink-0 bg-red-50 px-3 py-1.5 rounded-md">Sign Out</button>
            ) : (
              <Link href="/auth/login?redirect=/dashboard" className="text-sm font-bold text-[#2563eb] hover:underline shrink-0 bg-blue-50 px-3 py-1.5 rounded-md">Sign In</Link>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-3xl font-extrabold text-gray-900 mb-8">Your Job Search Dashboard</h1>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          
          {/* Pro Status */}
          <div className="glass-card p-6 bg-white rounded-2xl border border-[#e2e2e6] shadow-sm flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <svg className="w-5 h-5 text-[#2563eb]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
                Account Status
              </h2>
              {isSubscribed ? (
                <div
                  className={`px-4 py-3 rounded-xl border ${
                    cancelAtPeriodEnd
                      ? "bg-gray-50 text-gray-800 border-gray-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="font-bold">⭐ Pro Member</p>
                    {cancelAtPeriodEnd && (
                      <span className="text-[11px] font-semibold bg-gray-200 text-gray-700 px-2 py-0.5 rounded-full">
                        Cancelled
                      </span>
                    )}
                  </div>
                  {cancelAtPeriodEnd ? (
                    <p className="text-sm text-gray-600">
                      Your subscription will not renew. Pro access remains active
                      {subscriptionExpiresAt && !Number.isNaN(new Date(subscriptionExpiresAt).getTime())
                        ? ` until ${new Date(subscriptionExpiresAt).toLocaleDateString("en-US", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}.`
                        : " until the end of your billing cycle."}
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-amber-600 mb-2">
                        Full access to all jobs &amp; community referrals.
                      </p>
                      <Link
                        href="/legal/refund-policy"
                        className="text-xs text-amber-700 hover:underline font-medium"
                      >
                        Manage subscription
                      </Link>
                    </>
                  )}
                </div>
              ) : (
                <div className="bg-gray-50 text-gray-700 px-4 py-3 rounded-xl border border-gray-200">
                  <p className="font-bold mb-1">Free Plan</p>
                  <p className="text-sm text-gray-600 mb-3">Unlock jobs & community employee referrals.</p>
                  <Link href="/pricing" className="block text-center w-full bg-[#d97706] hover:bg-[#b45309] text-white px-4 py-2 rounded-lg font-bold transition-colors text-sm">
                    Upgrade - $9/mo{localPrice ? ` (~${localPrice.formatted})` : ""}
                  </Link>
                  {localPrice && (
                    <p className="text-[11px] text-gray-500 text-center mt-1.5">
                      Approx. {localPrice.formatted}/mo ({localPrice.currency} est.)
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Job Alerts */}
          <div className="glass-card p-6 bg-white rounded-2xl border border-[#e2e2e6] shadow-sm relative overflow-hidden flex flex-col justify-between">
            {!isSubscribed && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-[2px] z-10 flex flex-col items-center justify-center p-4 text-center">
                <p className="font-bold text-gray-900 mb-1">⭐ Pro Feature</p>
                <p className="text-xs text-gray-600 mb-3">Upgrade to unlock daily job alerts</p>
                <Link href="/pricing" className="bg-[#d97706] hover:bg-[#b45309] text-white text-xs px-4 py-1.5 rounded-full font-bold shadow-md transition-colors">Get Pro</Link>
              </div>
            )}
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path></svg>
                Daily Job Alerts
              </h2>
              {alert ? (
                <div className="text-sm text-gray-700">
                  <p className="mb-2">We send daily alerts matching:</p>
                  <div className="bg-gray-100 px-3 py-2 rounded-md font-mono text-xs mb-3">
                    {alert.query || "Frontend"} • {alert.location || "Any Remote"}
                  </div>
                  <button onClick={() => setShowJobAlertForm(true)} className="text-[#2563eb] hover:underline font-medium text-xs">Edit settings</button>
                </div>
              ) : (
                <div className="text-sm text-gray-600">
                  <p className="mb-3 text-xs">Get matching jobs delivered straight to your inbox daily.</p>
                  <button onClick={() => setShowJobAlertForm(true)} className="w-full border border-[#2563eb] text-[#2563eb] px-3 py-1.5 rounded-lg font-bold hover:bg-blue-50 transition-colors text-xs">
                    Create Job Alert
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Community Referrals */}
          <div className="glass-card p-6 bg-white rounded-2xl border border-[#e2e2e6] shadow-sm flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
                <span className="text-lg">🤝</span>
                Referrals
              </h2>
              <p className="text-xs text-gray-600 mb-3 leading-relaxed">
                {isSubscribed
                  ? "Browse verified internal employee referral links from developers at top tech companies."
                  : "Post referrals for free to help engineers, or upgrade to Pro to unlock all direct referral links."}
              </p>
            </div>
            <Link
              href="/referrals"
              className="block text-center w-full bg-[#2563eb] hover:bg-[#1d4ed8] text-white px-3 py-2 rounded-lg font-bold text-xs transition-colors"
            >
              {isSubscribed ? "Browse Referrals →" : "View & Post Referrals →"}
            </Link>
          </div>

          {/* New Since Last Visit */}
          <div className="glass-card p-6 bg-white rounded-2xl border border-[#e2e2e6] shadow-sm flex flex-col justify-center text-center">
             <div className="text-4xl font-black text-gray-900 mb-1">{newJobsCount}</div>
             <p className="text-sm text-gray-500 font-medium uppercase tracking-wider">New Frontend Jobs</p>
             <p className="text-xs text-gray-400 mt-1">In the last 24 hours</p>
             <Link href="/?sort=recent" prefetch={false} className="mt-4 text-[#2563eb] font-bold text-sm hover:underline">View new jobs →</Link>
          </div>

        </div>

        {/* Saved Jobs */}
        <h2 className="text-2xl font-extrabold text-gray-900 mb-6 border-b border-gray-200 pb-2">Your Saved Jobs</h2>
        
        {!isSubscribed ? (
          <div className="text-center py-12 px-6 bg-gradient-to-b from-amber-50/50 to-white rounded-2xl border border-amber-200 shadow-sm relative overflow-hidden flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-2xl mb-4">
              ⭐
            </div>
            <h3 className="font-extrabold text-gray-900 mb-2 text-xl">Save & Track Your Target Roles</h3>
            <p className="text-sm text-gray-600 mb-6 max-w-md mx-auto leading-relaxed">
              Organize your job search. Pro members can bookmark remote positions, track application statuses, and never lose track of high-match companies.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-gray-600 mb-6">
              <span className="flex items-center gap-1.5"><span className="text-green-500 font-bold">✓</span> Bookmark unlimited listings</span>
              <span className="flex items-center gap-1.5"><span className="text-green-500 font-bold">✓</span> Sync across desktop & mobile</span>
              <span className="flex items-center gap-1.5"><span className="text-green-500 font-bold">✓</span> 1-Click apply directly to ATS</span>
            </div>
            <Link href="/pricing" className="bg-[#d97706] hover:bg-[#b45309] text-white px-8 py-3 rounded-full font-bold shadow-lg shadow-orange-500/20 transition-all text-sm">
              Unlock Saved Jobs - $9/month{localPrice ? ` (~${localPrice.formatted})` : ""}
            </Link>
            {localPrice && (
              <p className="text-xs text-gray-500 mt-2">
                Approx. {localPrice.formatted}/mo estimated in {localPrice.currency}
              </p>
            )}
          </div>
        ) : savedJobs.length === 0 ? (
          <div className="text-center py-12 px-4 bg-white rounded-2xl border border-dashed border-gray-300">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-[#2563eb] flex items-center justify-center mx-auto mb-3">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"></path></svg>
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">No saved jobs yet</h3>
            <p className="text-gray-500 text-sm mb-6 max-w-sm mx-auto">Click the bookmark icon on any job card to save listings you want to apply for later.</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link href="/" className="bg-[#2563eb] text-white px-5 py-2 rounded-xl font-bold text-sm hover:bg-blue-700 transition-colors">
                Browse All Jobs
              </Link>
              <Link href="/?q=React" className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-4 py-2 rounded-xl font-medium text-sm transition-colors">
                React Jobs
              </Link>
              <Link href="/?q=TypeScript" className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-4 py-2 rounded-xl font-medium text-sm transition-colors">
                TypeScript Jobs
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedJobs.map(job => (
              <JobCard key={job.id} job={job} onSave={(e) => handleSaveJob(job.id, e)} isSaved={true} />
            ))}
          </div>
        )}
      </main>

      {showJobAlertForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => {
          setShowJobAlertForm(false);
          // Refresh preferences to show new alert immediately when modal closes
          user?.getIdToken().then(t => fetch("/api/user/preferences", { headers: { Authorization: `Bearer ${t}` } }))
            .then(r => r.json())
            .then(p => setPrefs(p))
            .catch(console.error);
        }}>
          <div onClick={e => e.stopPropagation()} className="w-full max-w-xl">
            <JobAlertForm onSuccess={() => {
              setShowJobAlertForm(false);
              // Refresh preferences
              user?.getIdToken().then(t => fetch("/api/user/preferences", { headers: { Authorization: `Bearer ${t}` } }))
                .then(r => r.json())
                .then(p => setPrefs(p))
                .catch(console.error);
            }} />
          </div>
        </div>
      )}
    </div>
  );
}
