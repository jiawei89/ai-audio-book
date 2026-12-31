// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  skipToMain: "Skip to the narrator",
  menuOpen: "Open the menu",
  menuClose: "Close the menu",
  headerCta: "Narrate a passage",
  faqHeading: "Questions about the free preview",

  toolRegionLabel: "Text to audiobook narrator",
  toolPassageLabel: "Text passage",
  toolPassageHint: "Up to 12,000 characters — a scene, a chapter draft, or a product page.",
  toolPassagePlaceholder: "Paste a scene or chapter from your manuscript…",
  toolVoiceLegend: "Narrator voice",
  toolVoice_af_heart: "Amelia — warm storyteller",
  toolVoice_af_bella: "Bella — bright and lively",
  toolVoice_am_adam: "Adam — steady and deep",
  toolVoice_am_michael: "Michael — calm newsreader",
  toolVoice_bf_emma: "Emma — crisp British",
  toolVoice_bm_george: "George — classic British",
  toolGenerate: "Generate the narration",
  toolGenerateEmpty: "Paste your passage first",
  toolGenerateWorking: "Narrating…",
  toolPrepLine: "Preparing the narration voice — the first load fetches the model, about 90 MB, once.",
  toolPrepPct: "{pct}% of the voice model loaded",
  toolStageSentence: "Narrating part {done} of {total}",
  toolStageSeconds: "{seconds} of audio ready",
  toolOutputEmpty: "Press Generate and your narration appears here, with a player and a WAV download.",
  toolResultTitle: "Narration preview",
  toolNarratedBy: "Narrated by {name}",
  toolDurationLine: "{time} at 24 kHz",
  toolPlay: "Play the narration",
  toolPause: "Pause the narration",
  toolPlayShort: "Play",
  toolPauseShort: "Pause",
  toolSeekLabel: "Seek through the narration",
  toolWaveLabel: "Narration waveform",
  toolDownload: "Download WAV",
  toolDownloadAria: "Download the narration as a WAV file",
  toolAnother: "Narrate another passage",
  toolSampleUse: "Try a sample passage",
  toolSampleUndo: "Undo — restore my text",
  toolSampleTag: "Sample passage",
  toolSampleNote: "A short original passage, narrated by this same tool on your device.",
  toolErrorModel: "The narration voice could not load. Check your connection and try again — the voice model comes from its publisher's server.",
  toolErrorGenerate: "The narration stopped partway. Your text is unchanged — press Generate to try again.",
  toolErrorBusy: "One narration is still running — let it finish first.",
  toolErrorTooLong: "The passage is over the 12,000-character preview limit — trim it, or split the chapter into two runs.",
  toolRetry: "Try again",
  toolPrivacyLine: "Narration runs on your device — your text and audio never leave the browser.",
  toolCharCount: "{count} / 12,000 characters",

  contactNameLabel: "Your name",
  contactNamePlaceholder: "Amelia Lane",
  contactEmailLabel: "Email for the reply",
  contactMessageLabel: "Your message",
  contactMessagePlaceholder: "What did you expect, and what happened instead?",
  contactSubmit: "Send the message",
  contactSending: "Sending…",
  contactSuccess: "Your message is stored. The site's owner reads it and replies by email.",
  contactError: "The message could not be stored. Check your connection and try again.",
  contactInvalid: "Add your name, a valid email address, and at least 20 characters of message.",
  contactPrivacyNote: "Only your message and reply address are stored — nothing else.",

  billingPeriodLabel: "Billing period",
  pricingMonthly: "Monthly",
  pricingYearly: "Yearly",
  pricingYearlySave: "Save 17% with yearly billing",
  planFreeCta: "Start the free preview",
  planAsk: "Questions about a plan? Write to us",
  faqHeadingLegal: "Questions, answered",
  tableCheckedPrefix: "Last checked",

  comingSoonFlag: "Planned — not for sale yet",
  studioComingNote: "Second tier to open — Pro customers hear about it first.",
  freeBadge: "Free today",
  footerShipsite: "Site built and hosted on ShipSite",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
