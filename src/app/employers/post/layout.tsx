import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Post a Job | FrontendEngineers.com",
  robots: { index: false, follow: false },
};

export default function EmployerPostLayout({ children }: { children: React.ReactNode }) {
  return children;
}
