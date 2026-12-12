import { hash } from "./bean";

/*
 * Surface detail for the story's objects, painted once into textures: the bag's film (creases
 * where it narrows to the seal, the zip, the bottom seam, the heat-sealed edges) and beads of
 * condensation, on the bag and on the jebena.
 *
 * Everything is a height field turned into a normal map, so it catches the light without extra
 * geometry. Drops are also painted into the colour and surface maps (water darkens the print a
 * little and is glossy, never metal), so the three always line up.
 *
 * Coordinates: u across (0 left … 1 right), v up (0 bottom … 1 top), like the texture's UVs.
 */

export interface Drop {
  u: number;
  v: number;
  /** Radius, as a fraction of the face's width. */
  r: number;
  /** Length of the wet trail it left above it while sliding (fraction of the face's height). */
  trail: number;
  /** Drawn as a real bead that can run down (not painted into the maps). */
  loose?: boolean;
}

/** A small seeded random source. */
function random(seed: number) {
  let i = 0;
  return () => hash(seed * 13.37 + i++ * 1.6180339);
}

/**
 * Condensation for one face: many fine beads, some middling, a few big drops that have run.
 * `aspect` is the face's width over its height (so drops stay round); `amount` scales the count.
 * `keepOut` (v ranges) stays dry: e.g. the seal.
 */
export function condensation(
  seed: number,
  aspect: number,
  amount = 1,
  keepOut: [number, number][] = [],
  /** Drops at least this big (fraction of the width) are loose: real beads, not painted. */
  looseFrom = Infinity,
): Drop[] {
  const rnd = random(seed);
  const drops: Drop[] = [];
  const dry = (v: number) => keepOut.some(([a, b]) => v >= a && v <= b);
  const add = (n: number, rMin: number, rMax: number, trail: () => number, lowBias = 0) => {
    for (let i = 0; i < Math.round(n * amount); i++) {
      const u = 0.03 + rnd() * 0.94;
      // Big drops gather lower down.
      const v = 0.03 + (1 - rnd() ** (1 + lowBias)) * 0.94;
      if (dry(v)) continue;
      // Small beads are many; sizes skew small.
      const r = rMin + (rMax - rMin) * rnd() ** 2;
      const loose = r >= looseFrom;
      // A loose drop's trail is drawn as it runs, not painted.
      drops.push({ u, v, r, trail: loose ? 0 : trail(), loose });
    }
  };
  add(420 * aspect, 0.0025, 0.006, () => 0);
  add(70 * aspect, 0.007, 0.014, () => 0);
  add(9 * aspect, 0.016, 0.026, () => (rnd() < 0.6 ? 0.06 + rnd() * 0.22 : 0), 1.2);
  return drops;
}

export interface FilmOptions {
  /** Texture size in pixels. */
  w: number;
  h: number;
  seed: number;
  /** The face's width over its height, in the world. */
  aspect: number;
  /** Creases where the film gathers towards the seal (the top half). */
  creases?: "panel" | "gusset" | "none";
  /** Height (v) of the press-to-close zip, if this face has one. */
  zip?: number;
  /** The curved seam of the bottom gusset. */
  bottomSeam?: boolean;
  /** Heat-sealed strips down both edges. */
  edgeSeams?: boolean;
  /** Overall gentle waviness, 0…1. */
  wave?: number;
  /** Paper grain and fibres in the relief. */
  paper?: boolean;
  drops?: Drop[];
}

