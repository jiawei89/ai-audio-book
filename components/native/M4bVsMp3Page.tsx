"use client";

// The M4B vs MP3 comparison guide: a file-size estimator in the hero
// (HeroTool + ToolFrame) that applies the duration × bitrate ÷ 8 formula to a
// length the visitor types, then the approved sections from
// content/m4b-vs-mp3.json in order, and a closing that hands the visitor to
// the narration tool on the home page. An empty, mistyped or all-zero length
// shows no number at all — a file size is never derived from missing inputs.

import { useMemo, useState } from "react";

import { Closing, Faq, HeroTool, inline, Section, ToolFrame, Fields, Field, PrimaryAction } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection, PageTable } from "@/lib/content";
import type { NativeRouteProps } from "./registry";

// Verified site facts, shared with the length and EPUB guides: narrators read
// at about 155 words per minute, and 64,000 bits × 3,600 s ÷ 8 = 28.8 MB per
// finished hour (double that at 128 kbps).
const MB_PER_HOUR_64 = 28.8;
const MB_PER_HOUR_128 = 57.6;

const BITRATE_OPTIONS = [
  { value: 64, label: "64 kbps mono — the rate audiobook distributors accept" },
  { value: 128, label: "128 kbps — for music-heavy productions" },
];

function formatHoursMinutes(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

function formatMb(megabytes: number): string {
  if (megabytes >= 100) return `${Math.round(megabytes).toLocaleString("en-US")} MB`;
  return `${megabytes.toFixed(1)} MB`;
}

/** A non-negative number from a length field; an empty field is 0, an unknown value is NaN. */
function parseLengthPart(raw: string): number {
  const compact = raw.replace(/[,\s]/g, "");
  if (!compact) return 0;
  const value = Number.parseFloat(compact);
  return Number.isFinite(value) && value >= 0 ? value : Number.NaN;
}

type SizePlan = {
  totalMinutes: number;
  durationSeconds: number;
  bitsPerSecond: number;
  selectedBytes: number;
  selectedMb: number;
  mb64: number;
  mb128: number;
};

/** The estimator: finished length and bitrate in, file size out — or nothing, when the length is unknown. */
function SizeEstimator({ ctaLabel }: { ctaLabel: string }) {
  const [hoursRaw, setHoursRaw] = useState("");
  const [minutesRaw, setMinutesRaw] = useState("");
  const [bitrate, setBitrate] = useState(64);

  const plan = useMemo<SizePlan | null>(() => {
    const hours = parseLengthPart(hoursRaw);
    const minutes = parseLengthPart(minutesRaw);
    // An unknown (mistyped or negative) value blocks the result, and an
    // all-zero length is not a length: nothing is derived from missing input.
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
    const totalMinutes = hours * 60 + minutes;
    if (totalMinutes <= 0) return null;
    const durationSeconds = Math.round(totalMinutes * 60);
    const mbFor = (kbps: number) => (durationSeconds * kbps * 1000) / 8 / 1_000_000;
    const bitsPerSecond = bitrate * 1000;
    return {
      totalMinutes,
      durationSeconds,
      bitsPerSecond,
      selectedBytes: (durationSeconds * bitsPerSecond) / 8,
      selectedMb: mbFor(bitrate),
      mb64: mbFor(64),
      mb128: mbFor(128),
    };
  }, [hoursRaw, minutesRaw, bitrate]);

  const ready = plan !== null;

  return (
    <ToolFrame
      id="size-estimator"
      label="M4B vs MP3 file-size estimator"
      state={ready ? "result" : "idle"}
      input={
        <>
        <Fields>
          <Field
            label="Finished hours"
            htmlFor="fs-hours"
            value={ready && plan ? `${formatHoursMinutes(plan.totalMinutes)} of finished audio` : undefined}
          >
            <input
              id="fs-hours"
              name="hours"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="e.g. 8"
              value={hoursRaw}
              onChange={(event) => setHoursRaw(event.target.value)}
            />
          </Field>
          <Field
            label="Extra minutes"
            htmlFor="fs-minutes"
            value={ready && plan ? `= ${plan.durationSeconds.toLocaleString("en-US")} seconds` : undefined}
          >
            <input
              id="fs-minutes"
              name="minutes"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 30"
              value={minutesRaw}
              onChange={(event) => setMinutesRaw(event.target.value)}
            />
          </Field>
        </Fields>
        <div className="capability-actions">
          <PrimaryAction
            aria-disabled={!ready}
            onClick={() => {
              if (ready) window.location.href = "/#tool";
            }}
            hint="Enter a finished length first"
          >
            {ctaLabel}
          </PrimaryAction>
        </div>
        </>
      }
      options={
        <Fields>
          <Field label="Bitrate" htmlFor="fs-bitrate">
            <select
              id="fs-bitrate"
              name="bitrate"
              value={bitrate}
              onChange={(event) => setBitrate(Number(event.target.value))}
            >
              {BITRATE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
        </Fields>
      }
      optionsLabel="Audio rate"
      result={
        <div className="result" data-tool-output data-state={ready ? "ready" : "empty"}>
          {ready && plan ? (
            <>
              <div className="result-head">
                <p className="result-title">{formatMb(plan.selectedMb)}</p>
                <p className="result-meta">{formatHoursMinutes(plan.totalMinutes)} of audio at {bitrate} kbps</p>
              </div>
              <table className="data-table">
                <caption>The duration × bitrate ÷ 8 formula with your numbers</caption>
                <tbody>
                  <tr>
                    <th scope="row">Formula</th>
                    <td className="num">
                      {plan.durationSeconds.toLocaleString("en-US")} s × {plan.bitsPerSecond.toLocaleString("en-US")} bits/s ÷ 8 = {plan.selectedBytes.toLocaleString("en-US")} bytes = {formatMb(plan.selectedMb)}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Both formats</th>
                    <td>
                      64 kbps mono: {formatMb(plan.mb64)} ({MB_PER_HOUR_64} MB/hr) · 128 kbps: {formatMb(plan.mb128)} ({MB_PER_HOUR_128} MB/hr) — MP3 chapters or one M4B, same math
                    </td>
                  </tr>
                </tbody>
              </table>
            </>
          ) : (
            <p className="tool-quiet">Enter a finished length above to see its file size. Nothing is calculated until the hours or minutes are real numbers, so an empty or mistyped field never shows a leftover or invented result.</p>
          )}
        </div>
      }
    />
  );
}

/** One of the guide's approved tables: plain cells, no outside source to link. */
function GuideTable({ table }: { table: PageTable }) {
  return (
    <table className="data-table">
      {table.caption ? <caption>{table.caption}</caption> : null}
      <thead>
        <tr>
          {table.columns.map((column) => (
            <th key={column} scope="col">{column}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.cells.join("|")}>
            {row.cells.map((cell, index) => (
              <td key={index}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function GuideSection({ section }: { section: PageSection }) {
  return (
    <Section id={section.id} title={section.title} lead={inline(section.body)}>
      {section.table ? <GuideTable table={section.table} /> : null}
    </Section>
  );
}

export default function M4bVsMp3Page({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primaryCta = content.ctas.find((cta) => cta.primary) ?? content.ctas[0];
  const sections = content.sections;
  const closing = sections.length ? sections[sections.length - 1] : null;
  const body = sections.length ? sections.slice(0, -1) : [];

  return (
    <>
      <a className="ss-skip" href="#main">{strings.skipToMain}</a>
      <SiteHeader config={config} strings={strings} currentPath={route.path} />
      <main id="main">
        <HeroTool
          title={content.h1}
          intro={content.heroText}
          id="size-estimator-hero"
        >
          <SizeEstimator ctaLabel={primaryCta ? primaryCta.label : "Hear my text narrated free"} />
        </HeroTool>
        {body.map((section) => (
          <GuideSection key={section.id} section={section} />
        ))}
        {content.faq && content.faq.length ? (
          <Section id="faq" title={strings.faqHeadingLegal} band>
            <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title}
            line={inline(closing.body)}
            action={
              primaryCta ? (
                <a className="btn-primary" href={primaryCta.href}>{primaryCta.label}</a>
              ) : null
            }
          />
        ) : null}
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
