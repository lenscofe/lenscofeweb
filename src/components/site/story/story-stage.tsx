"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { CatalogProduct } from "@/api/types";
import { formatEtb } from "@/lib/money";
import { Wordmark } from "@/components/brand/glyph";
import { bagInfoFor } from "./coffee-data";
import { trackPage3D } from "./page-ready";
import { StoryLoader } from "./story-loader";
import { useMedia, useWebgl, washStyle } from "./hooks";
import type { BagFact } from "./bag";
import { lineupLayout } from "./layout";
import { bagWords, type TypedBagWords } from "./bag-words";
import { CEREMONY_WASH, MIST_WASH, bagPrint, washFor, type Wash } from "./palette";
import type { StoryScene } from "./story-scene";
import {
  BREW_WORDS_AT,
  chapterAt,
  factAt,
  nextStop,
  progress,
  storyStops,
  timeline,
  type ChapterName,
} from "./timeline";

export interface StoryStageCoffee {
  slug: string;
  name: string;
  roast: "light" | "medium" | "dark";
  roastLabel: string;
  tagline: string;
  bagColor: string;
  notes: string[];
  facts: BagFact[];
  taste: { label: string; value: number }[];
  brewMethods: string[];
  fromPriceCents: number | null;
  product: CatalogProduct;
}

const ROAST_NAME = { light: "Light", medium: "Medium", dark: "Dark" } as const;
const NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

const clean = (s: string) => s.trim().replace(/\.+$/, "");

/** The stage's big words, whichever coffee is in front (its own name is in the small line). */
export interface StageWords {
  /** The first word stands on its own line. */
  words: string;
  /** The line under them. */
  line: string;
}
/** Used when the admin hasn't set them (they match the admin's defaults). */
export const DEFAULT_STAGE: StageWords = {
  words: "Coffee Arabica",
  line: "From the land of origin",
};

/** How long a chosen bag takes to open and draw the visitor in, before its page opens (ms). */
const OPEN_MS = 1700;

/** The ceremony's words: a line above, and its three steps in the order the scene plays them. */
export interface BrewWords {
  eyebrow: string;
  steps: { word: string; line: string }[];
}

/** Used when the admin hasn't set them (they match the admin's defaults). */
export const DEFAULT_BREW: BrewWords = {
  eyebrow: "The Ethiopian coffee ceremony",
  steps: [
    { word: "Ground.", line: "Roasted beans, ground fresh." },
    { word: "Brewed.", line: "In a clay jebena, the way coffee is made at home across Ethiopia." },
    {
      word: "Poured.",
      line: "From high, into a small cini. Three rounds follow: abol, tona and baraka.",
    },
  ],
};

const mod = (a: number, b: number) => ((a % b) + b) % b;
const pad = (i: number) => String(i).padStart(2, "0");

/**
 * The homepage story: one pinned screen that plays as you scroll (see timeline.ts for the
 * chapters). The 3D is drawn on a transparent canvas over the page's colour wash; all text and
 * controls are real page content on top.
 *
 * The 3D code downloads as the story comes near the screen and draws only while it is on it. With
 * reduced motion, or where WebGL isn't available, a still version shows instead: every coffee
 * with its picture and details, and a way to buy it.
 */
