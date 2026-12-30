// The legal document layout shared by privacy, terms, cookies and refund:
// an opening with the page's own actions, then each approved section in
// order — prose, note items, numbered steps or a data table — and the
// questions. The four drafts draw the same shape, so they share this
// renderer; each route keeps its own page component and its own copy.

import { Faq, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { UiStrings } from "@/lib/ui-strings";
import type { PageSection, PageTable } from "@/lib/content";
import type { NativeRouteProps } from "./registry";

function DocTable({ table, strings, language }: { table: PageTable; strings: UiStrings; language: string }) {
  const shown = table.lastCheckedAt
    ? new Intl.DateTimeFormat(language || "en", { year: "numeric", month: "long", day: "numeric" }).format(
        new Date(table.lastCheckedAt),
      )
    : "";
  return (
    <>
      <div className="ss-scroll">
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
                  <td key={index}>{index === 0 ? <strong>{cell}</strong> : cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <p className="doc-meta">
          {strings.tableCheckedPrefix} <time dateTime={table.lastCheckedAt}>{shown}</time>
        </p>
      ) : null}
    </>
  );
}

export default function LegalDoc({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primary = content.ctas.find((cta) => cta.primary) ?? content.ctas[0];
  const secondary = content.ctas.find((cta) => !cta.primary);

  return (
    <>
      <a className="ss-skip" href="#main">{strings.skipToMain}</a>
      <SiteHeader config={config} strings={strings} currentPath={route.path} />
      <main id="main">
        <section className="section-tight" aria-labelledby="page-title">
          <div className="shell">
            <div className="page-hero">
              <h1 id="page-title">{content.h1}</h1>
              <p className="lead">{inline(content.heroText)}</p>
              <div className="cta-row">
                {primary ? (
                  <a className="btn-primary" href={primary.href}>{primary.label}</a>
                ) : null}
                {secondary ? (
                  <a className="btn-secondary" href={secondary.href}>{secondary.label}</a>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {content.sections.map((section: PageSection) => (
          <Section key={section.id} id={section.id} title={section.title} lead={inline(section.body)}>
            {section.steps?.length ? (
              <ol className="steps doc-steps">
                {section.steps.map((step, index) => (
                  <li className="step" key={step.title}>
                    <span className="step-num" aria-hidden="true">{index + 1}</span>
                    <div>
                      <h3>{step.title}</h3>
                      <p>{inline(step.body)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : null}
            {section.items?.length ? (
              <div className="note-grid">
                {section.items.map((item) => (
                  <div className="note-card" key={item.title}>
                    <h3>{item.title}</h3>
                    <p>{inline(item.body)}</p>
                  </div>
                ))}
              </div>
            ) : null}
            {section.table ? <DocTable table={section.table} strings={strings} language={config.language} /> : null}
          </Section>
        ))}

        {content.faq?.length ? (
          <Section id="faq" title={strings.faqHeadingLegal} band>
            <Faq
              items={content.faq.map((entry) => ({ question: entry.question, answer: entry.answer, key: entry.question }))}
            />
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
