import { describe, expect, it } from "vitest";
import { bagPrint, luminance, mixHex, washFor } from "./palette";
import { brewIcon, processIcon, smallestBag } from "./print-art";
import { lineupLayout } from "./layout";
import {
  BREW_WORDS_AT,
  chapterAt,
  factAt,
  factLength,
  nextStop,
  progress,
  storyStops,
  timeline,
} from "./timeline";

describe("story palette", () => {
  it("gives a light bag a pale wash with dark text, and a dark bag a deep wash with light text", () => {
    const light = washFor("#C9A27A");
    expect(light.darkInk).toBe(true);
    expect(luminance(light.centre)).toBeGreaterThan(luminance("#C9A27A"));

    const dark = washFor("#3B2418");
    expect(dark.darkInk).toBe(false);
    expect(luminance(dark.centre)).toBeGreaterThan(luminance("#3B2418"));
    expect(luminance(dark.edge)).toBeLessThan(luminance(dark.centre));
  });
});

describe("bag print", () => {
  it("prints each bag in its own colour: gold foil on dark bags, bronze on light ones", () => {
    expect(bagPrint("#C9A27A")).toMatchObject({ body: "#C9A27A", light: true, foil: true });
    expect(bagPrint("#2A1A12")).toMatchObject({ body: "#2A1A12", light: false, ink: "#c8a96a" });
    // A broken colour falls back instead of throwing.
    expect(bagPrint("brown").body).toBe("#3b2418");
  });

  it("prints a coffee's smallest real bag", () => {
    const v = (...g: number[]) => ({ variants: g.map((sizeGrams) => ({ sizeGrams })) });
    expect(smallestBag(v(500, 250, 1000))).toBe("250 g");
    expect(smallestBag(v(1000, 2000))).toBe("1 kg");
    expect(smallestBag(v(1500))).toBe("1.5 kg");
    expect(smallestBag(v())).toBeNull();
  });

  it("picks an icon for each brew method and process, a cup or leaf when unknown", () => {
    expect(
      ["Pour-over", "Jebena", "French press", "Espresso", "Moka pot", "Siphon"].map(brewIcon),
    ).toEqual(["dripper", "jebena", "press", "espresso", "moka", "cup"]);
    expect(["Washed", "Natural", "Honey", "Anaerobic"].map(processIcon)).toEqual([
      "drop",
      "sun",
      "honey",
      "leaf",
    ]);
  });
});

describe("story timeline", () => {
  it("runs the chapters in order without gaps", () => {
    const tl = timeline(4);
    expect(tl.chapters.map((c) => c.name)).toEqual([
      "ring",
      "step",
      "facts",
      "storm",
      "brew",
      "lineup",
    ]);
    for (let i = 1; i < tl.chapters.length; i++) {
      expect(tl.chapters[i].start).toBe(tl.chapters[i - 1].end);
    }
    expect(tl.total).toBe(tl.chapters[tl.chapters.length - 1].end);
  });

  it("finds the chapter and fact at a scroll position", () => {
    const tl = timeline(3);
    expect(chapterAt(tl, 0).chapter.name).toBe("ring");
    expect(chapterAt(tl, tl.total + 5).chapter.name).toBe("lineup");
    expect(chapterAt(tl, tl.total + 5).t).toBe(1);
    const facts = tl.at("facts");
    expect(factAt(tl, facts.start, 3)).toBe(0);
    expect(factAt(tl, facts.end - 0.01, 3)).toBe(2);
    expect(factAt(tl, facts.start - 0.01, 3)).toBe(-1);
    // No facts: the chapter still exists (one step long) but shows none.
    expect(factAt(timeline(0), timeline(0).at("facts").start, 0)).toBe(-1);
  });

  it("shares the facts chapter out among a coffee's own facts", () => {
    // The chapter is sized for the coffee with four facts; one with two holds each for half.
    const tl = timeline(4);
    const c = tl.at("facts");
    const mid = (c.start + c.end) / 2;
    expect(factAt(tl, mid - 0.01, 2)).toBe(0);
    expect(factAt(tl, mid + 0.01, 2)).toBe(1);
    expect(factAt(tl, c.end - 0.01, 2)).toBe(1);
    expect(factLength(tl, 2)).toBeCloseTo((c.end - c.start) / 2);
  });
});

