"use client";

import React, { useEffect, useState } from "react";
import Script from "next/script";

type Consent = "granted" | "denied" | null;
const KEY = "ibh_analytics_consent";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

/** Fire an e-commerce event only when the visitor has granted consent and a tracker is loaded. */
export function trackEvent(event: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || localStorage.getItem(KEY) !== "granted") return;
  window.gtag?.("event", event, params);
  const fbMap: Record<string, string> = {
    view_item: "ViewContent",
    add_to_cart: "AddToCart",
    begin_checkout: "InitiateCheckout",
    purchase: "Purchase",
    search: "Search",
  };
  if (fbMap[event]) window.fbq?.("track", fbMap[event], params);
}

/** Purchase fires once per order and only for confirmed (paid) orders. */
export function trackPurchaseOnce(orderNumber: string, valueJmd: number) {
  const k = `ibh_purchase_${orderNumber}`;
  if (typeof window === "undefined" || localStorage.getItem(k)) return;
  localStorage.setItem(k, "1");
  trackEvent("purchase", { transaction_id: orderNumber, value: valueJmd, currency: "JMD" });
}

export function ConsentAnalytics({
  gaId,
  pixelId,
  requireConsent,
}: {
  gaId: string;
  pixelId: string;
  requireConsent: boolean;
}) {
  const [consent, setConsent] = useState<Consent>(null);
  const [ready, setReady] = useState(false);
  const enabled = Boolean(gaId || pixelId);

  useEffect(() => {
    const stored = localStorage.getItem(KEY) as Consent;
    setConsent(requireConsent ? stored : "granted");
    if (!requireConsent) localStorage.setItem(KEY, "granted");
    setReady(true);
  }, [requireConsent]);

  if (!enabled || !ready) return null;

  const choose = (value: "granted" | "denied") => {
    localStorage.setItem(KEY, value);
    setConsent(value);
  };

  return (
    <>
      {consent === "granted" && gaId && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`} strategy="afterInteractive" />
          <Script id="ga-init" strategy="afterInteractive">{`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            window.gtag = gtag;
            gtag('js', new Date());
            gtag('config', ${JSON.stringify(gaId)}, { anonymize_ip: true });
          `}</Script>
        </>
      )}
      {consent === "granted" && pixelId && (
        <Script id="meta-pixel" strategy="afterInteractive">{`
          !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', ${JSON.stringify(pixelId)}); fbq('track', 'PageView');
        `}</Script>
      )}

      {consent === null && (
        <div
          role="dialog"
          aria-label="Cookie and analytics consent"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-4 shadow-xl sm:p-5"
        >
          <p className="text-sm text-slate-700">
            We use optional analytics cookies to understand which products and pages are useful. No data is collected
            until you choose. See our{" "}
            <a href="/pages/privacy-policy" className="font-semibold text-amber-700 underline">
              Privacy Policy
            </a>
            .
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => choose("granted")} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600">
              Accept analytics
            </button>
            <button type="button" onClick={() => choose("denied")} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100">
              Decline
            </button>
          </div>
        </div>
      )}
    </>
  );
}