/** The film's normal map (tangent space, as three.js expects). */
export function filmNormal(o: FilmOptions): HTMLCanvasElement {
  const { w, h } = o;
  const H = new Float32Array(w * h);
  const rnd = random(o.seed + 0.5);
  // Pixels per unit of v, and per unit of u: drops and seams are sized in face widths.
  const pxU = w;
  const pxV = h;

  // Broad, soft waviness: a few long waves in random directions.
  const wave = o.wave ?? 1;
  if (wave > 0) {
    const waves = Array.from({ length: 6 }, () => {
      const a = rnd() * Math.PI * 2;
      const k = (2 + rnd() * 6) * Math.PI * 2;
      return { cx: Math.cos(a) * k, cy: Math.sin(a) * k, p: rnd() * 6.28, amp: 0.5 + rnd() };
    });
    // sin(a + b) = sin a·cos b + cos a·sin b: the sines are worked out once per column and
    // once per row, not for every pixel.
    const amp = 0.9 * wave;
    for (const q of waves) {
      const su = new Float32Array(w);
      const cu = new Float32Array(w);
      for (let x = 0; x < w; x++) {
        const a = (x / w) * q.cx * o.aspect;
        su[x] = Math.sin(a);
        cu[x] = Math.cos(a);
      }
      for (let y = 0; y < h; y++) {
        const b = (1 - y / h) * q.cy + q.p;
        const sb = Math.sin(b) * q.amp * amp;
        const cb = Math.cos(b) * q.amp * amp;
        const row = y * w;
        for (let x = 0; x < w; x++) H[row + x] += su[x] * cb + cu[x] * sb;
      }
    }
  }

  /** Add f(distance in px, along 0…1) along a segment from (u0,v0) to (u1,v1), within width px. */
  const line = (
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    width: number,
    f: (d: number, t: number) => number,
  ) => {
    const x0 = u0 * pxU;
    const y0 = (1 - v0) * pxV;
    const x1 = u1 * pxU;
    const y1 = (1 - v1) * pxV;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = Math.max(1e-6, dx * dx + dy * dy);
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - width));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + width));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - width));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + width));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2));
        const d = Math.hypot(x - (x0 + dx * t), y - (y0 + dy * t));
        if (d <= width) H[y * w + x] += f(d, t);
      }
    }
  };

  // Creases: the film gathers where the bag narrows to its seal, so creases run down from the
  // top, longest near the sides (panel) or down the middle fold (gusset).
  if (o.creases === "panel") {
    // Plastic film crinkles more than paper: more, finer folds.
    for (let i = 0; i < 26; i++) {
      const side = rnd() < 0.5 ? -1 : 1;
      const edge = rnd() < 0.65;
      const u0 = edge ? 0.5 + side * (0.36 + rnd() * 0.13) : 0.12 + rnd() * 0.76;
      const len = edge ? 0.18 + rnd() * 0.3 : 0.06 + rnd() * 0.14;
      const lean = (edge ? side * 0.05 : (rnd() - 0.5) * 0.06) * (0.5 + rnd());
      const depth = (edge ? 3.2 : 1.8) * (0.6 + rnd() * 0.7) * (rnd() < 0.3 ? -1 : 1);
      const width = 5 + rnd() * 7;
      line(u0, 0.985, u0 - lean, 0.985 - len, width, (d, t) => {
        const fade = (1 - t) ** 1.4;
        // A sharp fold with soft shoulders.
        return depth * fade * Math.max(0, 1 - d / width) ** 1.8;
      });
    }
  } else if (o.creases === "gusset") {
    // The gusset's middle fold, deepest at the top where it tucks in.
    line(0.5, 1, 0.5, 0.12, 9, (d, t) => -6 * (1 - t * 0.85) * Math.max(0, 1 - d / 9) ** 1.5);
    for (let i = 0; i < 8; i++) {
      const s = rnd() < 0.5 ? -1 : 1;
      const u0 = 0.5 + s * (0.06 + rnd() * 0.3);
      const len = 0.08 + rnd() * 0.2;
      const depth = 2 * (0.6 + rnd() * 0.8);
      line(u0, 0.99, 0.5 + (u0 - 0.5) * 0.5, 0.99 - len, 6, (d, t) => {
        return depth * (1 - t) * Math.max(0, 1 - d / 6) ** 1.8;
      });
    }
  }

  // The zip: two fine ridges with a slight dip between.
  if (o.zip !== undefined) {
    const gap = 0.0075;
    for (const dv of [-gap, gap]) {
      line(
        0,
        o.zip + dv,
        1,
        o.zip + dv,
        3.2,
        (d) => 2.6 * Math.cos((d / 3.2) * (Math.PI / 2)) ** 2,
      );
    }
    line(0, o.zip, 1, o.zip, 2, (d) => -0.8 * (1 - d / 2));
  }

  // The bottom gusset's seam: a shallow arch from corner to corner.
  if (o.bottomSeam) {
    const steps = 48;
    const arch = (u: number) => 0.035 + 0.06 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
    for (let i = 0; i < steps; i++) {
      const ua = i / steps;
      const ub = (i + 1) / steps;
      line(ua, arch(ua), ub, arch(ub), 3, (d) => 1.6 * (1 - d / 3));
    }
  }

  // Heat-sealed edges: a narrow, slightly raised, flat strip each side.
  if (o.edgeSeams) {
    const sw = 0.012;
    for (const u of [sw / 2, 1 - sw / 2]) {
      line(u, 0, u, 1, sw * pxU, (d) => 1.2 * Math.min(1, (sw * pxU - d) / 2));
    }
  }

  // Paper: fine grain and fibres in the relief (very low, so it reads up close only).
  if (o.paper) {
    // A fast generator for the per-pixel grain (the hash is too slow for every pixel).
    let g = (o.seed * 2654435761) >>> 0 || 1;
    for (let i = 0; i < H.length; i++) {
      g ^= g << 13;
      g ^= g >>> 17;
      g ^= g << 5;
      H[i] += ((g >>> 0) / 4294967296 - 0.5) * 0.5;
    }
    for (let i = 0; i < (w * h) / 220; i++) {
      const u0 = rnd();
      const v0 = rnd();
      const a = (rnd() - 0.5) * 1.4;
      const len = (3 + rnd() * 14) / w;
      // Each fibre is either raised or pressed in, along its whole length.
      const lift = rnd() < 0.5 ? 0.35 : -0.35;
      line(
        u0,
        v0,
        u0 + Math.cos(a) * len,
        v0 + (Math.sin(a) * len * w) / h,
        1.2,
        (d) => lift * (1 - d / 1.2),
      );
    }
  }

  // Drops: round domes, steep at the rim like real beads of water; trails are thin and low.
  for (const d of o.drops ?? []) {
    if (!d.loose) stampDrop(H, w, h, d, o.aspect);
  }

  return heightToNormal(H, w, h, 0.9);
}

