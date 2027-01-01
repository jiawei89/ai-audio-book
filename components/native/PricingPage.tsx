"use client";

// The pricing page: the plans side by side with a monthly/yearly toggle,
// the differences table, and the billing questions.
//
// Launch state (lib/site-config.json: publicSalesAllowed false, free-first):
// checkout is removed. Paid cards carry the "planned — not for sale yet"
// flag and a quiet line to the contact page instead of a buy button; the
// free plan's action is the tool itself. The approved copy's checkout calls
// to action come back with the cards the moment sales open.

import { useState } from "react";
import { Faq, Section, inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const [yearly, setYearly] = useState(false);

  const [plans, comparison, faqSection] = content.sections;
  const items = plans?.items ?? [];
  const [free, proMonthly, proYearly, studioMonthly, studioYearly] = items;

  return (
    <>
      <a className="ss-skip" href="#main">{strings.skipToMain}</a>
      <SiteHeader config={config} strings={strings} currentPath={route.path} />
      <main id="main">
        <section className="section-tight" aria-labelledby="page-title">
          <div className="shell">
            <div className="page-hero pricing-hero">
              <h1 id="page-title">{content.h1}</h1>
              <p className="lead">{inline(content.heroText)}</p>
            </div>

            <section id="plans" aria-labelledby="plans-title">
              <h2 id="plans-title">{plans?.title}</h2>
              <div className="toggle-row">
                <div className="billing-toggle" role="group" aria-label={strings.billingPeriodLabel}>
                  <button
                    type="button"
                    className={yearly ? "" : "on"}
                    aria-pressed={!yearly}
                    onClick={() => setYearly(false)}
                  >
                    {strings.pricingMonthly}
                  </button>
                  <button
                    type="button"
                    className={yearly ? "on" : ""}
                    aria-pressed={yearly}
                    onClick={() => setYearly(true)}
                  >
                    {strings.pricingYearly}
                  </button>
                </div>
                <span className="toggle-note">{strings.pricingYearlySave}</span>
              </div>

              <div className="plans">
                <article className="plan">
                  <span className="plan-flag plan-flag--free">{strings.freeBadge}</span>
                  <h3 className="plan-name">Free</h3>
                  <p className="plan-price"><span className="plan-fig">$0</span></p>
                  <p className="plan-body">{inline(free?.body ?? "")}</p>
                  <a className="btn-primary plan-cta" href="/#tool">{strings.planFreeCta}</a>
                </article>

                <article className="plan plan--lead" data-shipsite-paywall data-shipsite-moment="page" data-shipsite-offer="pro">
                  <span className="plan-flag">{strings.comingSoonFlag}</span>
                  <h3 className="plan-name">Pro</h3>
                  <div hidden={!yearly}>
                    <p className="plan-price"><span className="plan-fig">$10</span><small>/month</small></p>
                    <p className="plan-when">billed $120 yearly</p>
                  </div>
                  <div hidden={yearly}>
                    <p className="plan-price">
                      <span className="plan-fig">$5</span>
                      <s>$12</s>
                      <small>/month</small>
                    </p>
                    <p className="plan-when">for your first month, then $12/month</p>
                  </div>
                  <p className="plan-body" hidden={!yearly}>{inline(proYearly?.body ?? "")}</p>
                  <p className="plan-body" hidden={yearly}>{inline(proMonthly?.body ?? "")}</p>
                  <a className="btn-secondary plan-ask" href="/contact/">{strings.planAsk}</a>
                </article>

                <article className="plan" data-shipsite-paywall data-shipsite-moment="page" data-shipsite-offer="studio">
                  <span className="plan-flag">{strings.studioComingNote}</span>
                  <h3 className="plan-name">Studio</h3>
                  <div hidden={!yearly}>
                    <p className="plan-price"><span className="plan-fig">$32.50</span><small>/month</small></p>
                    <p className="plan-when">billed $390 yearly</p>
                  </div>
                  <div hidden={yearly}>
                    <p className="plan-price"><span className="plan-fig">$39</span><small>/month</small></p>
                  </div>
                  <p className="plan-body" hidden={!yearly}>{inline(studioYearly?.body ?? "")}</p>
                  <p className="plan-body" hidden={yearly}>{inline(studioMonthly?.body ?? "")}</p>
                  <a className="btn-secondary plan-ask" href="/contact/">{strings.planAsk}</a>
                </article>
              </div>

              <p className="lead plans-foot">{inline(plans?.body ?? "")}</p>
            </section>
          </div>
        </section>

        {comparison?.table ? (
          <Section id={comparison.id} title={comparison.title} lead={inline(comparison.body)}>
            <div className="ss-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    {comparison.table.columns.map((column) => (
                      <th key={column} scope="col">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparison.table.rows.map((row) => (
                    <tr key={row.cells.join("|")}>
                      {row.cells.map((cell, index) => (
                        <td key={index} className={index === 2 ? "cmp-pro" : undefined}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        ) : null}

        {faqSection ? (
          <Section id={faqSection.id} title={faqSection.title} lead={inline(faqSection.body)} band>
            <Faq
              items={(faqSection.items ?? []).map((entry) => ({
                question: entry.title,
                answer: entry.body,
                key: entry.title,
              }))}
            />
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
