"use client";

// The home page: the narration tool first (HeroTool), then the page's own
// sections in the draft's order — steps beside the limits notes, the
// why-free section with its sources table, the questions, and the one
// closing action back to the tool. Every word is approved copy from
// content/home.json (sections render in array order) or a ui-string.

import { Closing, Faq, HeroTool, inline, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection, PageTable } from "@/lib/content";
import type { NativeRouteProps } from "./registry";
import AudioBookTool from "./AudioBookTool";

/** The why-free comparison table: approved cells only, each service name linked to its source. */
function SourceTable({ table }: { table: PageTable }) {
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
              <td key={index}>
                {index === 0 && row.sourceUrl ? (
                  <a href={row.sourceUrl} target="_blank" rel="noopener noreferrer">{cell}</a>
                ) : (
                  cell
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One full-width section: prose in the lead, wide parts (a table) below it. */
function WideSection({ section }: { section: PageSection }) {
  return (
    <Section id={section.id} title={section.title} lead={inline(section.body)}>
      {section.table ? <SourceTable table={section.table} /> : null}
    </Section>
  );
}

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  // Sections render in the draft's order: the first two share the duo row,
  // the middle ones run full width, the last one is the page's closing.
  const [first, second, ...middle] = content.sections;
  const closing = middle.pop();
  const cta = content.ctas.find((item) => item.primary) ?? content.ctas[0];

  return (
    <>
      <a className="ss-skip" href="#main">{strings.skipToMain}</a>
      <SiteHeader config={config} strings={strings} currentPath={route.path} />
      <main id="main">
        <HeroTool title={content.h1} intro={inline(content.heroText)}>
          <AudioBookTool strings={strings} />
        </HeroTool>

        {first && second ? (
          <div className="section">
            <div className="shell duo">
              <section id={first.id} aria-labelledby={`${first.id}-title`} className="duo-main">
                <h2 id={`${first.id}-title`}>{first.title}</h2>
                <p className="lead">{inline(first.body)}</p>
                <ol className="steps">
                  {(first.steps ?? []).map((step, index) => (
                    <li className="step" key={step.title}>
                      <span className="step-num" aria-hidden="true">{index + 1}</span>
                      <div>
                        <h3>{step.title}</h3>
                        <p>{inline(step.body)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
              <aside id={second.id} aria-labelledby={`${second.id}-title`} className="duo-aside">
                <h2 id={`${second.id}-title`}>{second.title}</h2>
                <p className="lead">{inline(second.body)}</p>
                <div className="notes">
                  {(second.items ?? []).map((item) => (
                    <div className="note-card" key={item.title}>
                      <h3>{item.title}</h3>
                      <p>{inline(item.body)}</p>
                    </div>
                  ))}
                </div>
              </aside>
            </div>
          </div>
        ) : null}

        {middle.map((section) => (
          <WideSection key={section.id} section={section} />
        ))}

        {content.faq?.length ? (
          <Section id="faq" title={strings.faqHeading} band>
            <Faq items={content.faq.map((entry) => ({ question: entry.question, answer: entry.answer, key: entry.question }))} />
          </Section>
        ) : null}

        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title}
            line={closing.body}
            action={
              <>
                <a className="btn-primary closing-btn" href="/#tool">
                  {cta?.label ?? strings.headerCta}
                </a>
                {(closing.items ?? []).map((item) => (
                  <span className="closing-note" key={item.title}>{inline(item.body)}</span>
                ))}
              </>
            }
          />
        ) : null}
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
