"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { BagViewer, ViewerFrame, ViewerPose } from "./bag-viewer";
import { bagInfoFor } from "./coffee-data";
import { useMedia, useWebgl } from "./hooks";
import { trackPage3D } from "./page-ready";
import type { StoryStageCoffee } from "./story-stage";

/** What a page needs to place its bags: the canvas, how long since the last frame, the pointer. */
export interface BagsFrame {
  width: number;
  height: number;
  /** Seconds since the last frame, and since the bags appeared. */
  dt: number;
  time: number;
  /** Reduced motion: put everything where it ends up, nothing sways. */
  calm: boolean;
  phone: boolean;
  pointer: ViewerFrame["pointer"];
}

/**
 * The coffees' 3D bags for a page beside the story (/roasts, /business): loads the visit's shared
 * 3D into `hostRef` and asks `place` where each bag is on every frame (null hides one). `still`
 * is true where 3D can't run: the page shows its flat bags instead.
 */
export function useBags3D(
  hostRef: RefObject<HTMLElement | null>,
  coffees: StoryStageCoffee[],
  place: (frame: BagsFrame) => (ViewerPose | null)[],
) {
  const phone = useMedia("(max-width: 767px)");
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const gl = useWebgl();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  /** How far the 3D has got, 0…1 (the loading bean fills with it). */
  const [progress, setProgress] = useState(0);
  const still = !gl || failed || coffees.length === 0;

  const placeRef = useRef(place);
  useEffect(() => {
    placeRef.current = place;
  });
  const kickRef = useRef(() => {});
  /** Ask for a frame (with reduced motion the bags only draw when something changed). */
  const kick = useCallback(() => kickRef.current(), []);

  useEffect(() => {
    const host = hostRef.current;
    if (still || !host) return;
    let disposed = false;
    let viewer: BagViewer | null = null;
    let raf = 0;
    let onScreen = true;
    let started = 0;
    let last = performance.now();
    const pointer = { x: 0, y: 0, in: false };
    const open = coffees.map(() => 0);

    const ask = () => {
      if (!raf && viewer && onScreen && !disposed) raf = requestAnimationFrame(tick);
    };
    kickRef.current = ask;
    const tick = () => {
      raf = 0;
      if (!viewer) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!started) started = now;
      const poses = placeRef.current({
        width: viewer.width,
        height: viewer.height,
        dt,
        time: (now - started) / 1000,
        calm: reduced,
        phone,
        pointer: reduced ? { x: 0, y: 0, in: false } : pointer,
      });
      viewer.render({ poses, open, pointer: reduced ? { x: 0, y: 0, in: false } : pointer });
      if (!reduced) ask();
    };

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      pointer.in = true;
    };
    const onLeave = (e: MouseEvent) => {
      if (!e.relatedTarget) pointer.in = false;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("mouseout", onLeave);
    const resizeObserver = new ResizeObserver(() => {
      viewer?.resize();
      ask();
    });
    resizeObserver.observe(host);
    // Off screen: stop drawing.
    const screenObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) ask();
    });
    screenObserver.observe(host);

    // The visit's shared 3D (one renderer for every page; see shared-3d.ts), once loaded.
    let shared: import("./shared-3d").Shared3D | null = null;
    let api: typeof import("./shared-3d") | null = null;
    let viewKey = "";
    /** Finish with this view (kept, when `keep`, for coming back) and give the canvas back. */
    const teardown = (keep: boolean) => {
      // The same bags as /beans: its built view is shared, so going between them builds nothing.
      if (viewer && keep && shared && api) api.parkScene(shared, "lineup", viewKey, viewer);
      else viewer?.dispose();
      viewer = null;
      if (shared && api) {
        shared.renderer.domElement.removeEventListener("webglcontextlost", onLost);
        api.detachCanvas(shared, host);
      }
    };
    // The browser took the WebGL context away: rebuilt at most twice, then the still version.
    let losses = 0;
    let attempt = 0;
    function onLost(e: Event) {
      e.preventDefault();
      attempt++;
      const lostEngine = shared;
      teardown(false);
      if (lostEngine) api?.resetShared(lostEngine);
      setReady(false);
      if (disposed) return;
      if (++losses <= 2) void load();
      else setFailed(true);
    }
    /** Builds still counted as getting ready (released when the page closes). */
    const untrack: (() => void)[] = [];
    const load = async () => {
      const mine = ++attempt;
      const stale = () => disposed || mine !== attempt;
      // The first visit's loading screen waits for this (see app-loader.tsx).
      const settled = trackPage3D();
      untrack.push(settled);
      const report = (p: number) => {
        if (!stale()) setProgress((prev) => Math.max(prev, p));
      };
      setProgress(0);
      try {
        const fontFamily = getComputedStyle(document.body).fontFamily;
        await Promise.all([
          document.fonts.ready,
          document.fonts.load(`800 188px ${fontFamily}`).catch(() => []),
        ]);
        report(0.06);
        const [{ createBagViewer }, shared3D] = await Promise.all([
          import("./bag-viewer"),
          import("./shared-3d"),
        ]);
        api = shared3D;
        report(0.15);
        if (stale()) return;
        const bags = coffees.map(bagInfoFor);
        const got = await shared3D.getShared3D({
          bags,
          fontFamily,
          phone,
          onProgress: (p) => report(0.15 + p * 0.65),
        });
        if (stale()) return;
        shared3D.attachCanvas(got, host).addEventListener("webglcontextlost", onLost);
        shared = got;
        viewKey = JSON.stringify(["viewer", bags, phone]);
        const kept = shared3D.takeScene<BagViewer>(got, "lineup", viewKey);
        if (kept) {
          kept.resize();
          viewer = kept;
        } else {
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
          // Lost while it was being built: handled as any loss, not drawn black.
          if (got.lost) {
            built.dispose();
            onLost(new Event("webglcontextlost"));
            return;
          }
          viewer = built;
        }
        setReady(true);
        ask();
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
      kickRef.current = () => {};
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      screenObserver.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("mouseout", onLeave);
      for (const u of untrack) u();
      teardown(true);
    };
    // The coffees are fixed for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, phone, reduced]);

  return { ready, progress, still, kick, reduced };
}
