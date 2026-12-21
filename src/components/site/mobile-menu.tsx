"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { Wordmark } from "@/components/brand/glyph";

/**
 * Full-screen menu for small screens. Rendered into <body>: the header's backdrop blur would
 * otherwise become the containing block for this fixed layer and squash it to the header's height.
 */
export function MobileMenu({ items }: { items: readonly { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = openButton.current;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onResize = () => window.matchMedia("(min-width: 768px)").matches && setOpen(false);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      opener?.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        ref={openButton}
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen(true)}
        className="text-silver flex size-11 items-center justify-center"
      >
        <MenuIcon open={false} />
      </button>
      {open &&
        createPortal(
          <div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-black/95 backdrop-blur-xl backdrop-saturate-150 md:hidden"
          >
            <div className="flex min-h-12 items-center justify-between border-b border-white/8 px-4">
              <Link
                href="/"
                aria-label="LENS home"
                onClick={() => setOpen(false)}
                className="text-mist flex h-11 items-center pr-2"
              >
                <Wordmark className="text-[15px]" />
              </Link>
              <button
                ref={closeButton}
                type="button"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="text-silver flex size-11 items-center justify-center"
              >
                <MenuIcon open />
              </button>
            </div>
            <nav aria-label="Mobile" className="flex flex-col px-8 pt-6 pb-10">
              {items.map((item) =>
                // Section anchors and other sites are plain links; pages use client navigation.
                item.href.includes("#") || item.href.startsWith("https://") ? (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={ITEM}
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href as never}
                    onClick={() => setOpen(false)}
                    className={ITEM}
                  >
                    {item.label}
                  </Link>
                ),
              )}
            </nav>
          </div>,
          document.body,
        )}
    </div>
  );
}

const ITEM =
  "text-mist border-b border-white/8 py-4 text-[26px] font-semibold tracking-tight transition-colors hover:text-white";

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden
    >
      {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 9h16M4 15h16" />}
    </svg>
  );
}
