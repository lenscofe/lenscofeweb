"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { ProductDetails } from "@/api/types";
import { BuyPanel } from "@/components/site/buy-panel";
import { formatEtb } from "@/lib/money";
import type { FlavourScale } from "@/lib/product";
import type { BagViewer, ViewerPose } from "./bag-viewer";
import { bagInfoFor } from "./coffee-data";
import { useMedia, useWebgl, washStyle } from "./hooks";
import { washFor } from "./palette";
import { trackPage3D } from "./page-ready";
import { StoryLoader } from "./story-loader";
import { FlatBag, type StoryStageCoffee } from "./story-stage";

const clean = (s: string) => s.trim().replace(/\.+$/, "");
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Where the bag rests for each section: the front for buying, its back for the origin (the
 * facts are printed there), a side for the taste, the front up close for brewing, the other side
 * for the rest. ry only grows, so it always turns on the same way.
 */
const VIEWS = [
  { ry: -0.38, rx: 0.05, rz: 0.03, size: 0.78 },
  { ry: Math.PI - 0.45, rx: 0.08, rz: -0.03, size: 0.86 },
  { ry: Math.PI * 1.5 - 0.42, rx: 0.1, rz: 0.05, size: 0.8 },
  { ry: Math.PI * 2 + 0.3, rx: 0.04, rz: -0.04, size: 0.92 },
  { ry: Math.PI * 2.5 + 0.38, rx: 0.06, rz: 0.03, size: 0.8 },
];

export interface CoffeeDetailProps {
  coffee: StoryStageCoffee;
  /** Origin facts, label → value (region, altitude, producer…). */
  facts: [string, string][];
  storyHead: string;
  storyLast: string;
  description: string;
  scales: FlavourScale[];
  methods: string[];
  guide: ProductDetails["brewGuide"];
  gallery: ProductDetails["gallery"];
  related: StoryStageCoffee[];
  buyPanelId: string;
}

/**
 * A coffee's page: its colour room with its 3D bag on the left (it opens on arrival, then turns
 * to show a different side for each section) and everything about it on the right, buying
 * first. On a phone the bag stands at the top and the page reads below it.
 */
