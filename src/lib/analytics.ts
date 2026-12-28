import { analytics } from "@/lib/firebase";
import { logEvent, setUserProperties } from "firebase/analytics";

type EventName =
  | "signup_started"
  | "signup_completed"
  | "job_saved"
  | "alert_created"
  | "upgrade_modal_opened"
  | "checkout_started"
  | "subscription_completed"
  | "dashboard_viewed"
  | "search_used"
  | "referrals_page_viewed"
  | "referral_form_opened"
  | "referral_posted"
  | "referral_link_clicked"
  | "referral_upgrade_clicked"
  | "ai_referral_landing";

const AI_REFERRER_DOMAINS: Array<{ pattern: RegExp; source: string }> = [
  { pattern: /(?:^|\.)chatgpt\.com$/i, source: "chatgpt" },
  { pattern: /(?:^|\.)chat\.openai\.com$/i, source: "chatgpt" },
  { pattern: /(?:^|\.)perplexity\.ai$/i, source: "perplexity" },
  { pattern: /(?:^|\.)claude\.ai$/i, source: "claude" },
  { pattern: /(?:^|\.)copilot\.microsoft\.com$/i, source: "copilot" },
  { pattern: /(?:^|\.)gemini\.google\.com$/i, source: "gemini" },
  { pattern: /(?:^|\.)you\.com$/i, source: "you_com" },
];

export function detectAiReferralSource(
  referrer: string,
  search: string
): string | null {
  try {
    const params = new URLSearchParams(search);
    const utmSource = (params.get("utm_source") || "").trim().toLowerCase();
    for (const entry of AI_REFERRER_DOMAINS) {
      if (utmSource && (utmSource.includes(entry.source) || entry.pattern.test(utmSource))) {
        return entry.source;
      }
    }

    if (referrer) {
      const host = new URL(referrer).hostname;
      for (const entry of AI_REFERRER_DOMAINS) {
        if (entry.pattern.test(host)) {
          return entry.source;
        }
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function trackEvent(eventName: EventName, eventParams?: Record<string, unknown>) {
  if (typeof window !== "undefined" && analytics) {
    try {
      logEvent(analytics, eventName, eventParams);
    } catch (e) {
      console.error(`Failed to log analytics event: ${eventName}`, e);
    }
  }
}

export function trackAiReferralIfApplicable(): void {
  if (typeof window === "undefined") return;
  try {
    const storageKey = "fe_ai_ref_tracked_v1";
    if (sessionStorage.getItem(storageKey)) return;

    const aiSource = detectAiReferralSource(
      document.referrer || "",
      window.location.search || ""
    );
    if (!aiSource) return;

    sessionStorage.setItem(storageKey, aiSource);
    if (analytics) {
      setUserProperties(analytics, { ai_referrer_source: aiSource });
      logEvent(analytics, "ai_referral_landing", {
        ai_source: aiSource,
        landing_path: window.location.pathname,
      });
    }
  } catch {
    // Ignore storage/analytics errors
  }
}
