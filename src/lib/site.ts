import type { PublicPage, ShopSettings } from "@/api/types";

export type NavItem = { href: string; label: string };
export type Social = { name: "Telegram" | "Instagram" | "TikTok"; href: string };

/** Header and mobile-menu links for published pages marked "show in menu". */
export function pageNavItems(pages: PublicPage[]): NavItem[] {
  return pages
    .filter((p) => p.showInNav)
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
