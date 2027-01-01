"use client";

// The EPUB-to-audiobook guide: an EPUB planner in the hero (HeroTool +
// ToolFrame) that turns a book's word count into finished listening time,
// file size and average chapter length, then the approved sections from
// content/epub-to-audiobook-convert-an.json in order, and a closing that
// hands the visitor to the narration tool on the home page.

import { useMemo, useState } from "react";

import { Closing, Faq, HeroTool, inline, Section, ToolFrame, Fields, Field, PrimaryAction } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection, PageTable } from "@/lib/content";
import type { NativeRouteProps } from "./registry";

const WPM = 155; // typical narration pace, matching the length guide
const MB_PER_HOUR_64 = 28.8; // 64,000 bits × 3,600 s ÷ 8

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

/** The planner: an EPUB's word count and chapter count in, listening time, size and average chapter out, live. */
function EpubPlanner({ ctaLabel }: { ctaLabel: string }) {
  const [wordsRaw, setWordsRaw] = useState("");
  const [chaptersRaw, setChaptersRaw] = useState("");

  const plan = useMemo(() => {
    const words = Number.parseInt(wordsRaw.replace(/[,\s]/g, ""), 10);
    if (!Number.isFinite(words) || words <= 0) return null;
    const chapters = Number.parseInt(chaptersRaw.replace(/[,\s]/g, ""), 10);
    const chapterCount = Number.isFinite(chapters) && chapters > 0 ? chapters : 0;
    const totalMinutes = words / WPM;
    const hours = totalMinutes / 60;
    return {
      words,
      chapterCount,
      totalMinutes,
      minutesPerChapter: chapterCount > 0 ? totalMinutes / chapterCount : null,
      mb64: hours * MB_PER_HOUR_64,
    };
  }, [wordsRaw, chaptersRaw]);

  const ready = plan !== null;

  return (
    <ToolFrame
      id="epub-planner"
      label="EPUB to audiobook planner"
      state={ready ? "result" : "idle"}
      input={
        <>
        <Fields>
          <Field
            label="Word count of your EPUB"
            htmlFor="epub-words"
            value={ready && plan ? `≈ ${formatHoursMinutes(plan.totalMinutes)} of finished audio` : undefined}
          >
            <input
              id="epub-words"
              name="words"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 80,000"
              value={wordsRaw}
              onChange={(event) => setWordsRaw(event.target.value)}
            />
          </Field>
        </Fields>
        <div className="capability-actions">
          <PrimaryAction
            aria-disabled={!ready}
            onClick={() => {
              if (ready) window.location.href = "/#tool";
            }}
            hint="Enter your book's word count first"
          >
            {ctaLabel}
          </PrimaryAction>
        </div>
        </>
      }
      options={
        <Fields>
          <Field
            label="Chapters in the book"
            htmlFor="epub-chapters"
            value={plan && plan.minutesPerChapter !== null ? `≈ ${formatHoursMinutes(plan.minutesPerChapter)} per chapter` : undefined}
          >
            <input
              id="epub-chapters"
              name="chapters"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="optional"
              value={chaptersRaw}
              onChange={(event) => setChaptersRaw(event.target.value)}
            />
          </Field>
        </Fields>
      }
      optionsLabel="Chapter split"
      result={
        <div className="result" data-tool-output data-state={ready ? "ready" : "empty"}>
          {ready && plan ? (
            <>
              <div className="result-head">
                <p className="result-title">≈ {formatHoursMinutes(plan.totalMinutes)} of finished audio</p>
                <p className="result-meta">{plan.words.toLocaleString("en-US")} words at {WPM} words per minute</p>
              </div>
              <table className="data-table">
                <tbody>
                  {plan.minutesPerChapter !== null ? (
                    <tr>
                      <th scope="row">Average chapter</th>
                      <td>≈ {formatHoursMinutes(plan.minutesPerChapter)} across {plan.chapterCount} chapters</td>
                    </tr>
                  ) : null}
                  <tr>
                    <th scope="row">64 kbps mono MP3</th>
                    <td>{formatMb(plan.mb64)} <span className="tool-quiet">({MB_PER_HOUR_64} MB per finished hour)</span></td>
                  </tr>
                </tbody>
              </table>
            </>
          ) : (
            <p className="tool-quiet">Enter your book&apos;s word count to see the finished length and file size.</p>
          )}
        </div>
      }
    />
  );
}

export default function EpubToAudiobookPage({ route, content, config }: NativeRouteProps) {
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
          id="epub-planner-hero"
        >
          <EpubPlanner ctaLabel={primaryCta ? primaryCta.label : "Narrate my chapter free"} />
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