export function StoryStage({
  coffees,
  eyebrow,
  title,
  text,
  buttonLabel,
  hidden = [],
  stage = DEFAULT_STAGE,
  brew = DEFAULT_BREW,
  lineupTitle = "",
}: {
  coffees: StoryStageCoffee[];
  eyebrow: string;
  title: string;
  text: string;
  buttonLabel: string;
  /** Chapters switched off in the admin (skipped). */
  hidden?: ChapterName[];
  /** The stage's big words and the line under them. */
  stage?: StageWords;
  /** The ceremony's words: a line above, and each step's word and line. */
  brew?: BrewWords;
  /** The lineup's heading; empty = "Four coffees. One roastery." from the count. */
  lineupTitle?: string;
}) {
  const n = coffees.length;
  const [stageFirst, ...stageRest] = stage.words.trim().split(/\s+/);
  const facts = Math.max(0, ...coffees.map((c) => c.facts.length));
  const hiddenKey = hidden.join(",");
  const tl = useMemo(
    () => timeline(facts, hiddenKey ? (hiddenKey.split(",") as ChapterName[]) : []),
    [facts, hiddenKey],
  );
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  /** Where the visit's shared 3D canvas is put while this page shows (see shared-3d.ts). */
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const headingId = useId();

  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const phone = useMedia("(max-width: 767px)");
  const gl = useWebgl();
  const [failed, setFailed] = useState(false);
  const still = reduced || !gl || failed;
  const [ready, setReady] = useState(false);
  /** How far the 3D has got (download, then the build), 0…1. */
  const [loadProgress, setLoadProgress] = useState(0);
  const [ring, setRing] = useState(0);
  const [chapter, setChapter] = useState<ChapterName>("ring");
  const [fact, setFact] = useState(-1);
  const [brewStep, setBrewStep] = useState(0);
  /** Not scrolled into the story yet: the scroll cue shows. */
  const [atTop, setAtTop] = useState(true);
  const [filter, setFilter] = useState<"light" | "medium" | "dark" | null>(null);
  const router = useRouter();
  /** The lineup bag pointed at (-1 none), and the one chosen to open (-1 none). */
  const [picked, setPicked] = useState(-1);
  const [opening, setOpening] = useState(-1);
  const [view, setView] = useState({ w: 1440, h: 900 });
  /** The ring turns by itself until someone uses it. */
  const [auto, setAuto] = useState(true);

  const selected = n > 0 ? mod(ring, n) : 0;
  const coffee = coffees[selected];
  // Each coffee's own colour, the ceremony's warm room for the brew, and mist for the lineup.
  const wash =
    chapter === "lineup"
      ? MIST_WASH
      : chapter === "brew"
        ? CEREMONY_WASH
        : washFor(coffee?.bagColor ?? "#3b2418");
  const washKey =
    chapter === "lineup" ? "mist" : chapter === "brew" ? "ceremony" : (coffee?.slug ?? "");

  // Each new colour washes out from the middle over the last one.
  const [washes, setWashes] = useState<{ id: number; key: string; wash: Wash }[]>(() => [
    { id: 0, key: washKey, wash },
  ]);
  const washId = useRef(0);
  useEffect(() => {
    setWashes((list) => {
      if (list[list.length - 1]?.key === washKey) return list;
      washId.current += 1;
      return [...list.slice(-1), { id: washId.current, key: washKey, wash }];
    });
    // `wash` follows from `washKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [washKey]);

  // What the scene needs each frame, kept in a ref so the animation loop never restarts.
  const live = useRef({
    ring: 0,
    drag: 0,
    picked: -1,
    shown: coffees.map(() => true),
    opening: -1,
    openAt: 0,
    left: false,
    lightPage: wash.darkInk,
    pointer: { x: 0, y: 0 },
    pointerIn: false,
    /** Scroll through the story (screen heights). */
    s: 0,
    onScreen: false,
  });
  useEffect(() => {
    const l = live.current;
    l.ring = ring;
    l.picked = opening >= 0 ? opening : picked;
    l.opening = opening;
    l.lightPage = wash.darkInk;
    l.shown = coffees.map((c) => filter === null || c.roast === filter);
  }, [ring, picked, opening, wash.darkInk, filter, coffees]);

  const goTo = useCallback(
    (i: number) => {
      setAuto(false);
      setRing((r) => {
        // The nearest bag of that coffee.
        const d = mod(i - mod(r, n), n);
        return r + (d > n / 2 ? d - n : d);
      });
    },
    [n],
  );
  const step = useCallback((d: number) => {
    setAuto(false);
    setRing((r) => r + d);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const frame = frameRef.current;
    const host = canvasHostRef.current;
    if (!section || !frame || !host || n === 0) return;

    if (still) return;
    const isPhone = phone;

    let scene: StoryScene | null = null;
    let disposed = false;
    const liveNow = live.current;
    let onScreen = false;
    let raf = 0;
    let lastChapter: ChapterName | null = null;
    let lastFact = -2;
    let lastBrewStep = -1;
    // null: the first tick always writes (the state outlives a visit to another page).
    let lastAtTop: boolean | null = null;

    /** Where the story is (screen heights), from the section's top on screen. */
    const scrollAt = (top: number) =>
      // In the frame's height (svh, like the section's), not innerHeight: on phones the two
      // differ while the toolbar is hidden, and the end of the story would be out of reach.
      Math.min(tl.total, Math.max(0, -top / Math.max(1, frame.clientHeight)));

    const lastGlow = { x: NaN, y: NaN };
    // Style values written last frame: only changes are written.
    const written = new Map<string, string>();
    const set = (name: string, value: number) => {
      const v = value.toFixed(3);
      if (written.get(name) === v) return;
      written.set(name, v);
      frame.style.setProperty(name, v);
    };

    const tick = () => {
      raf = 0;
      const sectionTop = section.getBoundingClientRect().top;
      const s = scrollAt(sectionTop);
      const { chapter: c } = chapterAt(tl, s);
      if (c.name !== lastChapter) {
        lastChapter = c.name;
        setChapter(c.name);
      }
      // With only the header above the story, at the very top of the page the header still
      // pushes it down: its bottom row rises by as much, so nothing there starts cut off below
      // the screen. (With a section above it, the story scrolls in as usual.)
      const headerOnly = sectionTop + window.scrollY <= window.innerHeight * 0.2;
      set("--lift", headerOnly ? Math.max(0, sectionTop) : 0);
      const top = s < 0.12;
      if (top !== lastAtTop) {
        lastAtTop = top;
        setAtTop(top);
      }
      const nf = coffees[mod(live.current.ring, n)]?.facts.length ?? 0;
      const f = factAt(tl, s, nf);
      if (f !== lastFact) {
        lastFact = f;
        setFact(f);
      }
      const l = live.current;
      l.s = s;
      // A chosen bag opens its way into its page (see OPEN_MS), then the page opens.
      if (l.opening >= 0 && l.openAt === 0) l.openAt = performance.now();
      const openT = l.opening >= 0 ? Math.min(1, (performance.now() - l.openAt) / OPEN_MS) : 0;
      if (openT >= 1 && !l.left) {
        l.left = true;
        router.push(`/beans/${coffees[l.opening].slug}`);
      }
      const eased =
        scene?.render({
          s,
          ring: l.ring + l.drag,
          selected: mod(l.ring, n),
          picked: l.picked,
          shown: l.shown,
          opening: openT,
          pointer: l.pointer,
          pointerIn: l.pointerIn,
          lightPage: l.lightPage,
        }) ?? s;
      // The brew's words follow the 3D (the eased scroll it drew), not the raw scroll.
      const bc = tl.at("brew");
      const bp = progress(bc, eased);
      const brew = bp < BREW_WORDS_AT[0] ? 0 : bp < BREW_WORDS_AT[1] ? 1 : 2;
      if (brew !== lastBrewStep) {
        lastBrewStep = brew;
        setBrewStep(brew);
      }
      // The text drifts with the (eased) scroll through its chapter, so it moves with the 3D
      // instead of only fading in and out.
      for (const c of tl.chapters) {
        set(`--t-${c.name}`, progress(c, eased));
      }
      // The light follows what the scene is showing.
      const glow = glowRef.current;
      if (glow && scene) {
        const gx = Math.round((scene.focus.x - 0.5) * frame.clientWidth);
        const gy = Math.round((scene.focus.y - 0.5) * frame.clientHeight);
        if (gx !== lastGlow.x || gy !== lastGlow.y) {
          lastGlow.x = gx;
          lastGlow.y = gy;
          glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
        }
      }
      const fa = tl.at("facts");
      const per = (fa.end - fa.start) / Math.max(1, nf);
      set("--ft", Math.min(1, Math.max(0, (eased - fa.start) / per - Math.max(0, lastFact))));
      if (onScreen) raf = requestAnimationFrame(tick);
    };
    const run = () => {
      if (!raf && onScreen) raf = requestAnimationFrame(tick);
    };

    const measure = () => {
      const w = frame.clientWidth;
      const h = frame.clientHeight;
      setView((v) => (v.w === w && v.h === h ? v : { w, h }));
      scene?.resize();
    };

    // The visit's shared 3D (one renderer for every page; see shared-3d.ts), once loaded.
    let shared: import("./shared-3d").Shared3D | null = null;
    let sharedApi: typeof import("./shared-3d") | null = null;
    /** What the scene is built from (a parked scene built from the same is taken back). */
    let sceneKey = "";
    let losses = 0;
    // The browser took the WebGL context away (a GPU reset): the shared 3D is rebuilt and the
    // story with it, at most twice, then the still page.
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

    // Each build gets a number; a newer build, or the page closing, makes an older one stale (it
    // is thrown away when it finishes, and its failure doesn't count).
    let attempt = 0;
    /** Builds still counted as getting ready (released when the page closes). */
    const untrack: (() => void)[] = [];
    const load = async () => {
      const mine = ++attempt;
      const stale = () => disposed || mine !== attempt;
      // The first visit's loading screen waits for this (see app-loader.tsx).
      const settled = trackPage3D();
      untrack.push(settled);
      // Progress for the loading screen: the download, the shared 3D, then the story itself.
      setLoadProgress(0);
      const report = (p: number) => {
        if (stale()) return;
        setLoadProgress((prev) =>
          p >= 1 || Math.abs(p - prev) >= 0.01 ? Math.max(prev, p) : prev,
        );
      };
      try {
        report(0.02);
        const fontFamily = getComputedStyle(document.body).fontFamily;
        await Promise.all([
          document.fonts.ready,
          document.fonts.load(`800 188px ${fontFamily}`).catch(() => []),
          document.fonts.load(`900 200px ${fontFamily}`).catch(() => []),
        ]);
        report(0.06);
        const [{ createStoryScene }, api] = await Promise.all([
          import("./story-scene"),
          import("./shared-3d"),
        ]);
        sharedApi = api;
        report(0.15);
        if (stale()) return;
        const got = await api.getShared3D({
          bags: coffees.map(bagInfoFor),
          fontFamily,
          phone: isPhone,
          onProgress: (p) => report(0.15 + p * 0.6),
        });
        if (stale()) return;
        const canvas = api.attachCanvas(got, host);
        canvas.addEventListener("webglcontextlost", onLost);
        shared = got;
        const sceneCoffees = coffees.map((c) => ({
          ...bagInfoFor(c),
          roast: c.roast,
          notes: c.notes,
        }));
        sceneKey = JSON.stringify(["story", sceneCoffees, fontFamily, isPhone, hiddenKey]);
        // Back on a page seen before: its story is still built.
        const kept = api.takeScene<StoryScene>(got, "story", sceneKey);
        if (kept) {
          kept.resume();
          kept.resize();
          scene = kept;
          setReady(true);
          run();
          return;
        }
        const built = await createStoryScene({
          shared: got,
          coffees: sceneCoffees,
          fontFamily,
          phone: isPhone,
          isStale: stale,
          onProgress: (p) => report(0.75 + p * 0.25),
          hidden: hiddenKey ? (hiddenKey.split(",") as ChapterName[]) : [],
        });
        // Closed while it was being built: throw it away.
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
        scene = built;
        setReady(true);
        run();
      } catch {
        if (!stale()) setFailed(true);
      } finally {
        settled();
      }
    };
    /**
     * Finish with the current scene (kept, when `keep`, for coming back to the page), and give
     * the shared canvas back (it stays alive).
     */
    const teardown = (keep: boolean) => {
      if (scene && keep && shared && sharedApi)
        sharedApi.parkScene(shared, "story", sceneKey, scene);
      else scene?.dispose();
      scene = null;
      if (shared && sharedApi) {
        shared.renderer.domElement.removeEventListener("webglcontextlost", onLost);
        sharedApi.detachCanvas(shared, host);
      }
    };

    // Load a screen ahead, so the 3D is ready by the time the story arrives.
    const loadObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        loadObserver.disconnect();
        void load();
      },
      { rootMargin: "0px 0px 100% 0px" },
    );
    loadObserver.observe(section);
    const screenObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      live.current.onScreen = onScreen;
      if (onScreen) run();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    screenObserver.observe(section);
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(frame);
    measure();

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      live.current.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      live.current.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      live.current.pointerIn = true;
    };
    // The mouse left the window: things stop following it.
    const onLeave = (e: MouseEvent) => {
      if (!e.relatedTarget) live.current.pointerIn = false;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("mouseout", onLeave);

    return () => {
      disposed = true;
      // Hidden (left for a coffee's page; Next keeps the page alive to come back to): forget the
      // opening, so coming back shows the lineup, not its colour cover, while the 3D rebuilds.
      liveNow.opening = -1;
      liveNow.openAt = 0;
      liveNow.left = false;
      setOpening(-1);
      setPicked(-1);
      setReady(false);
      screenObserver.disconnect();
      loadObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("mouseout", onLeave);
      if (raf) cancelAnimationFrame(raf);
      for (const u of untrack) u();
      teardown(true);
      setReady(false);
    };
    // The coffees and the timeline are fixed for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, facts, tl, still, phone]);

  // The ring moves on by itself every few seconds, until someone touches it, focuses anything
  // in the story, or stops it.
  useEffect(() => {
    if (still || chapter !== "ring" || n < 2 || !auto) return;
    const id = window.setInterval(() => {
      // Only while the ring is in full view: never while scrolling on into the story.
      if (document.hidden || !live.current.onScreen || live.current.s > 0.25) return;
      setRing((r) => r + 1);
    }, 4200);
    return () => window.clearInterval(id);
  }, [still, chapter, n, auto]);
  const stopAuto = useCallback(() => setAuto(false), []);

  /** The scroll cue: takes the story to its next stop, as one swipe would. */
  const toNextStop = () => {
    const section = sectionRef.current;
    const frame = frameRef.current;
    if (!section || !frame) return;
    const h = Math.max(1, frame.clientHeight);
    const top = section.getBoundingClientRect().top + window.scrollY;
    const s = Math.max(0, (window.scrollY - top) / h);
    const stops = storyStops(tl, coffees[mod(live.current.ring, n)]?.facts.length ?? 0);
    const to = nextStop(stops, s, 1);
    if (to !== null) window.scrollTo({ top: top + to * h, behavior: "smooth" });
  };

  // Phones and tablets: one swipe takes the story to its next stop (see storyStops). The page
  // follows the finger from the first pixel; let go and the browser's own smooth scroll carries
  // it to the stop (on the compositor where it can, so it stays smooth however busy the 3D is).
  // A small move goes back. Past the first and last stops the page scrolls as usual; sideways
  // drags (the ring), pinch zoom and touches outside the story are left alone. Mice, trackpads
  // and keyboards scroll as always.
  useEffect(() => {
    const section = sectionRef.current;
    const frame = frameRef.current;
    if (still || !section || !frame || !window.matchMedia("(pointer: coarse)").matches) return;
    let start: { x: number; y: number; scroll: number; from: number } | null = null;
    let mode: "undecided" | "native" | "steps" | "side" = "undecided";
    let lastY = 0;
    /** The stop last sent to (screen heights) and when, while it may still be on its way. */
    let target = -1;
    let sentAt = 0;
    const height = () => Math.max(1, frame.clientHeight);
    const sectionTop = () => section.getBoundingClientRect().top + window.scrollY;
    /** Only a header above the story: the top of the page is its first stop (else the first
     * swipe would only slide the header away). */
    const headerOnly = () => sectionTop() <= window.innerHeight * 0.2;
    /** Where the story is, in screen heights (below 0: not reached; above total: passed). */
    const at = () => (window.scrollY - sectionTop()) / height();
    const stops = () => storyStops(tl, coffees[mod(live.current.ring, n)]?.facts.length ?? 0);
    const yOf = (stop: number) => (stop === 0 && headerOnly() ? 0 : sectionTop() + stop * height());
    const send = (top: number) => window.scrollTo({ top, behavior: "smooth" });
    const onStart = (e: TouchEvent) => {
      const s = at();
      // Only with the story on screen (its top in view, up to its end still in view), and not
      // while pinch-zoomed in (the finger pans the zoomed view then).
      const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
      if (e.touches.length !== 1 || zoomed || s <= -1 || s >= tl.total + 1) {
        start = null;
        return;
      }
      // Touched again while the last swipe is still gliding: count on from where it is going.
      const going =
        target >= 0 &&
        performance.now() - sentAt < 1500 &&
        Math.abs(window.scrollY - yOf(target)) > 2;
      if (!going) target = -1;
      const from = going ? target : headerOnly() ? Math.max(0, s) : s;
      const y = e.touches[0].clientY;
      start = { x: e.touches[0].clientX, y, scroll: window.scrollY, from };
      lastY = y;
      mode = "undecided";
    };
    const onMove = (e: TouchEvent) => {
      if (!start || mode === "native") return;
      if (e.touches.length !== 1) {
        start = null;
        return;
      }
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      // The browser is already scrolling (touched while a flick still coasts): it won't hand the
      // gesture over, so it stays the browser's rather than two scrolls fighting.
      if (!e.cancelable) {
        mode = "native";
        return;
      }
      // Decided on the first move: a browser only lets a page stop its scrolling from there.
      if (mode === "undecided") {
        if (dy !== 0 && Math.abs(dy) >= Math.abs(dx)) {
          // Past the first or last stop: the page is the page.
          if (nextStop(stops(), start.from, dy < 0 ? 1 : -1) === null) {
            mode = "native";
            return;
          }
          mode = "steps";
        } else mode = "side";
      }
      // The story moves only by stops: no native scrolling (and no momentum) of its own.
      e.preventDefault();
      // Sideways is the ring's drag: the page stays put. Otherwise it follows the finger.
      if (mode !== "steps") return;
      lastY = e.touches[0].clientY;
      window.scrollTo(0, start.scroll - dy);
    };
    const onEnd = () => {
      const was = start;
      start = null;
      if (!was || mode !== "steps") return;
      const dy = lastY - was.y;
      const dir = dy < 0 ? 1 : -1;
      const list = stops();
      let to = Math.abs(dy) > 24 ? nextStop(list, was.from, dir) : null;
      // One stop at least; dragged on past it (a long drag on a short screen), the stop nearest
      // where the finger let go.
      const now = at();
      for (let next = to === null ? null : nextStop(list, to, dir); to !== null && next !== null;) {
        if (dir * (now - (to + next) / 2) <= 0) break;
        to = next;
        next = nextStop(list, to, dir);
      }
      if (to === null) {
        send(was.scroll);
        return;
      }
      target = to;
      sentAt = performance.now();
      send(yOf(to));
    };
    // Left between stops by the browser's own scrolling (a flick from below the story coasting
    // into it, or one the browser kept): once it comes to rest, on to the nearest stop.
    let fingers = 0;
    let settle = 0;
    const onFingers = (e: TouchEvent) => {
      fingers = e.touches.length;
      // A touch may have stopped a glide short (with no scrolling after it): check once lifted.
      if (fingers === 0) onScroll();
    };
    const onScroll = () => {
      clearTimeout(settle);
      settle = window.setTimeout(() => {
        // Still on its way to a stop: look again shortly (it may yet be stopped short).
        const gliding =
          target >= 0 &&
          performance.now() - sentAt < 1500 &&
          Math.abs(window.scrollY - yOf(target)) > 2;
        if (gliding) return onScroll();
        const s = at();
        const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
        if (fingers > 0 || zoomed || s <= 0 || s >= tl.total) return;
        const list = stops();
        const near = list.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a), list[0]);
        if (near === undefined || Math.abs(near - s) < 0.01) return;
        target = near;
        sentAt = performance.now();
        send(yOf(near));
      }, 160);
    };
    section.addEventListener("touchstart", onStart, { passive: true });
    section.addEventListener("touchmove", onMove, { passive: false });
    section.addEventListener("touchend", onEnd, { passive: true });
    section.addEventListener("touchcancel", onEnd, { passive: true });
    window.addEventListener("touchstart", onFingers, { passive: true });
    window.addEventListener("touchend", onFingers, { passive: true });
    window.addEventListener("touchcancel", onFingers, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      section.removeEventListener("touchstart", onStart);
      section.removeEventListener("touchmove", onMove);
      section.removeEventListener("touchend", onEnd);
      section.removeEventListener("touchcancel", onEnd);
      window.removeEventListener("touchstart", onFingers);
      window.removeEventListener("touchend", onFingers);
      window.removeEventListener("touchcancel", onFingers);
      window.removeEventListener("scroll", onScroll);
      clearTimeout(settle);
    };
  }, [still, tl, n, coffees]);

  // Drag the ring sideways (touch scrolling up and down still scrolls the page).
  const drag = useRef<{ x: number; id: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (chapter !== "ring" || (e.target as HTMLElement).closest("button,a")) return;
    drag.current = { x: e.clientX, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    live.current.drag = -(e.clientX - d.x) / Math.max(120, view.w * 0.16);
    // A real sideways drag (not a scroll that began on the story) stops the turning.
    if (auto && Math.abs(e.clientX - d.x) > 12) stopAuto();
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const moved = Math.round(live.current.drag);
    // The scene sees the new position at once (state reaches it a frame or two later).
    live.current.ring += moved;
    live.current.drag = 0;
    if (moved) setRing((r) => r + moved);
  };

  if (n === 0 || !coffee) return null;

  const stillPage = <StoryStill coffees={coffees} title={title} text={text} eyebrow={eyebrow} />;
  // The same shape the server sent (it can't know about reduced motion), so nothing remounts.
  if (still) return <div>{stillPage}</div>;

  const ink = wash.darkInk ? "#1d1d1f" : "#ffffff";
  const soft = wash.darkInk ? "rgb(29 29 31 / 0.62)" : "rgb(255 255 255 / 0.72)";
  const line = lineupLayout(view.w, view.h, n, phone);
  const glowSize = Math.round(Math.max(view.w, view.h) * (phone ? 1.3 : 0.95));
  const roasts = (["light", "medium", "dark"] as const).filter((r) =>
    coffees.some((c) => c.roast === r),
  );
  const name = clean(coffee.name);
  const f = (fact >= 0 && coffee.facts[fact]) || null;

  return (
    <>
      {/* The server can't know about reduced motion: CSS shows the still page at once, so the
        page never jumps from the tall story to it once the browser has checked. */}
      <div className="hidden motion-reduce:block">{stillPage}</div>
      <section
        ref={sectionRef}
        aria-labelledby={headingId}
        className="relative transition-colors duration-700 motion-reduce:hidden"
        style={
          {
            height: `${(tl.total + 1) * 100}svh`,
            // Under the pinned screen too: while a phone's toolbar is hidden the screen is a
            // little taller than the frame, and this fills the strip below it.
            background: wash.edge,
            "--ink": ink,
            "--soft": soft,
          } as CSSProperties
        }
      >
        <div
          ref={frameRef}
          data-story-frame
          tabIndex={-1}
          onFocusCapture={(e) => {
            // Keyboard focus anywhere in the story stops the turning (the toggle itself excepted).
            const t = e.target as HTMLElement;
            if (auto && !t.closest("[data-auto-toggle]") && t.matches(":focus-visible")) stopAuto();
          }}
          className="sticky top-0 h-svh touch-pan-y touch-pinch-zoom overflow-hidden text-(--ink) transition-colors duration-700 outline-none select-none"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {/* The colour wash. */}
          <div aria-hidden className="absolute inset-0">
            {washes.map((w, i) => (
              <div
                key={w.id}
                className={`absolute inset-0 ${i > 0 ? "story-wash-in" : ""}`}
                style={washStyle(w.wash)}
              />
            ))}
          </div>

          {/* The pool of light: follows whatever the 3D is showing. */}
          <div
            ref={glowRef}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-1/2 rounded-full transition-[color] duration-700 will-change-transform"
            style={{
              width: glowSize,
              height: glowSize,
              color: wash.glow,
              opacity: wash.darkInk ? 0.5 : 0.78,
              mixBlendMode: wash.darkInk ? "normal" : "screen",
              background: "radial-gradient(closest-side, currentColor 0%, transparent 100%)",
              // Centred here; the animation moves it from the middle with `transform` (which
              // React never writes, so a re-render can't snap it back).
              translate: "-50% -50%",
            }}
          />

          {/* "Coffee Arabica", huge and faint, behind everything (in the storm the 3D
            letters say it instead). */}
          <p
            aria-hidden
            data-active={chapter === "step" || chapter === "facts"}
            className="story-step story-giant pointer-events-none absolute top-1/2 left-1/2 text-center text-[clamp(72px,min(24vw,44svh),440px)] leading-[0.8] font-extrabold tracking-[-0.07em] whitespace-nowrap text-(--ink)"
          >
            {stageFirst} <br />
            {stageRest.join(" ")}
          </p>

          {/* Fine grain over the colour, like film. */}
          <div aria-hidden className="story-grain pointer-events-none absolute inset-0" />

          <div
            ref={canvasHostRef}
            aria-hidden
            data-ready={ready}
            className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
          />

          {/* Until the 3D is ready: the LENS bean, breathing (never a picture of a bag). */}
          <StoryLoader ready={ready} progress={loadProgress} />

          {/* Ring: the headline staff wrote, and the controls. */}
          <div
            data-active={chapter === "ring"}
            style={{ "--td": `var(--t-ring)` } as CSSProperties}
            className="story-step story-drift container-lens absolute inset-x-0 top-20 md:top-auto md:bottom-[calc(3rem+var(--lift,0)*1px)]"
          >
            <div className="max-w-[460px]">
              {eyebrow && <p className="mb-2 text-[15px] font-medium text-(--soft)">{eyebrow}</p>}
              <h2
                id={headingId}
                className="text-[calc(clamp(36px,min(5.4vw,8.5svh),72px)*var(--hs,1))] leading-[0.98] font-bold tracking-[-0.05em] text-balance"
              >
                {title}
              </h2>
              {text && (
                <p className="mt-4 max-w-[42ch] text-[17px] leading-[1.5] text-(--soft)">{text}</p>
              )}
            </div>
          </div>
          <div
            data-active={chapter === "ring"}
            className="story-step absolute inset-x-0 bottom-[calc(2rem+var(--lift,0)*1px)] flex flex-col items-center gap-3 md:right-12 md:bottom-[calc(3rem+var(--lift,0)*1px)] md:left-auto md:items-end"
          >
            {/* Announced only when the visitor changes the coffee, not on every automatic turn. */}
            <p className="sr-only" aria-live="polite">
              {auto ? "" : `${name}, ${coffee.roastLabel}`}
            </p>
            <p className="text-[15px] font-semibold" aria-hidden="true">
              {name}
              <span className="font-normal text-(--soft)"> · {coffee.roastLabel}</span>
            </p>
            {n > 1 && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  data-auto-toggle
                  onClick={() => setAuto((a) => !a)}
                  aria-label="Pause the turning coffees"
                  aria-pressed={!auto}
                  className="grid size-10 place-items-center rounded-full border border-current/25 transition-colors hover:bg-current/10"
                >
                  {auto ? <PauseIcon /> : <PlayIcon />}
                </button>
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous coffee"
                  className="grid size-10 place-items-center rounded-full border border-current/25 transition-colors hover:bg-current/10"
                >
                  <Arrow left />
                </button>
                <div className="flex items-center gap-2" role="group" aria-label="Choose a coffee">
                  {coffees.map((c, i) => (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => goTo(i)}
                      aria-label={clean(c.name)}
                      aria-pressed={i === selected}
                      className={`size-3.5 rounded-full border border-current/40 transition-transform ${i === selected ? "scale-125" : "opacity-70 hover:opacity-100"}`}
                      style={{ background: c.bagColor }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next coffee"
                  className="grid size-10 place-items-center rounded-full border border-current/25 transition-colors hover:bg-current/10"
                >
                  <Arrow />
                </button>
              </div>
            )}
          </div>
          {/* The scroll cue, bottom centre: between the headline and the controls on wide screens
            (not on short ones, where they fill the bottom); small, under the controls, on phones
            and tablets (centred on phones; on tablets at the right, clear of the headline). */}
          <ScrollCue
            active={chapter === "ring" && atTop && ready}
            onClick={toNextStop}
            className="absolute bottom-[calc(2.5rem+var(--lift,0)*1px)] left-1/2 -translate-x-1/2 max-[1080px]:hidden [@media(max-height:599px)]:hidden"
          />
          <ScrollCue
            compact
            active={chapter === "ring" && atTop && ready}
            onClick={toNextStop}
            className="absolute bottom-[calc(0.25rem+var(--lift,0)*1px)] left-1/2 -translate-x-1/2 min-[1080px]:hidden md:right-9 md:left-auto md:translate-x-0 [@media(min-width:768px)_and_(max-height:599px)]:hidden"
          />

          {/* Step out: "Coffee Arabica", and the coffee itself in the lines round it. */}
          <div
            data-active={chapter === "step"}
            style={{ "--td": `var(--t-step)` } as CSSProperties}
            className="story-step story-drift container-lens absolute inset-x-0 top-20 md:top-1/2 md:-translate-y-1/2"
          >
            <div className="max-w-[min(460px,40vw)] max-md:max-w-none">
              <p className="text-[14px] font-medium text-(--soft)">
                {pad(selected + 1)} / {pad(n)} ·{" "}
                <span className="font-semibold text-(--ink)">{name}</span> · {coffee.roastLabel}
              </p>
              <p className="mt-2 text-[clamp(46px,min(8vw,13svh),132px)] leading-[0.86] font-extrabold tracking-[-0.06em]">
                {stageFirst} <br />
                {stageRest.join(" ")}
              </p>
              {stage.line && (
                <p className="mt-3 text-[clamp(19px,min(2vw,3.4svh),30px)] leading-tight font-medium tracking-[-0.02em]">
                  {stage.line}
                </p>
              )}
              {coffee.tagline && (
                <p className="mt-3 text-[17px] leading-snug text-(--soft)">{coffee.tagline}</p>
              )}
              {coffee.taste.length > 0 && (
                <dl className="mt-6 hidden max-w-[320px] gap-2.5 md:grid">
                  {coffee.taste.map((t) => (
                    <div key={t.label} className="grid grid-cols-[88px_1fr] items-center gap-3">
                      <dt className="text-[13px] text-(--soft)">{t.label}</dt>
                      <dd className="flex gap-1" aria-label={`${t.value} of 5`}>
                        {[1, 2, 3, 4, 5].map((k) => (
                          <span
                            key={k}
                            className={`h-1.5 flex-1 rounded-full ${k <= t.value ? "bg-current" : "bg-current/20"}`}
                          />
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {coffee.brewMethods.length > 0 && (
                <p className="mt-5 hidden text-[14px] md:block">
                  <span className="text-(--soft)">Best for </span>
                  {coffee.brewMethods.join(", ")}
                </p>
              )}
              {buttonLabel && (
                <Link
                  href={`/beans/${coffee.slug}`}
                  // Phones tall enough to have room above the bag show it too.
                  className="mt-6 hidden h-11 items-center rounded-full bg-(--ink) px-6 text-[15px] font-medium text-(--wash-ink) max-md:mt-5 md:inline-flex [@media(min-height:700px)]:inline-flex"
                  style={{ "--wash-ink": wash.darkInk ? "#fff" : "#1d1d1f" } as CSSProperties}
                >
                  {buttonLabel}
                </Link>
              )}
            </div>
          </div>

          {/* Facts, read off the back of the bag. */}
          <div
            data-active={chapter === "facts" && f !== null}
            className="story-step story-drift-fact container-lens absolute inset-x-0 top-20 md:top-1/2 md:-translate-y-1/2"
          >
            {f && (
              <div key={fact} className="story-rise max-w-[min(520px,40vw)] max-md:max-w-none">
                <p className="text-[15px] font-medium text-(--soft)">{f.label}</p>
                <p className="mt-1 text-[clamp(44px,min(6.6vw,12svh),110px)] leading-[0.9] font-extrabold tracking-[-0.055em] text-balance">
                  {f.value}
                </p>
                <div className="mt-6 flex max-w-[200px] gap-1.5" aria-hidden>
                  {coffee.facts.map((_, i) => (
                    <span
                      key={i}
                      className={`h-1 flex-1 rounded-full ${i <= fact ? "bg-current" : "bg-current/20"}`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Storm: the tasting notes, quietly. */}
          <p
            data-active={chapter === "storm"}
            className="story-step absolute inset-x-0 bottom-10 text-center text-[15px] font-medium text-(--soft)"
          >
            {coffee.notes.join(" · ")}
          </p>

          {/* Brew: each word lights up as the scene reaches it. */}
          <div
            data-active={chapter === "brew"}
            style={{ "--td": `var(--t-brew)` } as CSSProperties}
            className="story-step story-drift container-lens absolute inset-x-0 top-20 md:top-1/2 md:-translate-y-1/2"
          >
            {brew.eyebrow && (
              <p className="text-[14px] font-medium text-(--soft)">{brew.eyebrow}</p>
            )}
            <p className="mt-2 text-[clamp(26px,min(6.6vw,11svh),104px)] leading-[0.92] font-extrabold tracking-[-0.055em] whitespace-nowrap max-md:text-[7.4vw]">
              {brew.steps.map((step, i) => (
                <span
                  key={step.word}
                  className={`transition-opacity duration-500 max-md:mr-[0.25em] md:block ${i === brewStep ? "opacity-100" : "opacity-25"}`}
                >
                  {step.word}
                </span>
              ))}
            </p>
            {/* On tablets the ceremony stands close: the line keeps to the left third. */}
            <p className="mt-4 max-w-[30ch] text-[16px] leading-snug text-(--soft) md:mt-6 md:max-w-[min(30ch,34vw)] md:text-[19px]">
              {brew.steps[brewStep]?.line}
            </p>
          </div>

          {/* Lineup: every coffee, to pick one and buy. */}
          <div
            data-active={chapter === "lineup" && opening < 0}
            className="story-step absolute inset-x-0 top-16 text-center md:top-20"
          >
            <p className="text-[clamp(32px,min(5vw,7.5svh),72px)] leading-[0.95] font-extrabold tracking-[-0.055em]">
              {lineupTitle.trim() ||
                `${NUMBER_WORDS[n] ?? n} ${n === 1 ? "coffee" : "coffees"}. One roastery.`}
            </p>
            {roasts.length > 1 && (
              <div
                className="mt-5 flex justify-center gap-2"
                role="group"
                aria-label="Filter by roast"
              >
                {[null, ...roasts].map((r) => (
                  <button
                    key={r ?? "all"}
                    type="button"
                    aria-pressed={filter === r}
                    onClick={() => setFilter(r)}
                    className={`h-9 rounded-full px-4 text-[14px] font-medium transition-colors ${filter === r ? "bg-[#1d1d1f] text-white" : "bg-black/5 hover:bg-black/10"}`}
                  >
                    {r ? ROAST_NAME[r] : "All"}
                  </button>
                ))}
              </div>
            )}
          </div>
          {chapter === "lineup" &&
            coffees.map((c, i) => {
              const slot = line.slots[i];
              if (!slot) return null;
              const dim = filter !== null && c.roast !== filter;
              return (
                <button
                  key={c.slug}
                  type="button"
                  data-leaves-page
                  aria-label={`${clean(c.name)}, ${c.roastLabel}. Open`}
                  // Not `disabled`: that would drop keyboard focus to the page while it opens.
                  aria-disabled={opening >= 0}
                  onPointerEnter={() => {
                    setPicked(i);
                    router.prefetch(`/beans/${c.slug}`);
                  }}
                  onPointerLeave={() => setPicked((p) => (p === i ? -1 : p))}
                  onFocus={() => setPicked(i)}
                  onBlur={() => setPicked((p) => (p === i ? -1 : p))}
                  onClick={() => {
                    if (opening >= 0) return;
                    live.current.opening = i;
                    live.current.openAt = 0;
                    setOpening(i);
                  }}
                  className={`story-rise absolute flex flex-col items-center justify-start rounded-3xl pb-1 text-center transition-opacity duration-500 focus-visible:outline-2 ${opening >= 0 ? "pointer-events-none opacity-0" : dim ? "opacity-35" : ""}`}
                  style={{
                    left: view.w / 2 + slot.x - (line.colW - 8) / 2,
                    top: view.h / 2 - slot.y - line.size * 0.55,
                    // The whole column: names and prices get room to stay on one or two lines.
                    width: line.colW - 8,
                    height: line.size * 1.1 + 70,
                    // Every label starts at its bag's base, however many lines it takes.
                    paddingTop: line.size * 1.1,
                  }}
                >
                  <span className="text-[16px] font-semibold">{clean(c.name)}</span>
                  {/* Roast and price on lines of their own: two lines on every screen (layout.ts
                      leaves room for exactly that), never a price broken across two. */}
                  <span className="text-[13px] leading-snug text-(--soft)">{c.roastLabel}</span>
                  {c.fromPriceCents !== null && (
                    <span className="text-[13px] leading-snug text-(--soft)">
                      From {formatEtb(c.fromPriceCents)}
                    </span>
                  )}
                </button>
              );
            })}

          {/* As the chosen bag draws the visitor in: its colour fills the screen. */}
          {opening >= 0 && (
            <div
              aria-hidden
              className="story-cover pointer-events-none absolute inset-0"
              style={washStyle(washFor(coffees[opening].bagColor))}
            />
          )}
        </div>
      </section>
    </>
  );
}

/** "There is more below", on the story's first screen only, once the 3D is there; a click or
 * tap goes to the next stop. Wide screens: the word over a thin line with a bead running down
 * it. Phones and tablets (compact): one small line at the bottom, its arrow nudging up. It
 * says "Swipe up" to fingers and "Scroll" to a mouse (and, to screen readers, what for). */
function ScrollCue({
  active,
  onClick,
  className,
  compact = false,
}: {
  active: boolean;
  onClick: () => void;
  className: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <button
        type="button"
        data-active={active}
        onClick={onClick}
        className={`story-step story-cue flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] leading-4 font-medium text-(--soft) ${className}`}
      >
        <svg viewBox="0 0 16 16" className="story-cue-nudge size-3" aria-hidden>
          <path
            d="M3.5 10l4.5-4.5 4.5 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="pointer-fine:hidden">Swipe up</span>
        <span className="hidden pointer-fine:inline">Scroll</span>
        <span className="sr-only"> to continue the story</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      data-active={active}
      onClick={onClick}
      className={`story-step story-cue flex flex-col items-center gap-2 rounded-full px-3 pt-1 pb-0.5 text-[13px] font-medium text-(--soft) hover:text-(--ink) ${className}`}
    >
      <span>
        Scroll<span className="sr-only"> to continue the story</span>
      </span>
      <span aria-hidden className="story-cue-line h-9 w-px bg-current/30" />
    </button>
  );
}

function Arrow({ left }: { left?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={`size-4 ${left ? "rotate-180" : ""}`} aria-hidden>
      <path
        d="M6 3l5 5-5 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The still version (reduced motion, or no WebGL): each coffee on its own colour, with its
 * picture, details and a link to buy it.
 */
function StoryStill({
  coffees,
  eyebrow,
  title,
  text,
}: {
  coffees: StoryStageCoffee[];
  eyebrow: string;
  title: string;
  text: string;
}) {
  return (
    <section aria-label={title}>
      <div className="container-lens py-20 md:py-28">
        {eyebrow && <p className="text-ash mb-2 text-[15px] font-medium">{eyebrow}</p>}
        <h2 className="max-w-[16ch] text-[clamp(36px,5vw,64px)] leading-[1] font-semibold tracking-[-0.045em]">
          {title}
        </h2>
        {text && <p className="text-ash mt-4 max-w-[46ch] text-[17px] leading-[1.5]">{text}</p>}
      </div>
      {coffees.map((c) => {
        const w = washFor(c.bagColor);
        return (
          <div
            key={c.slug}
            style={{ ...washStyle(w), color: w.darkInk ? "#1d1d1f" : "#fff" }}
            className="py-16 md:py-24"
          >
            <div className="container-lens grid items-center gap-10 md:grid-cols-[1fr_minmax(0,320px)]">
              <div>
                <p className="text-[14px] font-medium opacity-70">{c.roastLabel}</p>
                <h3 className="mt-2 text-[clamp(44px,6vw,88px)] leading-[0.95] font-semibold tracking-[-0.05em]">
                  {clean(c.name)}.
                </h3>
                {c.tagline && <p className="mt-3 text-[19px] font-medium">{c.tagline}</p>}
                {c.facts.length > 0 && (
                  <dl className="mt-8 grid max-w-[520px] grid-cols-2 gap-x-6 gap-y-4">
                    {c.facts.map((f) => (
                      <div key={f.label}>
                        <dt className="text-[13px] opacity-70">{f.label}</dt>
                        <dd className="mt-0.5 text-[17px] font-medium">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <Link
                  href={`/beans/${c.slug}`}
                  className="mt-8 inline-flex h-11 items-center rounded-full bg-current px-6 text-[15px] font-medium"
                >
                  <span style={{ color: w.darkInk ? "#fff" : "#1d1d1f" }}>
                    Buy {clean(c.name)}
                    {c.fromPriceCents !== null && ` · from ${formatEtb(c.fromPriceCents)}`}
                  </span>
                </Link>
              </div>
              <FlatBag
                name={c.name}
                words={c.product.details.bag}
                bagColor={c.bagColor}
                roastLabel={c.roastLabel}
              />
            </div>
          </div>
        );
      })}
    </section>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true" fill="currentColor">
      <rect x="3.5" y="2.5" width="3" height="11" rx="1" />
      <rect x="9.5" y="2.5" width="3" height="11" rx="1" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true" fill="currentColor">
      <path d="M4.5 2.8v10.4a.8.8 0 0 0 1.2.7l8.6-5.2a.8.8 0 0 0 0-1.4L5.7 2.1a.8.8 0 0 0-1.2.7Z" />
    </svg>
  );
}

/**
 * The bag as a flat card, for when the 3D can't run: the same design (its colour, the gold LENS
 * wordmark, COFFEE and its name), never the old picture.
 */
export function FlatBag({
  name,
  bagColor,
  roastLabel,
  words: typed,
  className = "",
}: {
  name: string;
  bagColor: string;
  roastLabel: string;
  /** The words staff changed on this coffee's bag. */
  words?: TypedBagWords;
  className?: string;
}) {
  const print = bagPrint(bagColor);
  const words = bagWords({ name, roastLabel, words: typed });
  return (
    <div
      aria-hidden
      style={{ background: print.body, color: print.ink }}
      className={`relative flex aspect-[1/1.62] w-full max-w-[300px] flex-col items-center overflow-hidden rounded-[28px] px-6 pt-[22%] ${className}`}
    >
      <span className="absolute inset-x-0 top-[7%] h-px bg-current opacity-60" />
      <Wordmark className="text-[clamp(28px,4vw,44px)]" />
      <span className="mt-3 text-center text-[11px] font-medium tracking-[0.5em]">
        {words.underLogo.toUpperCase()}
      </span>
      <span className="mt-6 text-center text-[17px] font-bold tracking-[0.12em]">
        {words.name.toUpperCase()}
      </span>
      <span className="mt-1 text-[11px] tracking-[0.18em] opacity-80">
        {roastLabel.toUpperCase()}
      </span>
      <svg
        viewBox="0 0 100 60"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-[30%] w-full"
      >
        <path d="M-2 52 Q 48 40 102 18" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M30 62 Q 70 50 102 38" fill="none" stroke="currentColor" strokeWidth="0.7" />
      </svg>
    </div>
  );
}
