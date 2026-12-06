"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";

const emptySubscribe = () => () => {};

export default function CookieConsent() {
  const [dismissed, setDismissed] = useState(false);

  const hasConsent = useSyncExternalStore(
    emptySubscribe,
    () => localStorage.getItem("cookie_consent") !== null,
    () => true
  );

  const handleAcceptAll = () => {
    localStorage.setItem("cookie_consent", "all");
    setDismissed(true);
  };

  const handleRejectNonEssential = () => {
    localStorage.setItem("cookie_consent", "essential_only");
    setDismissed(true);
  };

  if (hasConsent || dismissed) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4 md:p-6 pointer-events-none">
      <div className="max-w-4xl mx-auto bg-white border border-gray-200 shadow-2xl rounded-xl p-5 md:p-6 pointer-events-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        
        <div className="flex-1">
          <h3 className="text-gray-900 font-semibold text-lg mb-2">We value your privacy</h3>
          <p className="text-sm text-gray-600 leading-relaxed">
            We use cookies to enhance your browsing experience, serve personalized content, and analyze our traffic. By clicking &quot;Accept All&quot;, you consent to our use of cookies. 
            Read our <Link href="/legal/privacy-policy" prefetch={false} className="text-[#2563eb] hover:underline">Privacy Policy</Link> for more information.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto shrink-0">
          <button 
            onClick={handleRejectNonEssential}
            className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors text-sm font-medium"
          >
            Reject Non-Essential
          </button>
          <button 
            onClick={handleAcceptAll}
            className="px-5 py-2.5 rounded-lg bg-[#2563eb] text-white hover:bg-[#3b82f6] transition-colors text-sm font-bold"
          >
            Accept All
          </button>
        </div>

      </div>
    </div>
  );
}
