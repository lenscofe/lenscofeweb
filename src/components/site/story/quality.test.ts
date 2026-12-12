import { describe, expect, it } from "vitest";
import { createQuality } from "./quality";

/** Feed `seconds` of frames, `dt` apart (a function for varying frames); the pixel ratio after. */
function run(
  q: ReturnType<typeof createQuality>,
  seconds: number,
  dt: number | ((i: number) => number),
) {
  let t = 0;
  for (let i = 0; t < seconds; i++) {
    const d = typeof dt === "number" ? dt : dt(i);
    q.frame(d);
    t += d;
  }
  return q.dpr;
}

describe("drawing quality", () => {
  it("keeps full sharpness at a steady 60 a second", () => {
    expect(run(createQuality(false, true, 3), 20, 1 / 60)).toBe(1.5);
  });

  it("keeps full sharpness when the browser holds pages to a steady 30 (battery saving)", () => {
    expect(run(createQuality(false, true, 3), 20, 1 / 30)).toBe(1.5);
    expect(run(createQuality(false, false, 2), 20, 1 / 30)).toBe(2);
  });

  it("drops a step at a time when frames fall behind the screen, to its floor", () => {
    // Missing every other frame on a 60 Hz screen.
    const q = createQuality(false, true, 3);
    expect(run(q, 1.05, (i) => (i % 2 ? 1 / 60 : 2 / 60))).toBe(1.25);
    expect(run(q, 10, (i) => (i % 2 ? 1 / 60 : 2 / 60))).toBe(0.75);
  });

  it("recovers on a 60 Hz screen once frames keep up again", () => {
    const q = createQuality(false, true, 3);
    run(q, 2.1, (i) => (i % 2 ? 1 / 60 : 2 / 60));
    expect(q.dpr).toBeLessThan(1.5);
    expect(run(q, 60, 1 / 60)).toBe(1.5);
  });

  it("is never sharper than the device or the weak-device cap", () => {
    expect(run(createQuality(true, true, 3), 10, 1 / 60)).toBe(1);
    expect(run(createQuality(false, false, 1), 10, 1 / 60)).toBe(1);
  });

  it("ignores pauses between draws", () => {
    const q = createQuality(false, true, 3);
    for (let i = 0; i < 50; i++) q.frame(0.5);
    expect(q.dpr).toBe(1.5);
  });
});