function stampDrop(H: Float32Array, w: number, h: number, d: Drop, aspect: number) {
  const rx = d.r * w;
  // In pixels the face's height is h for 1/aspect widths: keep the drop round in the world.
  const ry = d.r * aspect * h;
  const cx = d.u * w;
  const cy = (1 - d.v) * h;
  const peak = Math.max(1.2, rx * 0.55);
  // A slightly flattened bottom (gravity): the dome's centre sits a touch low.
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const q = 1 - nx * nx - ny * ny * (ny < 0 ? 1.15 : 0.9);
      if (q > 0) H[y * w + x] = Math.max(H[y * w + x], H[y * w + x] * 0.3 + peak * Math.sqrt(q));
    }
  }
  if (d.trail <= 0) return;
  // The trail above it: a thin wet channel with tiny beads left behind.
  const len = d.trail * h;
  const tw = Math.max(0.8, rx * 0.22);
  for (let y = Math.max(0, Math.floor(cy - len)); y < Math.min(h, cy - ry * 0.6); y++) {
    const t = (cy - y) / len;
    const wob = Math.sin(y * 0.09 + d.u * 40) * rx * 0.12;
    const half = tw * (1 - t * 0.6);
    for (let x = Math.floor(cx + wob - half - 1); x <= Math.ceil(cx + wob + half + 1); x++) {
      if (x < 0 || x >= w) continue;
      const k = 1 - Math.abs(x - cx - wob) / Math.max(0.5, half);
      if (k > 0) H[y * w + x] += 0.3 * k * (1 - t) ** 1.5;
    }
  }
}

/** A height field (pixels) to a tangent-space normal map. */
function heightToNormal(H: Float32Array, w: number, h: number, strength: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const at = (x: number, y: number) =>
    H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * strength;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * w + x) * 4;
      img.data[o] = (-dx / len) * 127 + 128;
      img.data[o + 1] = (dy / len) * 127 + 128;
      img.data[o + 2] = (1 / len) * 127 + 128;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Drops painted onto a face's colour map: water darkens the print a little, with a faint
 * bright edge low down where light passes through the bead.
 */