export function CoffeeDetail(props: CoffeeDetailProps) {
  const { coffee, facts, scales, methods, guide, gallery, related } = props;
  const phone = useMedia("(max-width: 767px)");
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const gl = useWebgl();
  const [failed, setFailed] = useState(false);
  const still = !gl || failed;
  const [ready, setReady] = useState(false);
  /** How far the 3D has got, 0…1 (the loading bean fills with it). */
  const [loadProgress, setLoadProgress] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  /** Where the visit's shared 3D canvas is put while this page shows (see shared-3d.ts). */
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const sectionsRef = useRef<HTMLDivElement>(null);
  const wash = washFor(coffee.bagColor);
  const ink = wash.darkInk ? "#1d1d1f" : "#ffffff";
  const soft = wash.darkInk ? "rgb(29 29 31 / 0.64)" : "rgb(255 255 255 / 0.74)";
  const paper = wash.darkInk ? "#ffffff" : "#1d1d1f";

  useEffect(() => {
    const host = canvasHostRef.current;
    const sections = sectionsRef.current;
    if (still || !host || !sections) return;
    let disposed = false;
    let viewer: BagViewer | null = null;
    let raf = 0;
    let onScreen = true;
    // Reduced motion: the bag is shown open and still, on its front; nothing turns or sways.
    const calm = reduced;
    let started = 0;
    const pointer = { x: 0, y: 0, in: false };
    let g = 0;
    let last = performance.now();

    const sectionIndex = () => {
      // Which section the middle of the screen is in, as a fraction while passing between.
      const mid = window.innerHeight * 0.5;
      const list = [...sections.querySelectorAll<HTMLElement>("[data-view]")];
      if (list.length === 0) return 0;
      for (let i = 0; i < list.length; i++) {
        const r = list[i].getBoundingClientRect();
        if (mid < r.bottom || i === list.length - 1) {
          const f = Math.min(1, Math.max(0, (mid - r.top) / Math.max(1, r.height)));
          // Rest in each section, turn on to the next near its end.
          return Math.min(list.length - 1, i + smooth(0.7, 1, f));
        }
      }
      return 0;
    };

    const kick = () => {
      if (!raf && viewer && onScreen && !disposed) raf = requestAnimationFrame(tick);
    };
    const tick = () => {
      raf = 0;
      if (!viewer) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!started) started = now;
      const w = viewer.width;
      const h = viewer.height;
      const target = phone || calm ? 0 : sectionIndex();
      g += (target - g) * (1 - Math.exp(-dt * 6));
      if (Math.abs(target - g) < 0.0005) g = target;
      const k0 = Math.min(VIEWS.length - 1, Math.floor(g));
      const k1 = Math.min(VIEWS.length - 1, k0 + 1);
      const t = g - Math.floor(g);
      const a = VIEWS[k0];
      const b = VIEWS[k1];
      const swing = Math.sin(Math.PI * t);
      const base = phone ? Math.min(h * 0.8, w * 1.05) : Math.min(h * 0.86, w * 0.5 * 1.7);
      const sway = calm ? 0 : Math.sin(now / 2500) * 0.05;
      const pose: ViewerPose = {
        x: 0,
        y: (phone ? -h * 0.02 : -h * 0.02) + swing * h * 0.02,
        z: 0,
        size: lerp(a.size, b.size, t) * base * (1 - swing * 0.06),
        rx: lerp(a.rx, b.rx, t),
        ry: lerp(a.ry, b.ry, t) + sway,
        rz: lerp(a.rz, b.rz, t),
      };
      // It opens once, as the page arrives (already open with reduced motion).
      const open = calm ? 1 : smooth(400, 2000, now - started);
      viewer.render({
        poses: [pose],
        open: [open],
        pointer: calm ? { x: 0, y: 0, in: false } : pointer,
      });
      // Keep drawing while it opens, turns or sways; with reduced motion only when asked.
      if (!calm || g !== target) kick();
    };

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      pointer.in = true;
    };
    // Scrolling turns the bag to the next section's side.
    const onScroll = () => kick();
    window.addEventListener("scroll", onScroll, { passive: true });
    const onLeave = (e: MouseEvent) => {
      if (!e.relatedTarget) pointer.in = false;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("mouseout", onLeave);
    const resizeObserver = new ResizeObserver(() => {
      viewer?.resize();
      kick();
    });
    resizeObserver.observe(host);
    // Off screen (the phone's bag scrolled away): stop drawing.
    const screenObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) kick();
    });
    screenObserver.observe(host);

    // The visit's shared 3D (one renderer for every page; see shared-3d.ts), once loaded.
    let shared: import("./shared-3d").Shared3D | null = null;
    let sharedApi: typeof import("./shared-3d") | null = null;
    /** What the view is built from (a parked view built from the same is taken back). */
    let viewKey = "";
    /**
     * Finish with the current view (kept, when `keep`, for coming back to the page), and give
     * the shared canvas back (it stays alive).
     */
    const teardown = (keep: boolean) => {
      if (viewer && keep && shared && sharedApi)
        sharedApi.parkScene(shared, "coffee", viewKey, viewer);
      else viewer?.dispose();
      viewer = null;
      if (shared && sharedApi) {
        shared.renderer.domElement.removeEventListener("webglcontextlost", onLost);
        sharedApi.detachCanvas(shared, host);
      }
    };
    // The browser took the WebGL context away: the shared 3D is rebuilt and this view with it,
    // at most twice, then the still version.
    let losses = 0;
    function onLost(e: Event) {
      e.preventDefault();
      attempt++;
      const lostEngine = shared;
      teardown(false);
      if (lostEngine) sharedApi?.resetShared(lostEngine);
      setReady(false);
      if (disposed) return;
      if (++losses <= 2) void load();
      else setFailed(true);
    }
    let attempt = 0;
    /** Builds still counted as getting ready (released when the page closes). */
    const untrack: (() => void)[] = [];
    const load = async () => {
      const mine = ++attempt;
      const stale = () => disposed || mine !== attempt;
      // The first visit's loading screen waits for this (see app-loader.tsx).
      const settled = trackPage3D();
      untrack.push(settled);
      const report = (p: number) => {
        if (!stale()) setLoadProgress((prev) => Math.max(prev, p));
      };
      setLoadProgress(0);
      try {
        const fontFamily = getComputedStyle(document.body).fontFamily;
        await Promise.all([
          document.fonts.ready,
          document.fonts.load(`800 188px ${fontFamily}`).catch(() => []),
        ]);
        report(0.06);
        const [{ createBagViewer }, api] = await Promise.all([
          import("./bag-viewer"),
          import("./shared-3d"),
        ]);
        sharedApi = api;
        report(0.15);
        if (stale()) return;
        const got = await api.getShared3D({
          bags: [bagInfoFor(coffee)],
          fontFamily,
          phone,
          onProgress: (p) => report(0.15 + p * 0.65),
        });
        if (stale()) return;
        const canvas = api.attachCanvas(got, host);
        canvas.addEventListener("webglcontextlost", onLost);
        shared = got;
        const bags = [bagInfoFor(coffee)];
        viewKey = JSON.stringify(["viewer", bags, phone]);
        // Back on a page seen before: its view is still built.
        const kept = api.takeScene<BagViewer>(got, "coffee", viewKey);
        if (kept) {
          kept.resize();
          viewer = kept;
          setReady(true);
          kick();
          return;
        }
        const built = await createBagViewer({
          shared: got,
          bags,
          phone,
          isStale: stale,
          onProgress: (p) => report(0.8 + p * 0.2),
        });
        if (stale()) {
          built.dispose();
          return;
        }
        // The context was lost while this was being built (before the page listened for it):
        // handled as any loss, so it is rebuilt rather than drawn black.
        if (got.lost) {
          built.dispose();
          onLost(new Event("webglcontextlost"));
          return;
        }
        viewer = built;
        setReady(true);
        kick();
      } catch {
        if (!stale()) setFailed(true);
      } finally {
        settled();
      }
    };
    void load();

    return () => {
      disposed = true;
      // Hidden (Next keeps the page alive to come back to): show the loader until it rebuilds.
      setReady(false);
      cancelAnimationFrame(raf);
      raf = 0;
      resizeObserver.disconnect();
      screenObserver.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseout", onLeave);
      for (const u of untrack) u();
      teardown(true);
    };
    // The coffee is fixed for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, phone, reduced]);

  const name = clean(coffee.name);
  return (
    <div
      style={
        { "--ink": ink, "--soft": soft, "--paper": paper, background: wash.edge } as CSSProperties
      }
      className="relative text-(--ink)"
    >
      {/* The room, and the bag: fixed beside the page on a computer, at the top on a phone. */}
      <div
        ref={stageRef}
        className="absolute inset-x-0 top-0 h-[62svh] md:sticky md:top-12 md:h-[calc(100svh-3rem)]"
      >
        <div aria-hidden className="absolute inset-0" style={washStyle(wash)} />
        <div aria-hidden className="story-grain pointer-events-none absolute inset-0" />
        <div className="absolute inset-0 md:right-1/2">
          {still ? (
            <div className="grid h-full place-items-center p-8">
              <FlatBag
                name={coffee.name}
                words={coffee.product.details.bag}
                bagColor={coffee.bagColor}
                roastLabel={coffee.roastLabel}
              />
            </div>
          ) : (
            <>
              <div
                ref={canvasHostRef}
                aria-hidden
                data-ready={ready}
                className={`relative h-full w-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
              />
              <StoryLoader ready={ready} progress={loadProgress} />
            </>
          )}
        </div>
      </div>

      <div ref={sectionsRef} className="relative pt-[62svh] md:-mt-[calc(100svh-3rem)] md:pt-0">
        <div className="container-lens md:grid md:grid-cols-2">
          <div aria-hidden className="hidden md:block" />
          <div className="flex flex-col pb-24 md:pb-32">
            {/* Buying. */}
            <Section view>
              <nav aria-label="Breadcrumb" className="text-[13px] text-(--soft)">
                <Link href="/beans" className="hover:text-(--ink)">
                  Beans
                </Link>
                <span aria-hidden className="px-2">
                  /
                </span>
                <span className="text-(--ink)">{name}</span>
              </nav>
              <p className="mt-8 text-[14px] font-medium text-(--soft)">
                {coffee.roastLabel}
                {coffee.product.process ? ` · ${coffee.product.process}` : ""}
              </p>
              <h1 className="mt-2 text-[clamp(56px,min(8vw,13svh),128px)] leading-[0.88] font-extrabold tracking-[-0.06em]">
                {name}.
              </h1>
              {coffee.notes.length > 0 && (
                <p className="mt-4 text-[21px] leading-snug font-medium">
                  {coffee.notes.join(". ")}.
                </p>
              )}
              <div
                id={props.buyPanelId}
                tabIndex={-1}
                role="region"
                aria-label="Buy"
                className="mt-10 scroll-mt-24 focus:outline-none"
              >
                <BuyPanel product={coffee.product} tone="wash" />
              </div>
            </Section>

            {/* Origin: the bag turns its back, where the facts are printed. */}
            <Section view title="Origin">
              <h2 className="text-[clamp(36px,4.6vw,64px)] leading-[0.95] font-extrabold tracking-[-0.05em]">
                {props.storyHead}
                {props.storyLast}
              </h2>
              {props.description && (
                <p className="mt-5 max-w-[46ch] text-[18px] leading-relaxed text-(--soft)">
                  {props.description}
                </p>
              )}
              {facts.length > 0 && (
                <dl className="mt-10 grid grid-cols-2 gap-x-8 border-t border-current/15">
                  {facts.map(([k, v]) => (
                    <div key={k} className="border-b border-current/15 py-5">
                      <dt className="text-[13px] text-(--soft)">{k}</dt>
                      <dd className="mt-1 text-[22px] font-bold tracking-[-0.02em]">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Section>

            {/* Taste. */}
            {(scales.length > 0 || methods.length > 0) && (
              <Section view title="In the cup">
                {scales.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-5">
                    {scales.map((s) => (
                      <li key={s.key}>
                        <div className="flex items-baseline justify-between">
                          <span id={`scale-${s.key}`} className="text-[19px] font-semibold">
                            {s.label}
                          </span>
                          <span aria-hidden className="text-[13px] text-(--soft) tabular-nums">
                            {s.value} / 5
                          </span>
                        </div>
                        <div
                          role="meter"
                          aria-labelledby={`scale-${s.key}`}
                          aria-valuemin={0}
                          aria-valuemax={5}
                          aria-valuenow={s.value}
                          aria-valuetext={`${s.value} of 5`}
                          className="mt-3 grid grid-cols-5 gap-1.5"
                        >
                          {[1, 2, 3, 4, 5].map((step) => (
                            <span
                              key={step}
                              className={`h-1.5 rounded-full ${step <= s.value ? "bg-current" : "bg-current/15"}`}
                            />
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {methods.length > 0 && (
                  <div className="mt-10">
                    <p className="mb-3 text-[13px] text-(--soft)">Brews well with</p>
                    <ul className="flex flex-wrap gap-2" aria-label="Brew methods">
                      {methods.map((m) => (
                        <li
                          key={m}
                          className="rounded-full border border-current/25 px-4 py-2 text-[15px]"
                        >
                          {m}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Section>
            )}

            {/* Brewing. */}
            <Section view title="Brew it">
              <ol className="mt-2 grid gap-3 sm:grid-cols-2">
                {guide.map((step, i) => (
                  <li key={i} className="rounded-3xl bg-current/[0.06] p-6">
                    <p className="text-[13px] text-(--soft)">Step {i + 1}</p>
                    <p className="mt-2 text-[28px] font-bold tracking-[-0.03em]">{step.value}</p>
                    <p className="mt-1 text-[15px] leading-snug text-(--soft)">{step.label}</p>
                  </li>
                ))}
              </ol>
            </Section>

            {gallery.length > 0 && (
              <Section view title="Gallery">
                <ul className="mt-2 grid grid-cols-2 gap-3">
                  {gallery.map((img, i) => (
                    <li
                      key={img.image}
                      className={`relative overflow-hidden rounded-3xl ${i === 0 ? "col-span-2 aspect-[16/10]" : "aspect-square"}`}
                    >
                      <Image
                        src={img.image}
                        alt={img.alt || `${name}, photo ${i + 1}`}
                        fill
                        sizes="(min-width: 768px) 40vw, 90vw"
                        className="object-cover"
                      />
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {related.length > 0 && (
              <Section view title="More coffees">
                <ul className="mt-2 grid grid-cols-2 gap-6 lg:grid-cols-3">
                  {related.map((c) => (
                    <li key={c.slug}>
                      <Link href={`/beans/${c.slug}`} className="group block">
                        <FlatBag
                          name={c.name}
                          words={c.product.details.bag}
                          bagColor={c.bagColor}
                          roastLabel={c.roastLabel}
                          className="transition-transform duration-500 group-hover:-translate-y-1"
                        />
                        <p className="mt-3 text-[17px] font-semibold">{clean(c.name)}</p>
                        <p className="text-[13px] text-(--soft)">
                          {c.roastLabel}
                          {c.fromPriceCents !== null && ` · From ${formatEtb(c.fromPriceCents)}`}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** One section of the page; `view`: the bag turns to its next side for it (on a computer). */
function Section({
  view,
  title,
  children,
}: {
  view?: boolean;
  title?: string;
  children: ReactNode;
}) {
  return (
    <section
      data-view={view ? "" : undefined}
      className="flex min-h-[70svh] flex-col justify-center py-16 md:min-h-[calc(100svh-3rem)]"
    >
      {title && <p className="mb-5 text-[14px] font-medium text-(--soft)">{title}</p>}
      {children}
    </section>
  );
}
