"use client";

import { useEffect } from "react";
import { trackAiReferralIfApplicable } from "@/lib/analytics";

export default function AnalyticsTracker() {
  useEffect(() => {
    trackAiReferralIfApplicable();
  }, []);

  return null;
}
