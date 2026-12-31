"use client";

// The audiobook length calculator guide: a word-count calculator in the
// hero (HeroTool + ToolFrame), then the approved sections from
// content/audiobook-length-calculator.json in order — rates, chapter
// pauses, file sizes, and the closing section that hands the visitor to
// the narration tool on the home page.

import { useMemo, useState } from "react";

import { Closing, Faq, HeroTool, inline, Section, ToolFrame, Fields, Field, PrimaryAction } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection, PageTable } from "@/lib/content";
import type { NativeRouteProps } from "./registry";

const MB_PER_HOUR_64 = 28.8; // 64,000 bits × 3,600 s ÷ 8
const MB_PER_HOUR_128 = 57.6;

/** Words per finished hour at the chosen pace, matching the rates table. */
function wordsPerHour(wpm: number): number {
  return wpm * 60;
}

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

const PACE_OPTIONS = [
  { value: 150, label: "150 wpm — deliberate, dense nonfiction" },
  { value: 155, label: "155 wpm — typical pace" },
  { value: 160, label: "160 wpm — brisk, light fiction" },
];

/** The calculator: word count in, finished hours and MP3 sizes out, live. */
function LengthCalculator({ ctaLabel }: { ctaLabel: string }) {
  const [wordsRaw, setWordsRaw] = useState("");
  const [wpm, setWpm] = useState(155);
  const [chaptersRaw, setChaptersRaw] = useState("");
  const [pauseRaw, setPauseRaw] = useState("0");

  const estimate = useMemo(() => {
    const words = Number.parseInt(wordsRaw.replace(/[,\s]/g, ""), 10);
    if (!Number.isFinite(words) || words <= 0) return null;
    const chapters = Number.parseInt(chaptersRaw.replace(/[,\s]/g, ""), 10);
    const pauseSeconds = Number.parseFloat(pauseRaw);
    const pausePerChapter = Number.isFinite(pauseSeconds) && pauseSeconds > 0 ? pauseSeconds : 0;
    const chapterCount = Number.isFinite(chapters) && chapters > 0 ? chapters : 0;
    const spokenMinutes = words / wpm;
    const pauseMinutes = (chapterCount * pausePerChapter) / 60;
    const totalMinutes = spokenMinutes + pauseMinutes;
    const hours = totalMinutes / 60;
    return {
      words,
      spokenMinutes,
      pauseMinutes,
      totalMinutes,
      perHour64: MB_PER_HOUR_64,
      perHour128: MB_PER_HOUR_128,
      mb64: hours * MB_PER_HOUR_64,
      mb128: hours * MB_PER_HOUR_128,
    };
  }, [wordsRaw, wpm, chaptersRaw, pauseRaw]);

  const ready = estimate !== null;

  return (
    <ToolFrame
      id="calculator"
      label="Audiobook length calculator"
      state={ready ? "result" : "idle"}
      input={
        <>
        <Fields>
          <Field label="Word count of your manuscript" htmlFor="alc-words">
            <input
              id="alc-words"
              name="words"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 50,000"
              value={wordsRaw}
              onChange={(event) => setWordsRaw(event.target.value)}
            />
          </Field>
          <Field label="Narration pace" htmlFor="alc-wpm">
            <select
              id="alc-wpm"
              name="wpm"
              value={wpm}
              onChange={(event) => setWpm(Number(event.target.value))}
            >
              {PACE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
        </Fields>
        <div className="capability-actions">
          <PrimaryAction
            aria-disabled={!ready}
            onClick={() => {
              if (ready) window.location.href = "/";
            }}
            hint="Enter your word count first"
          >
            {ctaLabel}
          </PrimaryAction>
        </div>
        </>
      }
      options={
        <Fields>
          <Field label="Chapters" htmlFor="alc-chapters">
            <input
              id="alc-chapters"
              name="chapters"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={chaptersRaw}
              onChange={(event) => setChaptersRaw(event.target.value)}
            />
          </Field>
          <Field label="Pause between chapters" htmlFor="alc-pause" value={estimate && estimate.pauseMinutes > 0 ? `+${formatHoursMinutes(estimate.pauseMinutes)} of audio` : undefined}>
            <select
              id="alc-pause"
              name="pause"
              value={pauseRaw}
              onChange={(event) => setPauseRaw(event.target.value)}
            >
              <option value="0">No pause</option>
              <option value="1">1 second</option>
              <option value="3">3 seconds</option>
              <option value="5">5 seconds</option>
            </select>
          </Field>
        </Fields>
      }
      optionsLabel="Chapter pauses"
      result={
        <div className="result" data-tool-output data-state={ready ? "ready" : "empty"}>
          {ready && estimate ? (
            <>
              <div className="result-head">
                <p className="result-title">≈ {formatHoursMinutes(estimate.totalMinutes)} of finished audio</p>
                <p className="result-meta">{estimate.words.toLocaleString("en-US")} words at {wpm} words per minute</p>
              </div>
              <table className="data-table">
                <tbody>
                  <tr>
                    <th scope="row">Spoken narration</th>
                    <td>{formatHoursMinutes(estimate.spokenMinutes)}</td>
                  </tr>
                  {estimate.pauseMinutes > 0 ? (
                    <tr>
                      <th scope="row">Chapter pauses</th>
                      <td>+{formatHoursMinutes(estimate.pauseMinutes)}</td>
                    </tr>
                  ) : null}
                  <tr>
                    <th scope="row">Words per finished hour</th>
                    <td>{wordsPerHour(wpm).toLocaleString("en-US")}</td>
                  </tr>
                  <tr>
                    <th scope="row">64 kbps mono MP3</th>
                    <td>{formatMb(estimate.mb64)} <span className="tool-quiet">({formatMb(estimate.perHour64)} per hour)</span></td>
                  </tr>
                  <tr>
                    <th scope="row">128 kbps MP3</th>
                    <td>{formatMb(estimate.mb128)} <span className="tool-quiet">({formatMb(estimate.perHour128)} per hour)</span></td>
                  </tr>
                </tbody>
              </table>
            </>
          ) : (
            <p className="tool-quiet">Enter your word count to see the finished length and file sizes.</p>
          )}
        </div>
      }
    />
  );
}

export default function AudiobookLengthGuidePage({ route, content, config }: NativeRouteProps) {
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
          id="calculator-hero"
        >
          <LengthCalculator ctaLabel={primaryCta ? primaryCta.label : "Estimate length"} />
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
