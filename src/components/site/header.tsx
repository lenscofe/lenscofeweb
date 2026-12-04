import Link from "next/link";
import { Wordmark } from "@/components/brand/glyph";
import type { NavItem } from "@/lib/site";
import { CartButton } from "./cart-button";
import { MobileMenu } from "./mobile-menu";

export const NAV = [
  { href: "/#beans", label: "Beans" },
  { href: "/#roast", label: "Compare roasts" },
  { href: "/#business", label: "Business" },
  { href: "/#telegram", label: "Telegram" },
  { href: "/#visit", label: "Visit" },
] as const;

export function SiteHeader({
  announcement,
  pages = [],
}: {
  announcement: string | null;
  /** Published custom pages shown after the fixed items. */
  pages?: NavItem[];
}) {
  const items: NavItem[] = [...NAV, ...pages];
  return (
    <>
      {announcement && (
        <div className="bg-accent text-ink px-4 py-2 text-center text-[13px] font-medium">
          {announcement}
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[rgba(22,22,23,0.8)] backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex min-h-12 max-w-[1024px] items-center justify-between gap-3 px-[max(1rem,env(safe-area-inset-left))] text-xs md:px-[max(1.5rem,env(safe-area-inset-left))]">
          <Link href="/" aria-label="LENS home" className="text-mist flex h-11 items-center pr-2">
            <Wordmark className="text-[15px]" />
          </Link>
          <nav aria-label="Main" className="hidden gap-6 md:flex lg:gap-8">
            {items.map((item) => (
              <Link
                key={item.href}
                // Page links are content-managed strings, so typed routes can't check them.
                href={item.href as never}
                className="text-silver transition-colors hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center">
            <CartButton />
            <MobileMenu items={items} />
          </div>
        </div>
      </header>
    </>
  );
}
