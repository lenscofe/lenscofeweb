"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatEtb } from "@/lib/money";
import type { BagViewer, ViewerPose } from "./bag-viewer";
import { bagInfoFor } from "./coffee-data";
import { useMedia, useWebgl, washStyle } from "./hooks";
import { lineupLayout } from "./layout";
import { MIST_WASH, washFor } from "./palette";
import { StoryLoader } from "./story-loader";
import { newCanvas } from "./webgl";
import { FlatBag, type StoryStageCoffee } from "./story-stage";

const ROAST_NAME = { light: "Light", medium: "Medium", dark: "Dark" } as const;
const clean = (s: string) => s.trim().replace(/\.+$/, "");
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** How long a bag takes to open and draw the visitor in, before its page opens (ms). */
const OPEN_MS = 1700;

/**
 * /beans: every coffee as its 3D bag, in a row on the light mist. Pointing at one lifts it and
 * washes the page in its colour; choosing one tears it open, dips in to its beans, and goes on to
 * its page. Where 3D can't run, the same coffees as flat cards.
 */
export function BeansLineup({ coffees }: { coffees: StoryStageCoffee[] }) {
  const n = coffees.length;
  const router = useRouter();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const phone = useMedia("(max-width: 767px)");
  const gl = useWebgl();
  const [failed, setFailed] = useState(false);
  const still = !gl || failed;
  const [ready, setReady] = useState(false);
  const [view, setView] = useState({ w: 1440, h: 900 });
  const [hover, setHover] = useState(-1);
  const [filter, setFilter] = useState<"light" | "medium" | "dark" | null>(null);
  const [opening, setOpening] = useState(-1);
  const frameRef = useRef<HTMLDivElement>(null);
  /** Holds the 3D canvas: each build makes its own (see newCanvas). */
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const live = useRef({
    hover: -1,
    shown: coffees.map(() => true),
    opening: -1,
    openAt: 0,
    pointer: { x: 0, y: 0, in: false },
    left: false,
    /** Ask for a frame (the lineup only draws while something changes). */
    kick: () => {},
  });

  useEffect(() => {
    live.current.hover = hover;
    live.current.shown = coffees.map((c) => filter === null || c.roast === filter);
    live.current.kick();
  }, [hover, filter, coffees]);

  const choose = (i: number) => {
    const c = coffees[i];
    if (!c) return;
    if (reduced || !ready) {
      router.push(`/beans/${c.slug}`);
      return;
    }
    live.current.opening = i;
    // The animation loop notes when it starts.
    live.current.openAt = 0;
    setOpening(i);
    live.current.kick();
  };

  useEffect(() => {
    const frame = frameRef.current;
    const host = canvasHostRef.current;
    if (still || !frame || !host) return;
    let disposed = false;
    const liveNow = live.current;
    let viewer: BagViewer | null = null;
    let viewerCanvas: HTMLCanvasElement | null = null;
    let raf = 0;
    let onScreen = true;
    let pointerMovedAt = 0;
    const calm = reduced;
    const state = coffees.map(() => ({ lift: 0, dim: 0 }));
    let last = performance.now();
    let time = 0;
    const poses: (ViewerPose | null)[] = coffees.map(() => null);
    const open = coffees.map(() => 0);

    const kick = () => {
      if (!raf && viewer && onScreen && !disposed) raf = requestAnimationFrame(tick);
    };
    liveNow.kick = kick;

    const tick = () => {
      raf = 0;
      if (!viewer) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt;
      const w = viewer.width;
      const h = viewer.height;
      const line = lineupLayout(w, h, n, phone);
      const l = live.current;
      if (l.opening >= 0 && l.openAt === 0) l.openAt = now;
      const o = l.opening >= 0 ? Math.min(1, (now - l.openAt) / OPEN_MS) : 0;
      // Reduced motion: no easing, no sway; changes show at once.
      const k = calm ? 1 : 1 - Math.exp(-dt * 9);
      let settling = false;
      for (let i = 0; i < n; i++) {
        const st = state[i];
        const liftTo = l.hover === i ? 1 : 0;
        const dimTo = l.shown[i] === false ? 1 : 0;
        st.lift += (liftTo - st.lift) * k;
        st.dim += (dimTo - st.dim) * k;
        if (Math.abs(liftTo - st.lift) > 0.002 || Math.abs(dimTo - st.dim) > 0.002) settling = true;
        const slot = line.slots[i];
        const lift = st.lift;
        let p: ViewerPose = {
          x: slot.x,
          y: slot.y + lift * line.size * 0.06,
          z: -st.dim * 200,
          size: line.size * (1 - st.dim * 0.12) * (1 + lift * 0.05),
          rx: 0.04 - l.pointer.y * 0.04 * lift,
          ry:
            -0.25 +
            (i - (n - 1) / 2) * 0.12 +
            lift * (0.25 + (calm ? 0 : Math.sin(time * 1.4) * 0.12)),
          rz: 0,
        };
        if (l.opening >= 0) {
          if (i === l.opening) {
            // To the middle, facing us; it opens; then we dip in to the beans.
            const come = smooth(0, 0.35, o);
            const dip = smooth(0.55, 1, o);
            p = {
              x: lerp(p.x, 0, come),
              y: lerp(lerp(p.y, -h * 0.04, come), -h * 0.75, dip),
              z: 0,
              size: lerp(lerp(p.size, h * 0.72, come), h * 2.4, dip),
              rx: lerp(p.rx, 0.05, come) + dip * 1.05,
              ry: lerp(p.ry, 0, come),
              rz: 0,
            };
            open[i] = smooth(0.25, 0.6, o);
          } else {
            // The others step back and fade out of the way.
            const away = smooth(0, 0.4, o);
            p.z -= away * 600;
            p.size *= 1 - away;
          }
        } else {
          open[i] = 0;
        }
        poses[i] = p;
      }
      viewer.render({ poses, open, pointer: calm ? { x: 0, y: 0, in: false } : l.pointer });
      if (o >= 1 && !l.left) {
        l.left = true;
        router.push(`/beans/${coffees[l.opening].slug}`);
      }
      // Keep drawing only while something moves: an opening, bags settling, a lifted bag's sway,
      // or the light following the pointer for a moment after it moves.
      const moving =
        (l.opening >= 0 && o < 1) ||
        settling ||
        (!calm && (l.hover >= 0 || now - pointerMovedAt < 1200));
      if (moving) kick();
    };

    const measure = () => {
      setView((v) =>
        v.w === frame.clientWidth && v.h === frame.clientHeight
          ? v
          : { w: frame.clientWidth, h: frame.clientHeight },
      );
      viewer?.resize();
      kick();
    };
    const resizeObserver = new ResizeObserver(measure);
    const screenObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) kick();
    });
    screenObserver.observe(frame);
    resizeObserver.observe(frame);
    measure();
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      live.current.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      live.current.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      live.current.pointer.in = true;
      pointerMovedAt = performance.now();
      if (!calm) kick();
    };
    const onLeave = (e: MouseEvent) => {
      if (!e.relatedTarget) live.current.pointer.in = false;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("mouseout", onLeave);

    /** Finish with the current viewer and its canvas. */
    const teardown = () => {
      viewerCanvas?.removeEventListener("webglcontextlost", onLost);
      viewer?.dispose();
      viewer = null;
      viewerCanvas?.remove();
      viewerCanvas = null;
    };
    // The browser took the context away: build again on a fresh canvas.
    function onLost(e: Event) {
      e.preventDefault();
      if (e.target !== viewerCanvas) return;
      teardown();
      setReady(false);
      if (!disposed) void load();
    }
    let attempt = 0;
    let buildLosses = 0;
    const load = async () => {
      const mine = ++attempt;
      const stale = () => disposed || mine !== attempt;
      // A new canvas for this build: never two renderers on one WebGL context.
      const canvas = newCanvas(host);
      // Lost while this build is still under way (and not given back): try again on a fresh
      // canvas, at most twice, then the still version.
      const onBuildLost = (e: Event) => {
        e.preventDefault();
        if (stale() || viewerCanvas === canvas) return;
        attempt++;
        canvas.removeEventListener("webglcontextlost", onBuildLost);
        canvas.remove();
        if (++buildLosses <= 2) void load();
        else setFailed(true);
      };
      canvas.addEventListener("webglcontextlost", onBuildLost);
      const drop = () => {
        canvas.removeEventListener("webglcontextlost", onBuildLost);
        canvas.remove();
      };
      try {
        const fontFamily = getComputedStyle(document.body).fontFamily;
        await Promise.all([
          document.fonts.ready,
          document.fonts.load(`800 188px ${fontFamily}`).catch(() => []),
        ]);
        const { createBagViewer } = await import("./bag-viewer");
        if (stale()) {
          drop();
          return;
        }
        const built = await createBagViewer({
          canvas,
          bags: coffees.map(bagInfoFor),
          fontFamily,
          phone,
          isStale: stale,
        });
        if (stale()) {
          drop();
          built.dispose();
          return;
        }
        viewer = built;
        viewerCanvas = canvas;
        canvas.removeEventListener("webglcontextlost", onBuildLost);
        canvas.addEventListener("webglcontextlost", onLost);
        setReady(true);
        kick();
      } catch {
        drop();
        if (!stale()) setFailed(true);
      }
    };
    void load();

    return () => {
      disposed = true;
      // Hidden (left for a coffee's page; Next keeps the page alive to come back to): forget the
      // opening, so coming back shows the lineup, not its colour cover, while the 3D rebuilds.
      liveNow.opening = -1;
      liveNow.openAt = 0;
      liveNow.left = false;
      setOpening(-1);
      setHover(-1);
      setReady(false);
      liveNow.kick = () => {};
      cancelAnimationFrame(raf);
      raf = 0;
      resizeObserver.disconnect();
      screenObserver.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("mouseout", onLeave);
      teardown();
    };
    // The coffees are fixed for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, phone, reduced]);

  const focus = opening >= 0 ? opening : hover;
  const wash = focus >= 0 ? washFor(coffees[focus].bagColor) : MIST_WASH;
  const ink = wash.darkInk ? "#1d1d1f" : "#ffffff";
  const soft = wash.darkInk ? "rgb(29 29 31 / 0.62)" : "rgb(255 255 255 / 0.72)";
  const roasts = (["light", "medium", "dark"] as const).filter((r) =>
    coffees.some((c) => c.roast === r),
  );

  if (still) {
    return (
      <section
        aria-labelledby="beans-title"
        style={washStyle(MIST_WASH)}
        className="text-[#1d1d1f]"
      >
        <div className="container-lens py-20 md:py-28">
          <h1
            id="beans-title"
            className="text-[clamp(40px,6vw,80px)] leading-[0.95] font-extrabold tracking-[-0.055em]"
          >
            Our coffees.
          </h1>
          <ul className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {coffees.map((c) => (
              <li key={c.slug}>
                <Link href={`/beans/${c.slug}`} className="group block">
                  <FlatBag name={c.name} bagColor={c.bagColor} roastLabel={c.roastLabel} />
                  <p className="mt-4 text-[19px] font-semibold">{clean(c.name)}</p>
                  <p className="text-[14px] text-[#1d1d1f]/60">
                    {c.roastLabel}
                    {c.fromPriceCents !== null && ` · From ${formatEtb(c.fromPriceCents)}`}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  const line = lineupLayout(view.w, view.h, n, phone);
  return (
    <section
      aria-labelledby="beans-title"
      ref={frameRef}
      style={{ "--ink": ink, "--soft": soft } as CSSProperties}
      className="relative h-[calc(100svh-3rem)] min-h-[560px] overflow-hidden text-(--ink) transition-colors duration-500"
    >
      <div
        aria-hidden
        className="absolute inset-0 transition-opacity duration-500"
        style={washStyle(wash)}
      />
      <div aria-hidden className="story-grain pointer-events-none absolute inset-0" />
      <div
        ref={canvasHostRef}
        aria-hidden
        data-ready={ready}
        className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
      />
      <StoryLoader ready={ready} />

      <div className="absolute inset-x-0 top-12 text-center md:top-16">
        <p className="text-[14px] font-medium text-(--soft)">Roasted in Addis Ababa</p>
        <h1
          id="beans-title"
          className="mt-1 text-[clamp(32px,min(5vw,7.5svh),72px)] leading-[0.95] font-extrabold tracking-[-0.055em]"
        >
          Our coffees.
        </h1>
        {roasts.length > 1 && (
          <div className="mt-5 flex justify-center gap-2" role="group" aria-label="Filter by roast">
            {[null, ...roasts].map((r) => (
              <button
                key={r ?? "all"}
                type="button"
                aria-pressed={filter === r}
                onClick={() => setFilter(r)}
                className={`h-9 rounded-full px-4 text-[14px] font-medium transition-colors ${filter === r ? "" : "bg-current/8 hover:bg-current/15"}`}
                style={
                  filter === r
                    ? { background: ink, color: wash.darkInk ? "#fff" : "#1d1d1f" }
                    : undefined
                }
              >
                {r ? ROAST_NAME[r] : "All"}
              </button>
            ))}
          </div>
        )}
      </div>

      {coffees.map((c, i) => {
        const slot = line.slots[i];
        if (!slot) return null;
        const dim = filter !== null && c.roast !== filter;
        return (
          <button
            key={c.slug}
            type="button"
            aria-label={`${clean(c.name)}, ${c.roastLabel}. Open`}
            onPointerEnter={() => {
              setHover(i);
              router.prefetch(`/beans/${c.slug}`);
            }}
            onPointerLeave={() => setHover((h) => (h === i ? -1 : h))}
            onFocus={() => setHover(i)}
            onBlur={() => setHover((h) => (h === i ? -1 : h))}
            onClick={() => {
              if (opening < 0) choose(i);
            }}
            // Not `disabled`: that would drop keyboard focus to the page while the bag opens.
            aria-disabled={opening >= 0}
            className={`absolute flex flex-col items-center justify-start rounded-3xl text-center transition-opacity duration-500 focus-visible:outline-2 ${dim ? "opacity-35" : ""} ${opening >= 0 ? "opacity-0" : ""}`}
            style={{
              left: view.w / 2 + slot.x - (line.colW - 8) / 2,
              top: view.h / 2 - slot.y - line.size * 0.55,
              width: line.colW - 8,
              height: line.size * 1.1 + 70,
              paddingTop: line.size * 1.1,
            }}
          >
            <span className="text-[16px] font-semibold">{clean(c.name)}</span>
            <span className="text-[13px] text-(--soft)">
              {c.roastLabel}
              {c.fromPriceCents !== null && ` · From ${formatEtb(c.fromPriceCents)}`}
            </span>
          </button>
        );
      })}

      {/* As the bag draws the visitor in: its colour fills the screen, then its page opens. */}
      {opening >= 0 && (
        <div
          aria-hidden
          className="story-cover pointer-events-none absolute inset-0"
          style={washStyle(washFor(coffees[opening].bagColor))}
        />
      )}
    </section>
  );
}
