import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicPage, ShopSettings } from "@/api/types";
import { Wordmark } from "@/components/brand/glyph";
import { socialLinks, type Social } from "@/lib/site";

const SHOP = [
  { href: "/#beans", label: "Beans" },
  { href: "/#roast", label: "Compare roasts" },
  { href: "/#business", label: "Business" },
  { href: "/#visit", label: "Visit" },
  { href: "/bag", label: "Your bag" },
] as const;

const LINK = "hover:text-graphite inline-flex min-h-8 items-center transition-colors";

export function SiteFooter({
  settings,
  pages = [],
}: {
  settings: ShopSettings;
  pages?: PublicPage[];
}) {
  const socials = socialLinks(settings);
  return (
    <footer className="border-silver bg-mist text-fog border-t">
      <div className="mx-auto max-w-[1024px] px-[max(1.25rem,env(safe-area-inset-left))] pt-12 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-xs md:px-[max(1.5rem,env(safe-area-inset-left))]">
        <div className="border-silver grid grid-cols-2 gap-x-6 gap-y-9 border-b pb-10 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" aria-label="LENS home" className="text-graphite inline-flex">
              <Wordmark className="text-[15px]" />
            </Link>
            <p className="mt-3 max-w-[260px] leading-relaxed">
              Whole-bean Ethiopian coffee, roasted in {settings.city || "Addis Ababa"}. Whole beans
              only. Never pre-ground.
            </p>
          </div>

          <FooterColumn title="Shop">
            {SHOP.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={LINK}>
                  {item.label}
                </Link>
              </li>
            ))}
          </FooterColumn>

          {pages.length > 0 && (
            <FooterColumn title="About">
              {pages.map((page) => (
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
                  <a href={s.href} rel="noopener" className={`${LINK} gap-2`}>
                    <SocialIcon name={s.name} />
                    {s.name}
                  </a>
                </li>
              ))}
            </FooterColumn>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-5">
          <span>© {settings.shopName}. Roasted in Ethiopia.</span>
          {(settings.address || settings.openingHours) && (
            <span>
              {[settings.address && `${settings.address}, ${settings.city}`, settings.openingHours]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title}>
      <h2 className="text-graphite text-xs font-semibold">{title}</h2>
      <ul className="mt-2 flex flex-col">{children}</ul>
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
