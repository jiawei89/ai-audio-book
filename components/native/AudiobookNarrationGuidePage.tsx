"use client";

// The AI audiobook narration guide: the site's free in-browser narration
// tool (AudioBookTool) sits in the hero directly under the H1 + one-sentence
// tip, then the approved sections from content/ai-audiobook-narration.json
// in order — judging quality, preparing chapters, the length/size math with
// a checked example, the per-chapter workflow, voice auditions — then an FAQ
// and a closing that hands the visitor back to the tool above. The tool keeps
// its own DOM contract (data-capability, editable sample passage, results
// below the input, new runs replacing the previous audio); this page only
// hosts it and renders the approved copy.

import { Closing, Faq, HeroTool, inline, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection, PageTable } from "@/lib/content";
import AudioBookTool from "./AudioBookTool";
import type { NativeRouteProps } from "./registry";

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

export default function AudiobookNarrationGuidePage({ route, content, config }: NativeRouteProps) {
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
          id="narration-guide-hero"
        >
          <AudioBookTool strings={strings} />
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
