"use client";

// The site's shared chrome: the header (brand, one short nav row, the tool
// call-to-action, a phone drawer) and the footer (brand note, link groups,
// the platform footer line). Every page renders both around its <main>.
// All words come from props: nav/footer labels from the site config, every
// other visible or announced word from lib/ui-strings via `strings`.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { SiteConfig } from "@/lib/site-config";
import type { UiStrings } from "@/lib/ui-strings";
import { SiteEvents } from "@/components/SiteEvents";
import { SiteAnalytics } from "@/components/site/SiteAnalytics";

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        d="M4 7.5c4-2.2 8-2.2 12 0 4-2.2 8-2.2 12 0V25c-4-2.2-8-2.2-12 0-4-2.2-8-2.2-12 0Z"
        fill="var(--surface)"
        stroke="var(--accent)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M16 7.5V25" stroke="var(--accent)" strokeWidth="1.4" />
      <path d="M11.5 14v4M16 12.2v7.6M20.5 14v4" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function isCurrent(pathname: string, href: string): boolean {
  const target = href.split("#")[0] || "/";
  if (target === "/") return pathname === "/";
  return pathname === target || pathname.startsWith(target.replace(/\/$/, "") + "/");
}

export function SiteHeader({ config, strings, currentPath }: { config: SiteConfig; strings: UiStrings; currentPath?: string }) {
  const navPath = usePathname();
  const pathname = currentPath ?? navPath ?? "/";
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link href="/" className="brand" aria-label={config.brandName}>
          {config.brandLogo ? (
            <img className="brand-logo" src={config.brandLogo} alt="" width={30} height={30} />
          ) : (
            <BrandMark />
          )}
          <span>{config.brandName}</span>
        </Link>
        <nav className="nav-links" aria-label={config.brandName}>
          {config.nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={isCurrent(pathname, item.href) ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
        <span className="header-spacer" />
        <Link href="/#tool" className="btn-secondary header-cta">
          {strings.headerCta}
        </Link>
        <button
          type="button"
          className="menu-btn"
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={open ? strings.menuClose : strings.menuOpen}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
      </div>
      {open ? (
        <nav id="site-menu" className="drawer" aria-label={config.brandName}>
          {config.nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={isCurrent(pathname, item.href) ? "page" : undefined} onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ))}
          <Link href="/#tool" onClick={() => setOpen(false)}>
            {strings.headerCta}
          </Link>
        </nav>
      ) : null}
    </header>
  );
}

export function SiteFooter({ config, strings }: { config: SiteConfig; strings: UiStrings }) {
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link href="/" className="brand" aria-label={config.brandName}>
              <BrandMark />
              <span>{config.brandName}</span>
            </Link>
            <p>{config.footerNote}</p>
          </div>
          {(config.footerGroups ?? []).map((group) => (
            <nav className="footer-col" key={group.title} aria-label={group.title}>
              <h3>{group.title}</h3>
              {group.links.map((link) => (
                <Link key={link.href} href={link.href}>
                  {link.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} {config.brandName}</span>
          <a href="https://shipsite.ai/" rel="noopener noreferrer">{strings.footerShipsite}</a>
        </div>
        <SiteEvents />
        <SiteAnalytics />
      </div>
    </footer>
  );
}
