"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { CatalogProduct } from "@/api/types";
import type { BagInfo } from "@/components/site/story/bag";
import type { BagViewer } from "@/components/site/story/bag-viewer";
import { bagInfoFor, storyCoffee } from "@/components/site/story/coffee-data";
import { useWebgl, washStyle } from "@/components/site/story/hooks";
import { washFor } from "@/components/site/story/palette";
import { StoryLoader } from "@/components/site/story/story-loader";
import { FlatBag } from "@/components/site/story/story-stage";

/** Form fields printed on the bag's back: editing one turns it round. */
const ON_THE_BACK = new Set([
  "region",
  "altitude",
  "process",
  "variety",
  "brewMethods",
  "bag.grown",
  "bag.arabica",
  "bag.roasted",
  "bag.brewTitle",
  "bag.storage",
  "bag.roastedOn",
]);

/** The words must stop changing this long (ms) before the bag is painted again. */
const PAUSE = 250;

/**
 * The coffee being edited in the admin, as its 3D bag: painted again as its words change, and
 * turned to the side the field in hand is printed on.
 */
export function BagPreview({ coffee, field }: { coffee: CatalogProduct; field: string | null }) {
  const c = storyCoffee(coffee);
  const info = bagInfoFor(c);
  const wanted = JSON.stringify(info);
  const gl = useWebgl();
  const [failed, setFailed] = useState(false);
  const still = !gl || failed;
  const [ready, setReady] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const live = useRef({ wanted, back: false, changed: () => {} });
  const back = field === null ? null : ON_THE_BACK.has(field);

  useEffect(() => {
    live.current.wanted = wanted;
    live.current.changed();
  }, [wanted]);
  useEffect(() => {
    if (back !== null) live.current.back = back;
  }, [back]);

  useEffect(() => {
    const host = hostRef.current;
    if (still || !host) return;
    let disposed = false;
    let viewer: BagViewer | null = null;
    let free = () => {};
    let raf = 0;
    let timer = 0;
    let busy = false;
    let shown = "";
    let turn = live.current.back ? 1 : 0;
    let last = performance.now();

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!viewer) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      turn += ((live.current.back ? 1 : 0) - turn) * (1 - Math.exp(-dt * 6));
      const size = Math.min(viewer.height * 0.86, viewer.width * 1.35);
      const ry = -0.22 + Math.PI * turn + Math.sin(now / 2600) * 0.05 + turn * 0.12;
      const pose = { x: 0, y: 0, z: 0, size, rx: 0.03, ry, rz: 0 };
      viewer.render({ poses: [pose], open: [0], pointer: { x: 0, y: 0, in: false } });
    };

    /** Paint the bag as it should be now (and again, if it changed meanwhile). */
    const paint = async () => {
      if (busy) return;
      busy = true;
      try {
        while (!disposed && live.current.wanted !== shown) {
          const next = live.current.wanted;
          const bag = JSON.parse(next) as BagInfo;
          const fontFamily = getComputedStyle(document.body).fontFamily;
          await document.fonts.load(`800 188px ${fontFamily}`).catch(() => []);
          const [{ createBagViewer }, api, { paintingDrafts }] = await Promise.all([
            import("@/components/site/story/bag-viewer"),
            import("@/components/site/story/shared-3d"),
            import("@/components/site/story/art-cache"),
          ]);
          paintingDrafts();
          // The bag before this one goes first (its last picture stays on screen meanwhile), so
          // a long edit never piles up pictures in the graphics memory.
          viewer = null;
          free();
          free = () => {};
          const shared = await api.getShared3D({ bags: [bag], fontFamily, phone: false });
          if (disposed) return;
          const canvas = api.attachCanvas(shared, host);
          // The browser took the graphics away: start again from nothing.
          const onLost = (e: Event) => {
            e.preventDefault();
            viewer = null;
            free = () => {};
            shown = "";
            api.resetShared(shared);
            if (!disposed) live.current.changed();
          };
          canvas.addEventListener("webglcontextlost", onLost, { once: true });
          const built = await createBagViewer({
            shared,
            bags: [bag],
            phone: false,
            keepPicture: true,
          });
          free = () => {
            canvas.removeEventListener("webglcontextlost", onLost);
            built.dispose();
            api.forgetBag(shared, bag);
          };
          if (disposed) return free();
          viewer = built;
          shown = next;
          setReady(true);
        }
      } catch {
        if (!disposed) setFailed(true);
      } finally {
        busy = false;
      }
    };
    live.current.changed = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void paint(), PAUSE);
    };
    void paint();
    raf = requestAnimationFrame(tick);
    const resizeObserver = new ResizeObserver(() => viewer?.resize());
    resizeObserver.observe(host);
    const latest = live.current;
    return () => {
      disposed = true;
      latest.changed = () => {};
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      viewer = null;
      free();
    };
  }, [still]);

  const wash = washFor(info.bagColor);
  return (
    <div
      style={{ "--ink": wash.darkInk ? "#1d1d1f" : "#ffffff" } as CSSProperties}
      className="relative h-svh overflow-hidden text-(--ink)"
    >
      <div aria-hidden className="absolute inset-0" style={washStyle(wash)} />
      <div aria-hidden className="story-grain pointer-events-none absolute inset-0" />
      {still ? (
        <div className="absolute inset-0 grid place-items-center p-10">
          <FlatBag
            name={c.name}
            words={info.words}
            bagColor={c.bagColor}
            roastLabel={c.roastLabel}
          />
        </div>
      ) : (
        <>
          <div ref={hostRef} aria-hidden data-ready={ready} className="absolute inset-0" />
          <StoryLoader ready={ready} progress={ready ? 1 : 0.5} />
        </>
      )}
    </div>
  );
}
