"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatEtb } from "@/lib/money";
import type { ViewerPose } from "./bag-viewer";
import { washStyle } from "./hooks";
import { mixHex, washFor } from "./palette";
import { StoryLoader } from "./story-loader";
import { FlatBag, type StoryStageCoffee } from "./story-stage";
import { useBags3D } from "./use-bags-3d";

export const ROAST_STORY = [
  {
    roast: "light",
    name: "Light",
    note: "For pour-over and filter. The most origin character in the cup.",
    facts: [
      ["Acidity", "Bright"],
      ["Flavour", "Floral"],
      ["Best for", "Filter"],
    ],
  },
  {
    roast: "medium",
    name: "Medium",
    note: "The all-rounder. Sweet and balanced, from French press to moka pot.",
    facts: [
      ["Acidity", "Balanced"],
      ["Flavour", "Sweet"],
      ["Best for", "Any brewer"],
    ],
  },
  {
    roast: "dark",
    name: "Dark",
    note: "Built for espresso and milk drinks. Rich, bold and heavy-bodied.",
    facts: [
      ["Acidity", "Low"],
      ["Flavour", "Chocolatey"],
      ["Best for", "Espresso"],
    ],
  },
] as const;

/** How far one roast scrolls before the next, in screens. */
const STEP = 0.9;

const clean = (s: string) => s.trim().replace(/\.+$/, "");
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * /roasts: the story's stage, told by roast. One pinned screen; scrolling (or the switch at the
 * top) goes from light to medium to dark, and the room, the huge word and the bags change with
 * it. Each roast shows the coffees really sold in it.
 */
