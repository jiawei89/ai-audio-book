"use client";

// The contact page: the form is the first thing the eye lands on — name,
// reply address, message, one submit. Guidance sits under it, the
// not-handled card to the side. The form posts to the site's own Worker,
// which stores the message in its database and the status line says
// whether it was stored.

import { useState } from "react";
import type { FormEvent } from "react";
import { inline } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

type Status = "idle" | "sending" | "ok" | "error" | "invalid";

export default function ContactPage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  const [whatToWrite, whatToInclude, notHandled] = content.sections;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    if (!name.trim() || !validEmail || message.trim().length < 20) {
      setStatus("invalid");
      return;
    }
    setStatus("sending");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), message: message.trim() }),
      });
      if (response.ok) {
        setStatus("ok");
        setName("");
        setEmail("");
        setMessage("");
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  const statusLine =
    status === "ok"
      ? strings.contactSuccess
      : status === "error"
        ? strings.contactError
        : status === "invalid"
          ? strings.contactInvalid
          : strings.contactPrivacyNote;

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
            </div>

            <div className="duo contact-duo">
              <div>
                <form className="contact-card" data-shipsite-contact onSubmit={submit} noValidate>
                  <div className="field">
                    <label htmlFor="contact-name">{strings.contactNameLabel}</label>
                    <input
                      id="contact-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder={strings.contactNamePlaceholder}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="contact-email">{strings.contactEmailLabel}</label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="contact-message">{strings.contactMessageLabel}</label>
                    <textarea
                      id="contact-message"
                      name="message"
                      className="contact-msg"
                      required
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      placeholder={strings.contactMessagePlaceholder}
                    />
                  </div>
                  <div className="contact-actions">
                    <button
                      className="btn-primary"
                      type="submit"
                      disabled={status === "sending"}
                      aria-busy={status === "sending"}
                    >
                      {status === "sending" ? strings.contactSending : strings.contactSubmit}
                    </button>
                    <p
                      className="form-status"
                      data-shipsite-status
                      role="status"
                      aria-live="polite"
                      data-status={status === "ok" ? "ok" : status === "error" || status === "invalid" ? "error" : undefined}
                    >
                      {statusLine}
                    </p>
                  </div>
                </form>

                <section id={whatToWrite?.id} aria-labelledby="what-to-write-title">
                  <h2 id="what-to-write-title">{whatToWrite?.title}</h2>
                  <p className="lead">{inline(whatToWrite?.body ?? "")}</p>
                  <ul className="plain-list">
                    {(whatToWrite?.items ?? []).map((item) => (
                      <li key={item.title}>
                        <strong>{item.title}</strong> — {inline(item.body)}
                      </li>
                    ))}
                  </ul>
                </section>

                <section id={whatToInclude?.id} aria-labelledby="what-to-include-title">
                  <h2 id="what-to-include-title">{whatToInclude?.title}</h2>
                  <p className="lead">{inline(whatToInclude?.body ?? "")}</p>
                </section>
              </div>

              <aside className="contact-aside" id={notHandled?.id} aria-labelledby="not-handled-title">
                <div className="note-card">
                  <h2 id="not-handled-title">{notHandled?.title}</h2>
                  <p>{inline(notHandled?.body ?? "")}</p>
                </div>
              </aside>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
