"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isSubscribed: boolean;
  isEmployer: boolean;
  cancelAtPeriodEnd: boolean;
  subscriptionExpiresAt: string | null;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  isSubscribed: false,
  isEmployer: false,
  cancelAtPeriodEnd: false,
  subscriptionExpiresAt: null,
});

function normalizeExpiresAt(expiresAt: unknown): string | null {
  if (!expiresAt) return null;
  if (typeof expiresAt === "string") return expiresAt;
  if (expiresAt instanceof Date) return expiresAt.toISOString();
  const maybeTimestamp = expiresAt as { toDate?: () => Date };
  if (typeof maybeTimestamp.toDate === "function") {
    return maybeTimestamp.toDate().toISOString();
  }
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isEmployer, setIsEmployer] = useState(false);
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState(false);
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribeDoc: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);

      // Clean up previous listener if it exists
      if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = null;
      }

      if (firebaseUser) {
        // Listen to the top-level user doc for the isPremium flag.
        // This is a single-document read (fast, cheap) that matches
        // the dual-write pattern used by the PayPal webhook handler.
        const userDocRef = doc(db, "users", firebaseUser.uid);

        unsubscribeDoc = onSnapshot(
          userDocRef,
          async (snapshot) => {
            if (!snapshot.exists()) {
              // Auto-create missing user document (handles signInWithRedirect cleanly)
              const { setDoc } = await import("firebase/firestore");
              await setDoc(userDocRef, {
                email: firebaseUser.email,
                isPremium: false,
                isEmployer: false,
                createdAt: new Date().toISOString(),
              });
              // The local write will instantly trigger this onSnapshot callback again
              return;
            }

            if (snapshot.exists()) {
              const data = snapshot.data();
              const isPremium = data.isPremium === true;
              const employerStatus = data.isEmployer === true;
              const expiresAtIso = normalizeExpiresAt(data.subscriptionExpiresAt);
              const isCancelScheduled = data.cancel_at_period_end === true;

              // Check if the subscription has expired (belt-and-suspenders
              // with the webhook's own expiry handling)
              const hasActiveAccess = expiresAtIso
                ? isPremium && new Date(expiresAtIso) > new Date()
                : isPremium;

              setIsSubscribed(hasActiveAccess);
              setIsEmployer(employerStatus && hasActiveAccess);
              setCancelAtPeriodEnd(hasActiveAccess && isCancelScheduled);
              setSubscriptionExpiresAt(expiresAtIso);
            } else {
              setIsSubscribed(false);
              setIsEmployer(false);
              setCancelAtPeriodEnd(false);
              setSubscriptionExpiresAt(null);
            }
            setLoading(false);
          },
          (error) => {
            console.error("Error fetching user doc:", error);
            setIsSubscribed(false);
            setIsEmployer(false);
            setCancelAtPeriodEnd(false);
            setSubscriptionExpiresAt(null);
            setLoading(false);
          }
        );
      } else {
        setIsSubscribed(false);
        setIsEmployer(false);
        setCancelAtPeriodEnd(false);
        setSubscriptionExpiresAt(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeDoc) unsubscribeDoc();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isSubscribed,
        isEmployer,
        cancelAtPeriodEnd,
        subscriptionExpiresAt,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