describe("hidden chapters", () => {
  it("take no scrolling, are never the current chapter, and never divide by zero", () => {
    const all = timeline(4);
    const tl = timeline(4, ["storm", "lineup"]);
    const storm = tl.at("storm");
    expect(storm.end - storm.start).toBe(0);
    expect(tl.total).toBeCloseTo(
      all.total -
        (all.at("storm").end - all.at("storm").start) -
        (all.at("lineup").end - all.at("lineup").start),
    );
    for (let s = 0; s <= tl.total + 1; s += 0.05) {
      expect(["storm", "lineup"]).not.toContain(chapterAt(tl, s).chapter.name);
    }
    // Past the end: the last shown chapter, not the hidden lineup.
    expect(chapterAt(tl, tl.total + 3).chapter.name).toBe("brew");
    expect(progress(storm, storm.start - 0.1)).toBe(0);
    expect(progress(storm, storm.start)).toBe(1);
    expect(Number.isFinite(progress(storm, storm.start))).toBe(true);
  });

  it("never hide the ring", () => {
    const tl = timeline(4, ["ring" as never]);
    expect(tl.at("ring").end).toBeGreaterThan(0);
  });
});

describe("mixHex", () => {
  it("mixes two colours in steps", () => {
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#ff0000", "#0000ff", 0.25)).toBe("#bf0040");
  });
});

describe("lineupLayout", () => {
  const extent = (l: ReturnType<typeof lineupLayout>, h: number) =>
    l.slots.map((p) => {
      // A bag's button runs from 0.55 bag heights above its centre to 0.55 below plus the label.
      const top = h / 2 - p.y - l.size * 0.55;
      return { top, bottom: top + l.size * 1.1 + 70 };
    });

  it("keeps every bag and label below the heading and on screen", () => {
    for (const [w, h, phone] of [
      [390, 664, true],
      [360, 640, true],
      [390, 844, true],
      [1440, 900, false],
      [1280, 680, false],
    ] as const) {
      for (const n of [1, 3, 4, 5]) {
        const l = lineupLayout(w, h, n, phone);
        expect(l.slots).toHaveLength(n);
        for (const e of extent(l, h)) {
          expect(e.top).toBeGreaterThanOrEqual(phone ? 200 - 0.5 : 150);
          expect(e.bottom).toBeLessThanOrEqual(h - (phone ? 44 : 40) + 0.5);
        }
        // A bag (about 0.65 as wide as it is tall) fits its column, so neighbours never touch.
        expect(l.size * 0.65).toBeLessThan(l.colW);
      }
    }
  });
});

describe("story stops (one swipe each on phones)", () => {
  it("has the ring, step, each fact, storm, three brew words and the lineup, in order", () => {
    const tl = timeline(4);
    const stops = storyStops(tl, 4);
    expect(stops).toHaveLength(1 + 1 + 4 + 1 + 3 + 1);
    expect(stops[0]).toBe(0);
    expect(stops[stops.length - 1]).toBe(tl.total);
    for (let i = 1; i < stops.length; i++) expect(stops[i]).toBeGreaterThan(stops[i - 1]);
    // Each fact's stop shows that fact; each brew stop shows its own word.
    for (let i = 0; i < 4; i++) expect(factAt(tl, stops[2 + i], 4)).toBe(i);
    const brew = tl.at("brew");
    const words = stops.slice(7, 10).map((s) => {
      const p = progress(brew, s);
      return p < BREW_WORDS_AT[0] ? 0 : p < BREW_WORDS_AT[1] ? 1 : 2;
    });
    expect(words).toEqual([0, 1, 2]);
  });

  it("skips hidden chapters", () => {
    const tl = timeline(4, ["facts", "brew"]);
    expect(storyStops(tl, 4)).toHaveLength(4);
  });

  it("goes one stop each way, and lets the page scroll past the ends", () => {
    const stops = [0, 1, 2.5];
    expect(nextStop(stops, 0, 1)).toBe(1);
    expect(nextStop(stops, 1, -1)).toBe(0);
    expect(nextStop(stops, 1.4, 1)).toBe(2.5);
    expect(nextStop(stops, 1.4, -1)).toBe(1);
    expect(nextStop(stops, -0.5, 1)).toBe(0);
    expect(nextStop(stops, 0, -1)).toBeNull();
    expect(nextStop(stops, 2.5, 1)).toBeNull();
    expect(nextStop(stops, 3.2, -1)).toBe(2.5);
  });
});
