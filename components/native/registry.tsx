import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AudiobookLengthGuidePage from "./AudiobookLengthGuidePage";
import EpubToAudiobookPage from "./EpubToAudiobookPage";
import AudiobookNarrationGuidePage from "./AudiobookNarrationGuidePage";
import M4bVsMp3Page from "./M4bVsMp3Page";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/guides/audiobook-length-calculator/": AudiobookLengthGuidePage,
  "/guides/ai-audiobook-narration/": AudiobookNarrationGuidePage,
  "/epub-to-audiobook-convert-an/": EpubToAudiobookPage,
  "/guides/m4b-vs-mp3/": M4bVsMp3Page,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
};

