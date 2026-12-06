"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Lines the first card up with the page's content column, like the rest of the site. */
const EDGE = "px-5 md:px-[max(2rem,calc((100vw_-_1240px)/2_+_2rem))]";
const SNAP_EDGE = "scroll-px-5 md:scroll-px-[max(2rem,calc((100vw_-_1240px)/2_+_2rem))]";

/**
 * A horizontal row of cards that scrolls sideways (swipe, trackpad or the arrow buttons) and snaps
 * to each card, with the next card peeking in from the edge. Cards are passed as children (<li>).
 */
export function ProductCarousel({ label, children }: { label: string; children: ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  function go(direction: -1 | 1) {
    if (direction === -1 ? edges.start : edges.end) return;
    const el = track.current;
    const card = el?.querySelector("li");
    if (!el || !card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: direction * (card.getBoundingClientRect().width + gap),
      behavior: reduce ? "auto" : "smooth",
    });
  }

  const button =
    "bg-silver/60 text-graphite hover:bg-silver flex size-11 items-center justify-center rounded-full transition-colors aria-disabled:cursor-default aria-disabled:opacity-35";

  return (
    <div>
      <ul
        ref={track}
        onScroll={measure}
        aria-label={label}
        className={cn(
          "flex snap-x snap-mandatory [scrollbar-width:none] gap-4 overflow-x-auto overscroll-x-contain pb-2 md:gap-5 [&::-webkit-scrollbar]:hidden",
          EDGE,
          SNAP_EDGE,
        )}
      >
        {children}
      </ul>
      <div className={cn("mt-5 hidden justify-end gap-3 md:flex", EDGE)}>
        <button
          type="button"
          className={button}
          onClick={() => go(-1)}
          aria-disabled={edges.start}
          aria-label="Previous coffees"
        >
          <Chevron flip />
        </button>
        <button
          type="button"
          className={button}
          onClick={() => go(1)}
          aria-disabled={edges.end}
          aria-label="More coffees"
        >
          <Chevron />
        </button>
      </div>
    </div>
  );
}

function Chevron({ flip }: { flip?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={flip ? "rotate-180" : undefined}
    >
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}
