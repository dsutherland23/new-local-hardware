import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/components/StoreProvider";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { getSetting } from "@/lib/settings";
import { query } from "@/lib/db";
import { unstable_cache } from "next/cache";
import { ConsentAnalytics } from "@/components/ConsentAnalytics";

const getNavCategories = unstable_cache(
  async () =>
    (
      await query<{ id: string; name: string; slug: string }>(
        `SELECT id, name, slug FROM categories
         WHERE parent_id IS NULL AND is_visible = TRUE
         ORDER BY display_order ASC, name ASC`
      )
    ).rows,
  ["nav-categories"],
  { revalidate: 60, tags: ["catalogue"] }
);

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const business = await getSetting("business_profile");
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: `${business.storeName} | ${business.tagline}`,
      template: `%s | ${business.storeName}`,
    },
    description:
      "Shop building materials, lumber, roofing supplies, tools, plumbing, electrical, paint, and safety equipment online in Jamaica with JMD pricing, parish delivery, and in-store pickup.",
    openGraph: {
      type: "website",
      locale: "en_JM",
      siteName: business.storeName,
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [business, navCategories, analytics, paymentConfig] = await Promise.all([
    getSetting("business_profile"),
    getNavCategories(),
    getSetting("analytics_config"),
    getSetting("payment_config"),
  ]);

  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "HardwareStore",
    name: business.storeName,
    legalName: business.legalName,
    telephone: business.phone,
    email: business.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: business.address,
      addressCountry: "JM",
    },
  };

  return (
    <html lang="en-JM" className={inter.variable}>
      <body className="flex min-h-screen flex-col overflow-x-clip bg-slate-50 text-slate-900">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        <StoreProvider business={business} bank={paymentConfig.bankTransferInstructions}>
          <SiteHeader
            storeName={business.storeName}
            logoUrl={business.logoUrl}
            phone={business.phone}
            announcementText={business.announcementText}
            announcementEnabled={business.announcementEnabled}
            categories={navCategories}
          />
          <main id="main-content" tabIndex={-1} className="flex-1 outline-none">{children}</main>
          <SiteFooter business={business} />
          <ConsentAnalytics
            gaId={analytics.googleAnalyticsId}
            pixelId={analytics.metaPixelId}
            requireConsent={analytics.requireCookieConsent}
          />
        </StoreProvider>
      </body>
    </html>
  );
}
