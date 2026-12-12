"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { mixHex, type Wash } from "./palette";
import { webglAvailable } from "./webgl";

/* Small pieces shared by the 3D pages (the homepage story, /beans, a coffee's page). */

/** A media query as state (false on the server). */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

let glChecked: boolean | null = null;
/** Whether WebGL 2 works here (checked once; true on the server). */
export function useWebgl() {
  return useSyncExternalStore(
    () => () => {},
    () => (glChecked ??= webglAvailable()),
    () => true,
  );
}

/** The page colour behind the 3D: lighter in the middle, deeper at the edges, darker corners. */
export const washStyle = (w: Wash): CSSProperties => ({
  background: [
    // Darker corners.
    `radial-gradient(140% 110% at 50% 45%, transparent 50%, rgb(0 0 0 / ${w.darkInk ? 0.07 : 0.34}) 100%)`,
    // A floor: the bottom of the room a little deeper than the top.
    `linear-gradient(to bottom, transparent 50%, rgb(0 0 0 / ${w.darkInk ? 0.04 : 0.2}) 100%)`,
    // The colour itself, lit from the middle.
    `radial-gradient(115% 90% at 50% 42%, ${w.centre} 0%, ${mixHex(w.centre, w.edge, 0.45)} 42%, ${w.edge} 100%)`,
  ].join(", "),
});
