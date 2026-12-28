import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard | FrontendEngineers.com",
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