export function paintDropsColor(ctx: CanvasRenderingContext2D, drops: Drop[], aspect: number) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const d of drops) {
    if (d.loose) continue;
    const rx = d.r * w;
    const ry = d.r * aspect * h;
    const x = d.u * w;
    const y = (1 - d.v) * h;
    ctx.fillStyle = "rgba(0,0,0,0.13)";
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (rx > 2.5) {
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = Math.max(0.8, rx * 0.14);
      ctx.beginPath();
      ctx.ellipse(x, y, rx * 0.78, ry * 0.78, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    if (d.trail > 0) {
      ctx.fillStyle = "rgba(0,0,0,0.035)";
      ctx.fillRect(x - rx * 0.3, y - d.trail * h, rx * 0.6, d.trail * h);
    }
  }
  ctx.restore();
}

/**
 * Drops painted onto a surface map (green = roughness, blue = metalness): water is glossy and
 * never metal, even on gold foil.
 */
export function paintDropsSurface(ctx: CanvasRenderingContext2D, drops: Drop[], aspect: number) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "rgb(0,18,0)";
  for (const d of drops) {
    if (d.loose) continue;
    const rx = d.r * w;
    const ry = d.r * aspect * h;
    const x = d.u * w;
    const y = (1 - d.v) * h;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.6, rx), Math.max(0.6, ry), 0, 0, Math.PI * 2);
    ctx.fill();
    if (d.trail > 0) {
      // The wet trail is only a little glossier than the film.
      ctx.fillStyle = "rgb(0,110,0)";
      ctx.fillRect(x - rx * 0.2, y - d.trail * h, rx * 0.4, d.trail * h);
      ctx.fillStyle = "rgb(0,18,0)";
    }
  }
  ctx.restore();
}

/**
 * Beads of water on a turned pot (the jebena): a fine, almost still surface with drops, as a
 * normal map, and a roughness map where the drops are glossy and the clay is satin. `aspect` is
 * the surface's width (round the pot) over its height; `clay` is the clay's roughness (0…1).
 */
export function wetPotMaps(seed: number, w: number, h: number, aspect: number, clay: number) {
  // A light dew, not a downpour: on black clay every bead shows.
  const drops = condensation(seed, aspect, 0.28, [[0.93, 1]]);
  // No waves: they would not meet up round the pot (the map wraps), and fired clay is smooth.
  const normal = filmNormal({ w, h, seed, aspect, creases: "none", wave: 0, drops });
  const rough = document.createElement("canvas");
  rough.width = w;
  rough.height = h;
  const ctx = rough.getContext("2d")!;
  ctx.fillStyle = `rgb(0,${Math.round(clay * 255)},0)`;
  ctx.fillRect(0, 0, w, h);
  paintDropsSurface(ctx, drops, aspect);
  return { normal, rough };
}

/**
 * A tile of paper: soft mottling, short fibres and fine grain, on neutral grey (128), so it can be
 * laid over any colour with "soft-light" and only add texture. Made once and repeated.
 */
let grainTile: HTMLCanvasElement | null = null;
export function paperGrain(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "rgb(128,128,128)";
  ctx.fillRect(0, 0, size, size);
  const rnd = random(4.2);
  // Mottling: big soft clouds, lighter and darker, wrapping round the tile's edges.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 30 + rnd() * 90;
    const light = rnd() < 0.5;
    for (const [ox, oy] of [
      [0, 0],
      [-size, 0],
      [size, 0],
      [0, -size],
      [0, size],
    ]) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      const a = 0.05 + rnd() * 0.05;
      g.addColorStop(0, light ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`);
      g.addColorStop(1, "rgba(128,128,128,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  // Fibres: short, thin, gently curved strands, mostly along one direction (the paper's grain).
  ctx.lineCap = "round";
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 4 + rnd() ** 2 * 26;
    const a = (rnd() - 0.5) * 1.4 + (rnd() < 0.25 ? Math.PI / 2 : 0);
    const bend = (rnd() - 0.5) * 0.8;
    const light = rnd() < 0.45;
    ctx.strokeStyle = light
      ? `rgba(255,255,255,${0.05 + rnd() * 0.12})`
      : `rgba(0,0,0,${0.05 + rnd() * 0.12})`;
    ctx.lineWidth = 0.5 + rnd() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(a + bend) * len * 0.5,
      y + Math.sin(a + bend) * len * 0.5,
      x + Math.cos(a) * len,
      y + Math.sin(a) * len,
    );
    ctx.stroke();
  }
  // Grain: every pixel a touch lighter or darker.
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 22;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

/** Lay the paper over a canvas: `strength` 0…1; `scale` sets how big the tile is drawn. */
export function applyPaper(ctx: CanvasRenderingContext2D, strength: number, scale = 1) {
  const tile = paperGrain();
  const pattern = ctx.createPattern(tile, "repeat");
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().scale(scale));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = strength;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}
