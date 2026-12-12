/**
 * The homepage story's chapters, in screen heights of scrolling. Shared by the page (which text
 * shows) and the 3D scene (where everything is), so the two never drift apart.
 *
 *   ring    the bags turn on a ring; each coffee washes the page in its colour
 *   step    the front bag steps out: name, notes, taste
 *   facts   the bag turns its back; region, altitude, process, variety, one at a time
 *   storm   the bag in a storm of beans and its notes, "Coffee Arabica" wrapped round it
 *   brew    the beans grind, go into the jebena, and pour into the cini
 *   lineup  every coffee in a row, to pick one and buy
 */

export type ChapterName = "ring" | "step" | "facts" | "storm" | "brew" | "lineup";

export interface Chapter {
  name: ChapterName;
  start: number;
  end: number;
}

const LENGTH: Record<Exclude<ChapterName, "facts">, number> = {
  ring: 1.3,
  step: 1.3,
  storm: 1.9,
  brew: 2.8,
  lineup: 1.4,
};
/** Scrolling per fact on the back of the bag. */
export const PER_FACT = 0.95;

export interface Timeline {
  chapters: Chapter[];
  /** Total scrolling, in screen heights (the section is this plus one screen tall). */
  total: number;
  at(name: ChapterName): Chapter;
}

/** The chapters staff can switch off in the admin (the ring always plays: it is the way in). */
export const OPTIONAL_CHAPTERS = ["step", "facts", "storm", "brew", "lineup"] as const;

/**
 * The story's chapters. `hidden` ones take no scrolling at all (length 0): they are skipped,
 * and the section is that much shorter.
 */
export function timeline(facts: number, hidden: readonly ChapterName[] = []): Timeline {
  const order: ChapterName[] = ["ring", "step", "facts", "storm", "brew", "lineup"];
  let t = 0;
  const chapters = order.map((name) => {
    const off = name !== "ring" && hidden.includes(name);
    const len = off ? 0 : name === "facts" ? Math.max(1, facts) * PER_FACT : LENGTH[name];
    const c = { name, start: t, end: t + len };
    t += len;
    return c;
  });
  const byName = new Map(chapters.map((c) => [c.name, c]));
  return { chapters, total: t, at: (name) => byName.get(name)! };
}

/** How far through chapter c scroll position s is (0…1). A hidden (empty) chapter is 0 before
 * its place and 1 from it on, never a division by zero. */
export function progress(c: Chapter, s: number): number {
  const len = c.end - c.start;
  if (len <= 0) return s >= c.end ? 1 : 0;
  return Math.min(1, Math.max(0, (s - c.start) / len));
}

/** The chapter at scroll position s (screen heights), and how far through it (0…1). Hidden
 * chapters are never it. */
export function chapterAt(tl: Timeline, s: number): { chapter: Chapter; t: number } {
  const shown = tl.chapters.filter((c) => c.end > c.start);
  const chapter = shown.find((c) => s < c.end) ?? shown[shown.length - 1];
  return { chapter, t: progress(chapter, s) };
}

/**
 * Which fact (0-based) is showing at scroll position s, or -1 outside the facts chapter.
 * `facts` is this coffee's own count: the chapter (sized for the coffee with the most) is
 * shared out evenly, so a coffee with fewer facts holds each one longer, never shows a gap.
 */
export function factAt(tl: Timeline, s: number, facts: number): number {
  const c = tl.at("facts");
  if (s < c.start || s >= c.end || facts <= 0) return -1;
  return Math.min(facts - 1, Math.floor((s - c.start) / factLength(tl, facts)));
}

/** Scrolling per fact for a coffee with this many facts. */
export function factLength(tl: Timeline, facts: number): number {
  // (0 when the facts chapter is hidden.)
  const c = tl.at("facts");
  return (c.end - c.start) / Math.max(1, facts);
}

/** Where the brew's three words change (fractions of the brew chapter; the page and the steps). */
export const BREW_WORDS_AT = [0.3, 0.52] as const;

/**
 * The story's stops, in screen heights: where one swipe on a phone takes you (see story-stage).
 * One per moment the story holds still to be read: the ring at the start, the bag stepping out,
 * each fact (`facts`: the coffee in front's own count), the storm, each of the brew's three
 * words, and the lineup at the end. Hidden chapters have none.
 */
export function storyStops(tl: Timeline, facts: number): number[] {
  const stops: number[] = [];
  const mid = (c: Chapter, at = 0.5) => c.start + (c.end - c.start) * at;
  for (const c of tl.chapters) {
    if (c.end <= c.start) continue;
    if (c.name === "ring") stops.push(c.start);
    else if (c.name === "facts") {
      const each = factLength(tl, facts);
      const n = Math.max(1, facts);
      for (let i = 0; i < n; i++) stops.push(c.start + each * (i + 0.5));
    } else if (c.name === "brew") {
      const [a, b] = BREW_WORDS_AT;
      stops.push(mid(c, a / 2), mid(c, (a + b) / 2), mid(c, (b + 1) / 2));
    } else if (c.name === "lineup") stops.push(c.end);
    else stops.push(mid(c));
  }
  return stops;
}

/**
 * The stop one swipe goes to from scroll position s (`dir` 1 = on, -1 = back), or null past the
 * first or last (the page scrolls on as usual there). A position between stops goes to the next
 * one that way.
 */
export function nextStop(stops: readonly number[], s: number, dir: 1 | -1): number | null {
  const near = 0.02;
  if (dir > 0) return stops.find((t) => t > s + near) ?? null;
  for (let i = stops.length - 1; i >= 0; i--) if (stops[i] < s - near) return stops[i];
  return null;
}
