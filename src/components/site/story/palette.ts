/**
 * Colours for the homepage story, worked out from each coffee's own bag colour, so nothing is
 * picked by hand per coffee.
 */

export interface Wash {
  /** Middle of the page (lighter) and its edges (deeper). */
  centre: string;
  edge: string;
  /** The pool of light that follows the 3D (a lighter, warmer tint of the wash). */
  glow: string;
  /** Whether text on it should be dark. */
  darkInk: boolean;
}

export interface BagPrint {
  /** The bag itself. */
  body: string;
  /** The foil: bright gold on dark bags, a deeper bronze on light ones (so it still reads). */
  ink: string;
  foil: boolean;
  /** Small print. */
  soft: string;
  /** A light bag (bronze foil, darker small print). */
  light: boolean;
}

/** How a coffee's bag is printed: in its own colour, with gold or bronze foil. */
export function bagPrint(bagColor: string): BagPrint {
  // "#rrggbb", or the same without its "#"; anything else falls back to a dark brown.
  const hex = /^#?[0-9a-f]{6}$/i.test(bagColor.trim())
    ? `#${bagColor.trim().replace(/^#/, "")}`
    : "#3b2418";
  const [, , l] = toHsl(parseHex(hex));
  const body = hex;
  if (l > 0.5) return { body, ink: "#7a5a26", foil: true, soft: "#5a4636", light: true };
  return { body, ink: "#c8a96a", foil: true, soft: "#9a8a6c", light: false };
}

function parseHex(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x3b2418;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hsl(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  const hex = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v + m)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** A colour part-way from a to b (t 0…1), as hex. Done here, not with CSS color-mix, which
 * older Safari drops (and the whole background with it). */
export function mixHex(a: string, b: string, t: number): string {
  const x = parseHex(a);
  const y = parseHex(b);
  const hex = (i: number) =>
    Math.round(x[i] + (y[i] - x[i]) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(0)}${hex(1)}${hex(2)}`;
}

/** Relative luminance (WCAG) of a hex colour. */
export function luminance(hex: string) {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = parseHex(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * The page colour for a coffee: rich and warm, from its bag colour. A light bag gets a pale wash
 * of its own hue (so the bag still stands out); a dark bag gets a deeper, brighter version of its
 * hue, so the dark bag stands out against it.
 */
export function washFor(bagColor: string): Wash {
  const [h, s, l] = toHsl(parseHex(bagColor));
  if (l > 0.5) {
    const centre = hsl(h, clamp(s * 1.05, 0.28, 0.66), 0.84);
    const edge = hsl(h, clamp(s * 0.95, 0.25, 0.6), 0.64);
    const glow = hsl((h + 352) % 360, clamp(s * 1.2, 0.35, 0.8), 0.93);
    return { centre, edge, glow, darkInk: true };
  }
  // Dark coffees: a deep, saturated room with a warm light in it. The edges lean a little
  // redder and much deeper, so the middle feels lit.
  const centre = hsl(h, clamp(s * 1.5, 0.42, 0.78), clamp(l + 0.25, 0.33, 0.46));
  const edge = hsl((h + 352) % 360, clamp(s * 1.25, 0.35, 0.7), clamp(l * 0.42, 0.04, 0.11));
  const glow = hsl((h + 6) % 360, clamp(s * 1.6, 0.55, 0.9), clamp(l + 0.4, 0.5, 0.62));
  return { centre, edge, glow, darkInk: luminance(centre) > 0.36 };
}

/**
 * The coffee ceremony's room: low and warm, as if lit by the fire under the jebena. Deep brown
 * at the edges, an amber glow where the coffee is being made; the white cini stand out in it.
 */
export const CEREMONY_WASH: Wash = {
  centre: "#6e3d22",
  edge: "#120905",
  glow: "#ffb26b",
  darkInk: false,
};

/** The lineup at the end sits on the site's light mist. */
export const MIST_WASH: Wash = {
  centre: "#fbfbfd",
  edge: "#e8e8ed",
  glow: "#ffffff",
  darkInk: true,
};
