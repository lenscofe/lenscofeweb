import type { PublicPage, ShopSettings } from "@/api/types";

export type NavItem = { href: string; label: string };
export type Social = { name: "Telegram" | "Instagram" | "TikTok"; href: string };

/** The footer's address block: on every page, so "Visit" always has somewhere to go. */
export const VISIT_ID = "visit-us";

/** The shop's Telegram: the Mini App when its bot is set, else the chat. Null when neither is. */
export function telegramHref(
  settings: Pick<ShopSettings, "telegramUsername">,
  botUsername: string | undefined,
): string | null {
  if (botUsername) return `https://t.me/${botUsername}?startapp`;
  const user = settings.telegramUsername.trim().replace(/^@/, "");
  return user ? `https://t.me/${user}` : null;
}

/**
 * The menu's fixed links. Each leads somewhere that is always there: staff choose which sections
 * the homepage shows, so a link into one of them (/#roast) does nothing once it is hidden.
 */
export function mainNav(telegram: string | null): NavItem[] {
  return [
    { href: "/beans", label: "Beans" },
    { href: "/roasts", label: "Compare roasts" },
    { href: "/business", label: "Business" },
    ...(telegram ? [{ href: telegram, label: "Telegram" }] : []),
    { href: `#${VISIT_ID}`, label: "Visit" },
  ];
}

const SECTION_HREFS: Record<string, string> = {
  beans: "/beans",
  roast: "/roasts",
  business: "/business",
  visit: `#${VISIT_ID}`,
};

/** A link into one of the homepage's built-in sections, sent where its menu link goes (see
 * mainNav). Every other link is left as staff wrote it. */
export function liveHref(href: string, telegram: string | null): string {
  const id = /^\/?#([a-z]+)$/.exec(href)?.[1];
  if (!id) return href;
  if (id === "telegram") return telegram ?? href;
  return Object.hasOwn(SECTION_HREFS, id) ? SECTION_HREFS[id] : href;
}

/** Header and mobile-menu links for published pages marked "show in menu" (the built-in pages
 * are in the menu already). */
export function pageNavItems(pages: PublicPage[]): NavItem[] {
  return pages
    .filter((p) => p.showInNav && p.slug !== "roasts" && p.slug !== "business")
    .map((p) => ({ href: `/${p.slug}`, label: p.navLabel.trim() || p.title }));
}

/** Social profiles that are set in shop settings. Usernames may be entered with a leading @. */
export function socialLinks(
  settings: Pick<ShopSettings, "telegramUsername" | "instagramUsername" | "tiktokUsername">,
): Social[] {
  const clean = (u: string) => u.trim().replace(/^@/, "");
  const telegram = clean(settings.telegramUsername);
  const instagram = clean(settings.instagramUsername);
  const tiktok = clean(settings.tiktokUsername);
  const links: Social[] = [];
  if (telegram) links.push({ name: "Telegram", href: `https://t.me/${telegram}` });
  if (instagram) links.push({ name: "Instagram", href: `https://instagram.com/${instagram}` });
  if (tiktok) links.push({ name: "TikTok", href: `https://www.tiktok.com/@${tiktok}` });
  return links;
}
