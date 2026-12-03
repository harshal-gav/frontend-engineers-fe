"use client";

import { useState } from "react";
import { useAuth } from "@/context/AuthContext";

function formatExpiryDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function CancelMembershipButton() {
  const { user, loading, isSubscribed, cancelAtPeriodEnd, subscriptionExpiresAt } = useAuth();
  const [isCancelling, setIsCancelling] = useState(false);
  const [justCancelled, setJustCancelled] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (loading || !user || !isSubscribed) {
    return null;
  }

  if (cancelAtPeriodEnd || justCancelled) {
    const formattedDate = formatExpiryDate(subscriptionExpiresAt);
    return (
      <div className="mt-12 p-6 border border-amber-200 bg-amber-50 rounded-xl">
        <h3 className="text-xl font-bold text-gray-900 mb-2">Subscription Cancelled</h3>
        <p className="text-gray-700 text-sm">
          Your Pro Membership has been cancelled and will not renew.
          {formattedDate
            ? ` You will continue to have access to Pro features until ${formattedDate}.`
            : " You will continue to have access to Pro features until the end of your current billing cycle."}
        </p>
      </div>
    );
  }

  const handleCancelSubscription = async () => {
    if (!confirm("Are you sure you want to cancel your Pro Membership? You will retain access until the end of your billing cycle.")) return;

    setIsCancelling(true);
    setErrorMessage(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/cancel-subscription", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const rawText = await res.text();
      let data: { success?: boolean; error?: string } | null = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (res.ok && data?.success) {
        setJustCancelled(true);
        alert("Your subscription has been cancelled successfully.");
      } else {
        const msg = data?.error || "Failed to cancel subscription.";
        setErrorMessage(msg);
        alert(msg);
      }
    } catch (e) {
      console.error(e);
      const msg = "An error occurred while cancelling your subscription.";
      setErrorMessage(msg);
      alert(msg);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="mt-12 p-6 border border-[#e2e2e6] bg-[#f9fafb] rounded-xl">
      <h3 className="text-xl font-bold text-gray-900 mb-2">Manage Subscription</h3>
      <p className="text-gray-600 text-sm mb-4">
        You are currently on the Pro Membership plan. You can cancel your subscription at any time. You will continue to have access to Pro features until the end of your billing cycle.
      </p>
      {errorMessage && (
        <p className="text-sm text-red-600 mb-3 font-medium" role="alert">
          {errorMessage}
        </p>
      )}
      <button
        onClick={handleCancelSubscription}
        disabled={isCancelling}
        className="px-4 py-2 bg-red-50 text-red-600 border border-red-200 rounded hover:bg-red-100 transition-colors disabled:opacity-50 font-semibold"
      >
        {isCancelling ? "Cancelling..." : "Cancel Membership"}
      </button>
    </div>
  );
}
