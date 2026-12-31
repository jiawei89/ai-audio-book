"use client";

// Loads the owner's analytics platforms from lib/site-config.json's
// analyticsTags (owner-accounts.md, "Analytics"): GA4, Clarity, Google Tag
// Manager, Cloudflare Web Analytics and Plausible, each only when its key is
// present, and only on the production site — never on a preview or localhost.
// Renders nothing: no <script> element (next/script included) and no
// dangerouslySetInnerHTML appear in site code. Every vendor script is
// appended in this effect with document.createElement("script"), and every
// bootstrap (window.dataLayer + gtag, the window.clarity queue) is ordinary
// code here. gtag pushes its arguments object itself: a rest-parameter gtag
// pushes an array, which gtag.js ignores, so GA4 would record nothing.
import { useEffect } from "react";
import siteConfig from "@/lib/site-config.json";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  cloudflare?: string;
  gtm?: string;
  plausible?: { src?: string; domain?: string };
};

const analyticsTags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };
type GtagFn = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: GtagFn;
    clarity?: ClarityFn;
  }
}

export function SiteAnalytics() {
  useEffect(() => {
    if (!analyticsTags) return;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    if (!siteUrl) return; // preview and local builds carry no NEXT_PUBLIC_SITE_URL
    let productionOrigin: string;
    try {
      productionOrigin = new URL(siteUrl).origin;
    } catch {
      return;
    }
    if (location.origin !== productionOrigin) return; // same build on another host loads nothing

    const append = (src: string, attrs: Record<string, string> = {}) => {
      const script = document.createElement("script");
      script.async = true;
      script.src = src;
      for (const [key, value] of Object.entries(attrs)) script.setAttribute(key, value);
      document.head.appendChild(script);
    };

    if (analyticsTags.ga4) {
      window.dataLayer = window.dataLayer || [];
      // Variadic signature for the callers, but the queue receives the real
      // `arguments` object (gtag.js ignores a rest-parameter array).
      window.gtag = function gtag(..._args: unknown[]) {
        window.dataLayer?.push(arguments);
      } as GtagFn;
      window.gtag("js", new Date());
      window.gtag("config", analyticsTags.ga4);
      append(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analyticsTags.ga4)}`);
    }

    if (analyticsTags.clarity) {
      const w = window as Window & { clarity?: ClarityFn };
      w.clarity =
        w.clarity ||
        function clarity(...args: unknown[]) {
          (w.clarity!.q = w.clarity!.q || []).push(args);
        };
      w.clarity("set", "project_id", analyticsTags.clarity);
      append("https://www.clarity.ms/tag/" + encodeURIComponent(analyticsTags.clarity));
    }

    if (analyticsTags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      append(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(analyticsTags.gtm)}`);
    }

    if (analyticsTags.cloudflare) {
      append("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: analyticsTags.cloudflare }),
      });
    }

    if (analyticsTags.plausible?.src && analyticsTags.plausible.domain) {
      try {
        const src = new URL(analyticsTags.plausible.src);
        if (src.protocol === "https:") {
          append(src.toString(), { "data-domain": analyticsTags.plausible.domain });
        }
      } catch {
        // invalid Plausible URL: skipped
      }
    }
  }, []);

  return null;
}
