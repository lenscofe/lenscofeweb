import Link from "next/link";
import { Glyph } from "@/components/brand/glyph";
import { CartButton } from "./cart-button";
import { MobileMenu } from "./mobile-menu";

export const NAV = [
  { href: "/#beans", label: "Beans" },
  { href: "/#roast", label: "Compare roasts" },
  { href: "/#business", label: "Business" },
  { href: "/#telegram", label: "Telegram" },
  { href: "/#visit", label: "Visit" },
] as const;

export function SiteHeader({ announcement }: { announcement: string | null }) {
  return (
    <>
      {announcement && (
        <div className="bg-accent text-ink px-4 py-2 text-center text-[13px] font-medium">
          {announcement}
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[rgba(22,22,23,0.8)] backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex min-h-12 max-w-[1024px] items-center justify-between gap-3 px-4 text-xs md:px-6">
          <Link href="/" aria-label="LENS home" className="text-mist flex size-11 items-center">
            <Glyph className="h-5 w-[18px]" />
          </Link>
          <nav aria-label="Main" className="hidden gap-8 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-silver transition-colors hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center">
            <CartButton />
            <MobileMenu items={NAV} />
          </div>
        </div>
      </header>
    </>
  );
}
