import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { AuthProvider } from "@/context/AuthContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import Footer from "@/components/Footer";
import CookieConsent from "@/components/CookieConsent";
import AnalyticsTracker from "@/components/AnalyticsTracker";

import { Analytics } from "@vercel/analytics/react";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.frontendengineers.com"),
  title: {
    default: "Remote Frontend Developer Jobs | FrontendEngineers.com",
    template: "%s"
  },
  description: "Browse aggregated remote frontend developer jobs across React, TypeScript, Next.js, Vue, and Angular. Updated daily with hybrid and on-site roles filtered out.",
  authors: [{ name: "FrontendEngineers.com Engineering & Research" }],
  creator: "FrontendEngineers.com",
  publisher: "FrontendEngineers.com",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GSC_VERIFICATION || undefined,
    ...(process.env.NEXT_PUBLIC_BING_VERIFICATION
      ? { other: { "msvalidate.01": process.env.NEXT_PUBLIC_BING_VERIFICATION } }
      : {}),
  },
  openGraph: {
    title: "Remote Frontend Developer Jobs | FrontendEngineers.com",
    description: "Browse aggregated remote frontend developer jobs across React, TypeScript, Next.js, Vue, and Angular. Updated daily with hybrid and on-site roles filtered out.",
    url: "https://www.frontendengineers.com",
    siteName: "FrontendEngineers.com",
    locale: "en_US",
    type: "website",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "FrontendEngineers.com - Remote Frontend Developer Jobs" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Remote Frontend Developer Jobs | FrontendEngineers.com",
    description: "Browse aggregated remote frontend developer jobs across React, TypeScript, Next.js, Vue, and Angular. Updated daily with hybrid and on-site roles filtered out.",
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const siteGraphJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://www.frontendengineers.com/#organization",
        name: "FrontendEngineers.com",
        url: "https://www.frontendengineers.com",
        logo: {
          "@type": "ImageObject",
          url: "https://www.frontendengineers.com/icon.png",
        },
        description:
          "Specialized remote frontend developer job board aggregating React, TypeScript, Next.js, Vue, and Angular openings.",
        email: "frontendengineersupport@gmail.com",
        sameAs: ["https://www.linkedin.com/company/frontend-engineers-fe/"],
        contactPoint: {
          "@type": "ContactPoint",
          email: "frontendengineersupport@gmail.com",
          contactType: "customer support",
          availableLanguage: "English",
        },
      },
      {
        "@type": "WebSite",
        "@id": "https://www.frontendengineers.com/#website",
        name: "FrontendEngineers.com",
        url: "https://www.frontendengineers.com",
        publisher: {
          "@id": "https://www.frontendengineers.com/#organization",
        },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: "https://www.frontendengineers.com/?q={search_term_string}",
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full overflow-x-clip`}
    >
      <body className="min-h-full flex flex-col antialiased bg-white text-gray-900 overflow-x-clip w-full max-w-full">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteGraphJsonLd) }}
        />
        <AuthProvider>
          <CurrencyProvider>
            <div className="relative z-10 flex flex-col min-h-full">
              {children}
            </div>
            <Footer />
            <CookieConsent />
            <AnalyticsTracker />
          </CurrencyProvider>
        </AuthProvider>
        <Analytics />
      </body>
    </html>
  );
}