export function RoastStory({ title, coffees }: { title: string; coffees: StoryStageCoffee[] }) {
  // Only roasts on sale have a chapter.
  const chapters = ROAST_STORY.map((r) => ({
    ...r,
    coffees: coffees.filter((c) => c.roast === r.roast),
  })).filter((r) => r.coffees.length > 0);
  const n = chapters.length;

  const trackRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  /** The empty part of the screen where the bags stand (its place and size are measured). */
  const slotRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  /** Where the bags are between the roasts, following the scroll. */
  const at = useRef(0);

  /** Which roast the scroll is at, as a fraction while passing between two. */
  const scrolled = () => {
    const track = trackRef.current;
    const frame = frameRef.current;
    if (!track || !frame || n < 2) return 0;
    const step = (track.offsetHeight - frame.offsetHeight) / (n - 1);
    const past = frame.getBoundingClientRect().top - track.getBoundingClientRect().top;
    return Math.min(n - 1, Math.max(0, past / Math.max(1, step)));
  };

  const { ready, progress, still, kick, reduced } = useBags3D(
    hostRef,
    coffees,
    ({ height: h, width: w, dt, time, calm, phone, pointer }) => {
      const s = scrolled();
      // Rest on each roast; change over in the middle of the way to the next.
      const target = Math.floor(s) + smooth(0.25, 0.75, s - Math.floor(s));
      at.current += (target - at.current) * (calm ? 1 : 1 - Math.exp(-dt * 9));
      const frame = frameRef.current?.getBoundingClientRect();
      const slot = slotRef.current?.getBoundingClientRect();
      if (!frame || !slot) return coffees.map(() => null);
      const cx = slot.left - frame.left + slot.width / 2 - w / 2;
      const cy = h / 2 - (slot.top - frame.top + slot.height / 2);
      return coffees.map((c): ViewerPose | null => {
        const k = chapters.findIndex((r) => r.roast === c.roast);
        if (k < 0) return null;
        const d = k - at.current;
        if (Math.abs(d) >= 0.999) return null;
        const group = chapters[k].coffees;
        const m = group.length;
        const j = group.indexOf(c);
        // A bag is about 0.62 as wide as it is tall; several stand shoulder to shoulder.
        const spread = m > 1 ? Math.min(0.54, 1.3 / (m - 1)) : 0;
        const size = Math.min(
          slot.height * (phone ? 0.94 : 0.8),
          (slot.width * 0.94) / (0.68 + spread * (m - 1)),
        );
        // (A small phone on its side: no room for a bag worth looking at.)
        if (size < 90) return null;
        const side = j - (m - 1) / 2;
        const sway = calm ? 0 : Math.sin(time / 1.6 + j * 1.7) * 0.05;
        return {
          // Computers: up from below, the way the page scrolls. Phones: across, clear of the text.
          x: cx + side * spread * size + (phone ? d * w : 0),
          y: cy + (phone ? 0 : -d * h) - Math.abs(side) * size * 0.02,
          z: -j * 90,
          size,
          rx: 0.05 - pointer.y * 0.04,
          ry: -0.3 + side * 0.24 + sway + pointer.x * 0.12 + d * 1.4,
          rz: 0.02 - side * 0.02,
        };
      });
    },
  );

  useEffect(() => {
    const onScroll = () => {
      setActive(Math.round(scrolled()));
      kick();
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
    // `scrolled` reads only refs and the (fixed) number of roasts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kick]);

  const goTo = (k: number) => {
    const track = trackRef.current;
    const frame = frameRef.current;
    if (!track || !frame) return;
    const step = n > 1 ? (track.offsetHeight - frame.offsetHeight) / (n - 1) : 0;
    // The frame sticks below the header: that much less to scroll.
    const top = track.getBoundingClientRect().top + window.scrollY;
    const stuckAt = parseFloat(getComputedStyle(frame).top) || 0;
    window.scrollTo({ top: top - stuckAt + k * step, behavior: reduced ? "instant" : "smooth" });
  };

  const washes = chapters.map((r) => {
    const w = washFor(r.coffees[0].bagColor);
    // Dark bags are all browns: the dark roast's room is turned down, so it isn't medium's again.
    return r.roast === "dark" ? { ...w, centre: mixHex(w.centre, w.edge, 0.5) } : w;
  });
  const wash = washes[Math.min(active, n - 1)];
  const ink = wash.darkInk ? "#1d1d1f" : "#ffffff";
  const vars = {
    "--ink": ink,
    "--soft": wash.darkInk ? "rgb(29 29 31 / 0.66)" : "rgb(255 255 255 / 0.76)",
    "--paper": wash.darkInk ? "#ffffff" : "#1d1d1f",
  } as CSSProperties;

  return (
    <section
      ref={trackRef}
      aria-labelledby="roasts-title"
      style={{
        height: `calc((100svh - 3rem) + ${(n - 1) * STEP} * 100svh)`,
        background: wash.edge,
      }}
      className="relative"
    >
      <div
        ref={frameRef}
        style={vars}
        className="sticky top-12 h-[calc(100svh-3rem)] overflow-hidden text-(--ink) transition-colors duration-700"
      >
        {washes.map((w, i) => (
          <div
            key={chapters[i].roast}
            aria-hidden
            className="absolute inset-0 transition-opacity duration-700"
            style={{ ...washStyle(w), opacity: i <= active ? 1 : 0 }}
          />
        ))}
        {/* The roast, huge and faint behind the bags. */}
        {chapters.map((r, i) => (
          <p
            key={r.roast}
            aria-hidden
            data-active={i === active}
            className="story-step story-giant pointer-events-none absolute top-1/2 left-1/2 text-[clamp(110px,min(27vw,60svh),480px)] leading-[0.8] font-extrabold tracking-[-0.07em] whitespace-nowrap"
          >
            {r.name}
          </p>
        ))}
        <div aria-hidden className="story-grain pointer-events-none absolute inset-0" />
        {!still && (
          <div
            ref={hostRef}
            aria-hidden
            data-ready={ready}
            className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
          />
        )}

        <div className="container-lens absolute inset-0 flex flex-col pt-6 pb-6 md:grid md:grid-cols-2 md:items-center md:gap-10 md:py-4 [@media(max-height:480px)]:py-2">
          <div>
            <h1
              id="roasts-title"
              className="text-[15px] font-medium text-(--soft) md:text-[17px] [@media(max-height:480px)]:text-[13px]"
            >
              {title}
            </h1>
            {n > 1 && (
              <div
                role="group"
                aria-label="Roast"
                className="mt-3 inline-flex gap-1 rounded-full bg-current/10 p-1 [@media(max-height:480px)]:mt-1.5"
              >
                {chapters.map((r, i) => (
                  <button
                    key={r.roast}
                    type="button"
                    aria-pressed={i === active}
                    onClick={() => goTo(i)}
                    className={`min-h-10 rounded-full px-5 text-[15px] font-medium transition-colors ${i === active ? "bg-(--ink) text-(--paper)" : "hover:bg-current/10"}`}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-5 grid md:mt-[min(2.5rem,4svh)] [@media(max-height:480px)]:mt-2">
              {chapters.map((r, i) => (
                <div
                  key={r.roast}
                  data-active={i === active}
                  className="story-step [grid-area:1/1]"
                >
                  <h2 className="text-[clamp(52px,min(11vw,19svh),176px)] leading-[0.84] font-extrabold tracking-[-0.065em] max-md:text-[clamp(52px,min(16vw,12svh),110px)]">
                    {r.name}
                  </h2>
                  <p className="mt-4 max-w-[34ch] text-[clamp(17px,min(1.7vw,3svh),24px)] leading-snug font-medium tracking-[-0.01em] md:mt-[min(2.25rem,4svh)] [@media(max-height:480px)]:max-w-none [@media(max-height:480px)]:text-[15px]">
                    {r.note}
                  </p>
                  <dl className="mt-4 flex gap-x-6 md:mt-[min(2rem,3svh)] md:gap-x-10 [@media(max-height:480px)]:hidden">
                    {r.facts.map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-[13px] text-(--soft)">{label}</dt>
                        <dd className="mt-0.5 text-[17px] font-bold tracking-[-0.02em] md:text-[22px]">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <ul className="mt-5 flex gap-2 max-md:-mr-5 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:pr-5 md:mt-[min(2.25rem,3.5svh)] md:flex-wrap">
                    {r.coffees.map((c) => (
                      <li key={c.slug}>
                        <Link
                          href={`/beans/${c.slug}`}
                          className="inline-flex min-h-11 items-center rounded-full bg-(--ink) px-5 text-[15px] font-medium text-(--paper) transition-opacity hover:opacity-85"
                        >
                          {clean(c.name)}
                          {c.fromPriceCents !== null && (
                            <span className="ml-2 opacity-70">{formatEtb(c.fromPriceCents)}</span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <div ref={slotRef} className="relative min-h-0 flex-1 md:h-full">
            {still ? (
              chapters.map((r, i) => (
                <div
                  key={r.roast}
                  data-active={i === active}
                  className="story-step [container-type:size] absolute inset-0 flex items-center justify-center gap-4"
                >
                  {r.coffees.slice(0, 2).map((c) => (
                    <div key={c.slug} className="w-[min(46cqw,56cqh,300px)]">
                      <FlatBag
                        name={c.name}
                        words={c.product.details.bag}
                        bagColor={c.bagColor}
                        roastLabel={c.roastLabel}
                      />
                    </div>
                  ))}
                </div>
              ))
            ) : (
              <StoryLoader ready={ready} progress={progress} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
