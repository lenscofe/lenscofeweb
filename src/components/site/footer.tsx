import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicPage, ShopSettings } from "@/api/types";
import { Wordmark } from "@/components/brand/glyph";
import { buttonClasses } from "@/components/ui/button";
import { publicEnv } from "@/env";
import { socialLinks, type Social } from "@/lib/site";
import { OpenNow } from "./open-now";

const LINK = "hover:text-mist inline-flex min-h-9 items-center transition-colors";

/** Internal links use next/link; full https:// links open as normal anchors. */
function FooterLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} rel="noopener" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href as never} className={className}>
      {children}
    </Link>
  );
}

/** Where the footer's big button goes: the staff-set link, else the Telegram Mini App, else the Telegram chat. */
function ctaHref(settings: ShopSettings): string | null {
  if (settings.footer.buttonHref) return settings.footer.buttonHref;
  if (publicEnv.telegramBotUsername)
    return `https://t.me/${publicEnv.telegramBotUsername}?startapp`;
  const user = settings.telegramUsername.trim().replace(/^@/, "");
  return user ? `https://t.me/${user}` : null;
}

/**
 * The site footer. Its text, button, link columns and switches come from shop settings
 * (admin → Website → Footer); address, hours, phone and socials come from Shop info.
 */
export function SiteFooter({
  settings,
  pages = [],
}: {
  settings: ShopSettings;
  pages?: PublicPage[];
}) {
  const f = settings.footer;
  const socials = f.showSocials ? socialLinks(settings) : [];
  const href = f.buttonLabel ? ctaHref(settings) : null;
  const columns = f.columns.filter((c) => c.links.length > 0);
  const aboutPages = f.showPages ? pages : [];
  const address = settings.address ? `${settings.address}, ${settings.city}` : settings.city;
  const hasLinks = columns.length + (aboutPages.length ? 1 : 0) + (socials.length ? 1 : 0) > 0;

  return (
    <footer className="bg-ink text-mist border-charcoal overflow-hidden border-t">
      <div className="container-lens pt-20 md:pt-28">
        <div className="border-charcoal grid gap-14 border-b pb-16 md:grid-cols-[1.5fr_1fr] md:gap-20 md:pb-20">
          <div className="min-w-0">
            {f.headline && (
              <h2 className="text-[clamp(36px,4.3vw,60px)] leading-[1.02] font-bold tracking-[-0.045em] whitespace-pre-line">
                {f.headline}
              </h2>
            )}
            {f.text && (
              <p className="text-ash mt-6 max-w-[480px] text-[17px] leading-relaxed">{f.text}</p>
            )}
            {href && (
              <FooterLink href={href} className={buttonClasses("accent", "lg", "mt-9")}>
                {f.buttonLabel} <span aria-hidden>→</span>
              </FooterLink>
            )}
          </div>

          <div className="flex flex-col gap-3 md:pt-3">
            <p className="eyebrow text-gold">Visit</p>
            {f.showOpenNow && settings.openingHours && <OpenNow hours={settings.openingHours} />}
            <address className="text-ash flex flex-col gap-1 text-[17px] leading-relaxed not-italic">
              {address && <span className="text-mist">{address}</span>}
              {settings.openingHours && <span>{settings.openingHours}</span>}
              {settings.phone && (
                <a
                  href={`tel:${settings.phone.replace(/\s/g, "")}`}
                  className="hover:text-mist w-fit transition-colors"
                >
                  {settings.phone}
                </a>
              )}
            </address>
            {settings.mapUrl && (
              <a
                href={settings.mapUrl}
                rel="noopener"
                className="text-accent w-fit text-[17px] hover:underline"
              >
                Get directions <span aria-hidden>›</span>
              </a>
            )}
          </div>
        </div>

        {hasLinks && (
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-14 text-[15px] md:grid-cols-4">
            {columns.map((col, i) => (
              <FooterColumn key={`${col.title}-${i}`} title={col.title}>
                {col.links.map((l, j) => (
                  <li key={`${l.href}-${j}`}>
                    <FooterLink href={l.href} className={LINK}>
                      {l.label}
                    </FooterLink>
                  </li>
                ))}
              </FooterColumn>
            ))}
            {aboutPages.length > 0 && (
              <FooterColumn title="About">
                {aboutPages.map((page) => (
                  <li key={page.slug}>
                    <Link href={`/${page.slug}` as never} className={LINK}>
                      {page.title}
                    </Link>
                  </li>
                ))}
              </FooterColumn>
            )}
            {socials.length > 0 && (
              <FooterColumn title="Follow">
                {socials.map((s) => (
                  <li key={s.name}>
                    <a href={s.href} rel="noopener" className={`${LINK} gap-2.5`}>
                      <SocialIcon name={s.name} />
                      {s.name}
                    </a>
                  </li>
                ))}
              </FooterColumn>
            )}
          </div>
        )}
      </div>

      {f.bigWordmark && (
        <div className="container-lens pb-6 md:pb-8" aria-hidden>
          <Wordmark className="text-gold text-[min(24.5vw,328px)] select-none" />
        </div>
      )}

      <div className="border-charcoal border-t">
        <div className="container-lens flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[13px] text-[#86868b]">
          <span>
            © {new Date().getFullYear()} {settings.shopName}
            {f.note && <> · {f.note}</>}
          </span>
          <a
            href="#main"
            className="hover:text-mist inline-flex min-h-9 items-center gap-1.5 transition-colors"
          >
            Back to top <span aria-hidden>↑</span>
          </a>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title}>
      <h2 className="text-[13px] font-semibold tracking-[0.12em] text-[#86868b] uppercase">
        {title}
      </h2>
      <ul className="mt-3 flex flex-col">{children}</ul>
    </nav>
  );
}

function SocialIcon({ name }: { name: Social["name"] }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {name === "Telegram" && (
        <>
          <path d="M21.5 4.5 2.5 11.8l6.2 2.1 2.4 6.6 3.4-4.1 5.3 3.9z" />
          <path d="m8.7 13.9 9.3-6.7" />
        </>
      )}
      {name === "Instagram" && (
        <>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" />
        </>
      )}
      {name === "TikTok" && (
        <>
          <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" />
          <path d="M14 3c.5 2.6 2.4 4.4 5 4.6" />
        </>
      )}
    </svg>
  );
}
