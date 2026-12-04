"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";

export function CartButton() {
  const { count } = useCart();
  return (
    <Link
      href="/bag"
      aria-label={count ? `Bag, ${count} items` : "Bag"}
      className="text-silver relative flex size-11 items-center justify-center hover:text-white"
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden
      >
        <path d="M5 8h14l-1 13H6L5 8z" />
        <path d="M9 8a3 3 0 0 1 6 0" />
      </svg>
      {count > 0 && (
        <span className="bg-accent text-ink absolute top-1.5 right-1 flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold">
          {count}
        </span>
      )}
    </Link>
  );
}
