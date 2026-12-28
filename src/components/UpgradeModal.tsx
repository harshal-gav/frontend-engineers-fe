"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
import { useLocalPrice } from "@/context/CurrencyContext";

export type UpgradeContext = "search" | "filters" | "details" | "apply" | "alerts" | "save" | "referrals";

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  context: UpgradeContext;
}

const emptySubscribe = () => () => {};

export default function UpgradeModal({ isOpen, onClose, context }: UpgradeModalProps) {
  const router = useRouter();
  const localPrice = useLocalPrice();
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      trackEvent("upgrade_modal_opened", { context });
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen, context]);

  if (!isMounted || !isOpen) return null;

  const contentMap: Record<UpgradeContext, { title: string; desc: string }> = {
    search: {
      title: "Unlock advanced search & filters",
      desc: "Find the exact React, Vue, or TypeScript role you want in seconds with advanced filters.",
    },
    filters: {
      title: "Filter by stack, seniority & remote scope",
      desc: "Stop scrolling through irrelevant listings. See only jobs that match your skills.",
    },
    details: {
      title: "See full job descriptions instantly",
      desc: "Read requirements, salary info, and tech stacks before you apply. No guessing.",
    },
    apply: {
      title: "Apply directly on company career pages",
      desc: "Get 1-click links to apply on the company's own site. Skip the middleman.",
    },
    alerts: {
      title: "Get matching jobs in your inbox daily",
      desc: "Wake up to fresh remote frontend jobs every morning. Never miss a new listing.",
    },
    save: {
      title: "Save jobs and come back later",
      desc: "Bookmark roles you want. Review and apply when you're ready.",
    },
    referrals: {
      title: "Unlock exclusive employee referrals",
      desc: "Get internal referral links from verified frontend developers at top tech companies. Bypass crowded job queues.",
    },
  };

  const { title, desc } = contentMap[context];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden transform transition-all">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors z-10 p-2"
          aria-label="Close"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="p-6 sm:p-8 text-center">
          <div className="w-16 h-16 bg-[#fffbeb] text-[#d97706] rounded-full flex items-center justify-center mx-auto mb-5 shadow-sm border border-[#fef3c7]">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>

          <h3 className="text-xl sm:text-2xl font-extrabold text-gray-900 mb-2">
            {title}
          </h3>
          
          <p className="text-gray-600 mb-6 text-sm sm:text-base leading-relaxed">
            {desc}
          </p>

          <div className="bg-[#f8fafc] rounded-xl p-4 text-left mb-6 border border-[#e2e8f0]">
            <ul className="space-y-3 text-sm text-gray-700">
              <li className="flex items-start gap-2">
                <svg className="w-5 h-5 text-green-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                <span>Filter all remote jobs by stack, seniority & scope</span>
              </li>
              <li className="flex items-start gap-2">
                <svg className="w-5 h-5 text-green-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                <span>Full job descriptions, requirements & salary info</span>
              </li>
              <li className="flex items-start gap-2">
                <svg className="w-5 h-5 text-green-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                <span><strong>Exclusive Community Referrals</strong> - direct internal referral links</span>
              </li>
              <li className="flex items-start gap-2">
                <svg className="w-5 h-5 text-green-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                <span>1-click apply links direct to company career pages</span>
              </li>
              <li className="flex items-start gap-2">
                <svg className="w-5 h-5 text-green-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                <span>10+ fresh jobs delivered to your inbox every morning</span>
              </li>
              <li className="flex items-start gap-2">
                <svg className="w-5 h-5 text-green-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                <span>Remote-first frontend roles. Updated every 24 hours.</span>
              </li>
              <li className="flex items-start gap-2">
                <svg className="w-5 h-5 text-green-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                <span>Save jobs & filter presets for later</span>
              </li>
            </ul>
          </div>

          <button
            onClick={() => {
              onClose();
              router.push("/pricing");
            }}
            className="w-full bg-[#d97706] hover:bg-[#b45309] text-white px-6 py-3.5 rounded-full font-bold shadow-lg shadow-orange-500/20 transition-all flex items-center justify-center gap-2"
          >
            ⭐ Unlock Jobs & Referrals - $9/mo{localPrice ? ` (~${localPrice.formatted})` : ""}
          </button>
          
          <p className="mt-4 text-xs text-gray-500">
            {localPrice ? `Approx. ${localPrice.formatted}/mo (${localPrice.currency} est.) • ` : ""}Cancel anytime. No commitments.
          </p>
        </div>
      </div>
    </div>
  );
}
