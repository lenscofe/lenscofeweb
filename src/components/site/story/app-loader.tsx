"use client";

import { useEffect, useState } from "react";
import type { BagInfo } from "./bag";
import { useMedia, useWebgl } from "./hooks";
import { whenPages3DReady } from "./page-ready";
import { LoadingScreen } from "./story-loader";

/** Once shown and closed, it isn't shown again in this visit (client navigation keeps it off). */
let loadedOnce = false;
/** The pages' phone layout (as in useMedia calls across the story). */
const PHONE = "(max-width: 767px)";
/** Marked by the site layout's first script: this build's pictures are kept in the browser. */
const returning = () => document.documentElement.hasAttribute("data-returning");

/**
 * The visit's loading screen, on whichever page someone arrives: it loads the shared 3D once
 * (the 3D code, the light, every coffee's bags and their textures), waits for the page's own 3D,
 * then opens onto it. After that every page with 3D shows at once.
 *
 * Never shown where 3D can't run or for reduced motion; never longer than 20 seconds. Not shown
 * to a returning visitor whose pictures are kept from an earlier visit (the site layout marks
 * them before the first paint): the page shows at once while everything loads behind it.
 */
export function AppLoader({ bags }: { bags: BagInfo[] }) {
  const gl = useWebgl();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [screen, setScreen] = useState<"on" | "leaving" | "off">(() => (loadedOnce ? "off" : "on"));
  const [progress, setProgress] = useState(0);
  const skip = !gl || reduced;

  // Load everything once.
  useEffect(() => {
    if (screen !== "on") return;
    let cancelled = false;
    const quiet = skip || returning();
    const leave = (delay: number) =>
      window.setTimeout(() => {
        if (cancelled) return;
        loadedOnce = true;
        setScreen(quiet ? "off" : "leaving");
      }, delay);
    if (skip) {
      const t = leave(0);
      return () => window.clearTimeout(t);
    }
    // (Returning: the screen is hidden from the first paint by CSS, and nothing is locked; the
    // loading below still runs, so every page is instant after.)
    const safety = leave(20000);
    void (async () => {
      try {
        const fontFamily = getComputedStyle(document.body).fontFamily;
        await Promise.all([
          document.fonts.ready,
          document.fonts.load(`800 188px ${fontFamily}`).catch(() => []),
          document.fonts.load(`900 200px ${fontFamily}`).catch(() => []),
        ]);
        if (cancelled) return;
        setProgress(0.04);
        // The 3D code for every page, downloaded together.
        const [api] = await Promise.all([
          import("./shared-3d"),
          import("./story-scene"),
          import("./bag-viewer"),
        ]);
        if (cancelled) return;
        setProgress(0.12);
        await api.getShared3D({
          bags,
          fontFamily,
          // Read now, not from the first render: on the server, and so in that render, every
          // screen counts as a computer's, and building that engine on a phone is wasted.
          phone: window.matchMedia(PHONE).matches,
          onProgress: (p) => {
            if (!cancelled) setProgress((prev) => Math.max(prev, 0.12 + p * 0.78));
          },
        });
        // Every coffee is painted: keep the pictures for the next visit.
        api.finishArt();
      } catch {
        // Whatever failed here, the page under the screen builds (or falls back) on its own.
      }
      if (cancelled) return;
      // Then the page's own 3D (it builds quickly now: everything is ready).
      await whenPages3DReady(6000);
      if (cancelled) return;
      setProgress(1);
      window.clearTimeout(safety);
      leave(450);
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(safety);
    };
    // Runs once, when the screen first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skip]);

  // The iris closes, then the screen is gone.
  useEffect(() => {
    if (screen !== "leaving") return;
    const t = window.setTimeout(() => setScreen("off"), 950);
    return () => window.clearTimeout(t);
  }, [screen]);

  // While it is up, the page behind can't be scrolled, focused or read out.
  useEffect(() => {
    if (screen !== "on" || skip || returning()) return;
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    const behind = [document.getElementById("main"), document.querySelector("header")].filter(
      (el): el is HTMLElement => el !== null,
    );
    for (const el of behind) el.inert = true;
    return () => {
      html.style.overflow = overflow;
      for (const el of behind) el.inert = false;
    };
  }, [screen, skip]);

  if (screen === "off") return null;
  return <LoadingScreen progress={progress} leaving={screen === "leaving"} />;
}
