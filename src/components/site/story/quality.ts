/**
 * Keeps the 3D smooth on any device: each second it compares how long frames take with the
 * screen's own pace, lowers the drawing resolution a step when frames fall well behind, and
 * raises it again once they keep up for a while.
 */
export interface Quality {
  /** A weak device: fewer pieces and smaller textures throughout. */
  lite: boolean;
  /** The pixel ratio to draw at now. */
  readonly dpr: number;
  /** Count one frame (seconds since the last); true when the pixel ratio just changed. */
  frame(dt: number): boolean;
}

/** `device`: the screen's pixel ratio. */
export function createQuality(lite: boolean, phone: boolean, device: number): Quality {
  const max = Math.min(device, lite ? 1 : phone ? 1.5 : 2);
  const min = Math.min(max, lite ? 0.6 : 0.75);
  let dpr = max;
  let times: number[] = [];
  let total = 0;
  /**
   * The screen's pace: the quickest frames seen (a tenth of each second's are quicker), never
   * faster than 60 a second (a 120 Hz screen at 60 is smooth enough). A browser holding pages
   * to 30 a second (battery saving) shows steady 30s: that pace is then the screen's, not
   * slowness, and costs no sharpness.
   */
  let pace = Infinity;
  let calm = 0;
  /** Seconds of keeping up needed before going sharper again (longer after each drop). */
  let calmNeeded = 3;
  return {
    lite,
    get dpr() {
      return dpr;
    },
    frame(dt) {
      // Only frames of continuous motion count (a pause between draws is not slowness).
      if (dt <= 0 || dt > 0.1) return false;
      times.push(dt);
      total += dt;
      if (total < 1) return false;
      const average = total / times.length;
      const sorted = times.sort((a, b) => a - b);
      pace = Math.min(pace, Math.max(1 / 60, sorted[Math.floor(sorted.length * 0.1)]));
      times = [];
      total = 0;
      const behind = average / pace;
      if (behind > 1.4 && dpr > min) {
        dpr = Math.max(min, dpr - 0.25);
        calm = 0;
        calmNeeded = Math.min(24, calmNeeded * 2);
        return true;
      }
      if (behind < 1.12) {
        if (++calm >= calmNeeded && dpr < max) {
          dpr = Math.min(max, dpr + 0.25);
          calm = 0;
          return true;
        }
      } else {
        calm = 0;
      }
      return false;
    },
  };
}
