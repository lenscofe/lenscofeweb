import * as THREE from "three";
import { beanGeometry, clamp01, hash, paperNormalMap, smooth, stageBeanMaterial } from "./bean";
import { cachedCanvas, keepArt, takeArt } from "./art-cache";
import { bagWords, type TypedBagWords } from "./bag-words";
import { bagPrint, type BagPrint } from "./palette";
import {
  beanWindow,
  branch,
  brewIcon,
  ethiopianFlag,
  goldFill,
  icon,
  processIcon,
  swooshes,
  type IconName,
} from "./print-art";
import {
  applyPaper,
  condensation,
  filmNormal,
  paintDropsColor,
  paintDropsSurface,
  type Drop,
} from "./surface";

/**
 * The LENS stand-up bag, made in code: flat bottom, side gussets that fold in towards the
 * crimped heat seal (serrated, with tear notches), gently bulging panels, a press-to-close zip
 * and a one-way valve. The film creases where it gathers to the seal, its edges are heat-sealed
 * and the bottom gusset shows its seam; beads of condensation sit on it. Each coffee's bag is
 * its own colour; dark bags are printed in gold foil, light ones in dark ink.
 *
 *   front  the LENS mark and "Coffee Arabica"
 *   side   the coffee's name, roast and details, as real bags print them
 *   back   the coffee's facts set large, one row each (the story reads them off the bag)
 */

export interface BagFact {
  label: string;
  value: string;
}

export interface BagInfo {
  name: string;
  /** e.g. "Light roast". */
  roastLabel: string;
  bagColor: string;
  /** Up to four, printed large on the back (the story reads them off it). */
  facts: BagFact[];
  /** e.g. "Washed" (empty if not known). */
  process: string;
  /** Whether it has a growing altitude (then "Highland grown" is printed). */
  highland: boolean;
  /** The coffee's own brew methods, e.g. "Pour-over" (none: no brewing panel). */
  brewMethods: string[];
  /** Its smallest bag, e.g. "250 g" (null: not printed). */
  netWeight: string | null;
  /** The words staff changed on this bag (see bag-words.ts); left out when none. */
  words?: TypedBagWords;
}

// A tall, slim stand-up pouch.
const BAG_W = 1.0;
const BODY_H = 1.62;
const BAG_D = 0.5;
const SEAL_H = 0.12;
/** Full height, seal included. The bag's group is centred on it. */
export const BAG_HEIGHT = BODY_H + SEAL_H;
export const BAG_WIDTH = BAG_W;

/** Height on the bag (0 bottom … 1 top of the body) of the middle of fact row i of n. */
export function factRowV(i: number, n: number) {
  // The facts take the upper part of the back; the icons, brewing and small print sit below.
  const top = 0.79;
  const bottom = 0.56;
  return n <= 1 ? (top + bottom) / 2 : top - (i * (top - bottom)) / (n - 1);
}

const depthAt = (v: number) => 1 - smooth(0.5, 1, v) * 0.965;
const bulgeAt = (u: number, v: number) =>
  0.03 * (1 - u * u) * Math.sin(Math.PI * clamp01(v)) ** 0.8;
const frontZ = (v: number) => (BAG_D / 2) * depthAt(v) + bulgeAt(0, v);

/** How high the roasted beans come inside an open bag (0 bottom … 1 top of the body). */
const BEANS_V = 0.86;

/**
 * The bag's body, with a second, open shape to morph into (morph target 0): the top no longer
 * folds shut, the panels flare a little at the mouth, and the top face drops inside to become
 * the surface of the beans.
 */
function bagGeometry(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(BAG_W, BODY_H, BAG_D, 24, 40, 12);
  const pos = g.attributes.position as THREE.BufferAttribute;
  // BoxGeometry's faces, in order: +x, -x, +y (the top), -y, +z, -z.
  const top = new Set<number>();
  const index = g.index!;
  const tg = g.groups[2];
  for (let k = tg.start; k < tg.start + tg.count; k++) top.add(index.getX(k));
  const open = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = x / (BAG_W / 2);
    const v = y / BODY_H + 0.5;
    const zn = z / (BAG_D / 2);
    if (top.has(i)) {
      open[i * 3] = u * (BAG_W / 2) * 0.94;
      open[i * 3 + 1] = (BEANS_V - 0.5) * BODY_H;
      open[i * 3 + 2] = zn * (BAG_D / 2) * 0.86;
    } else {
      const half =
        (BAG_D / 2) * (1 - smooth(0.5, 1, v) * 0.22) + (BAG_D / 2) * 0.1 * smooth(0.9, 1, v);
      const widen = 1 + 0.04 * smooth(0.6, 1, v) + 0.012 * (1 - v);
      open[i * 3] = x * widen;
      open[i * 3 + 1] = y;
      open[i * 3 + 2] = zn * half + zn * bulgeAt(u, v) * (Math.abs(zn) > 0.999 ? 1 : 0.6);
    }
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = x / (BAG_W / 2);
    const v = y / BODY_H + 0.5;
    const zn = z / (BAG_D / 2);
    const half = (BAG_D / 2) * depthAt(v);
    const fold = half * 0.92 * (1 - Math.abs(zn)) * smooth(0.18, 0.92, v) * Math.abs(u) ** 10;
    const widen = 1 + 0.035 * smooth(0.6, 1, v) + 0.012 * (1 - v);
    const nx = (x - Math.sign(u) * fold) * widen;
    const nz = zn * half + zn * bulgeAt(u, v) * (Math.abs(zn) > 0.999 ? 1 : 0.6);
    pos.setXYZ(i, nx, y, nz);
  }
  g.computeVertexNormals();
  // The open shape's own normals, worked out on a copy.
  const o = g.clone();
  o.setAttribute("position", new THREE.BufferAttribute(open, 3));
  o.computeVertexNormals();
  g.morphAttributes.position = [new THREE.BufferAttribute(open, 3)];
  g.morphAttributes.normal = [o.getAttribute("normal").clone()];
  o.dispose();
  return g;
}

function canvas2d(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d")! };
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  start: number,
  min: number,
  maxWidth: number,
  font: string,
) {
  let size = start;
  ctx.font = `${weight} ${size}px ${font}`;
  while (ctx.measureText(text).width > maxWidth && size > min) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${font}`;
  }
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function spacing(ctx: CanvasRenderingContext2D, px: number) {
  if ("letterSpacing" in ctx) (ctx as { letterSpacing: string }).letterSpacing = `${px}px`;
}

/** "LEN" + the bean (its crease is the S), centred at (cx, cy). Mirrors components/brand/glyph.tsx. */
function drawWordmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  ink: string | CanvasGradient,
  paper: string,
  font: string,
) {
  ctx.save();
  ctx.font = `600 ${size}px ${font}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  spacing(ctx, 0);
  const tracking = size * 0.3;
  const letters = ["L", "E", "N"];
  const widths = letters.map((l) => ctx.measureText(l).width);
  const beanW = size * 0.7;
  const total = widths.reduce((a, b) => a + b, 0) + tracking * 3 + beanW;
  let x = cx - total / 2;
  ctx.fillStyle = ink;
  letters.forEach((l, i) => {
    ctx.fillText(l, x, cy);
    x += widths[i] + tracking;
  });
  const s = size / 40;
  const ox = x - 2 * s;
  const oy = cy - size / 2 - 2 * s;
  ctx.beginPath();
  ctx.ellipse(ox + 16 * s, oy + 22 * s, 14 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(ox + 21 * s, oy + 5 * s);
  ctx.bezierCurveTo(ox + 12 * s, oy + 5 * s, ox + 11 * s, oy + 15 * s, ox + 16 * s, oy + 22 * s);
  ctx.bezierCurveTo(ox + 21 * s, oy + 29 * s, ox + 20 * s, oy + 39 * s, ox + 11 * s, oy + 39 * s);
  ctx.strokeStyle = paper;
  ctx.lineWidth = 3 * s;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

/** Roughness in the maps (0…255): soft-touch film, smooth foil, satin ink. */
const ROUGH_MATTE = 190;
const ROUGH_FOIL = 112;
const ROUGH_INK = 150;
/** The printed photo of beans in the front's window: not foil, a little glossy. */
const ROUGH_PHOTO = 120;

/** Draws a face's print. `foil`: this is the surface map's pass (gold as one flat value). */
type Painter = (ctx: CanvasRenderingContext2D, ink: string, paper: string, foil: boolean) => void;

/**
 * One printed face as two canvases: colour, and a surface map (roughness in green, metalness in
 * blue). The print painter runs on both with different inks, so foil lines up with the colour.
 */
function printedFace(
  w: number,
  h: number,
  print: BagPrint,
  plain: Painter,
  mark: Painter,
  wet: { drops: Drop[]; aspect: number },
  /** Canvas size, 1 = full; painted at that size directly (phones use less memory). */
  scale: number,
  /** Everything this face is painted from (its pictures are kept between visits; see art-cache). */
  key: string,
) {
  // The painters work in full-size units (w × h); the canvases are `scale` times that.
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const sw = Math.max(1, Math.round(cw / 2));
  const sh = Math.max(1, Math.round(ch / 2));
  // Painted on an earlier visit: read back.
  const keptColor = takeArt(`${key}|color`, cw, ch);
  const keptSurface = takeArt(`${key}|surface`, sw, sh);
  if (keptColor && keptSurface) return { color: keptColor, surface: keptSurface };
  const { c: color, ctx: c } = canvas2d(cw, ch);
  c.fillStyle = print.body;
  c.fillRect(0, 0, cw, ch);
  // The film's faint grain first, then the print on it, then a lighter pass over the print,
  // then the water on top.
  applyPaper(c, 0.22, 1.4 * scale);
  c.save();
  c.scale(cw / w, ch / h);
  plain(c, print.soft, print.body, false);
  mark(c, print.ink, print.body, false);
  c.restore();
  applyPaper(c, 0.08, 1.4 * scale);
  paintDropsColor(c, wet.drops, wet.aspect);
  const { c: surface, ctx: m } = canvas2d(sw, sh);
  const matte = `rgb(0,${ROUGH_MATTE},0)`;
  m.fillStyle = matte;
  m.fillRect(0, 0, sw, sh);
  // The matte print layer isn't perfectly even.
  applyPaper(m, 0.25, 0.7 * scale);
  // Heat-sealed edges: pressed smooth, so a little glossier than the soft-touch film.
  m.fillStyle = `rgb(0,${ROUGH_SEALED},0)`;
  m.fillRect(0, 0, sw * SEALED_EDGE, sh);
  m.fillRect(sw * (1 - SEALED_EDGE), 0, sw * SEALED_EDGE, sh);
  m.save();
  m.scale(sw / w, sh / h);
  mark(m, print.foil ? `rgb(0,${ROUGH_FOIL},255)` : `rgb(0,${ROUGH_INK},0)`, matte, true);
  m.restore();
  paintDropsSurface(m, wet.drops, wet.aspect);
  keepArt(`${key}|color`, color);
  keepArt(`${key}|surface`, surface);
  return { color, surface };
}

/**
 * Once a texture is on the GPU its canvas is only kept in case it must be sent again, which
 * never happens here (a lost WebGL context rebuilds the whole scene). Shrinking it frees the
 * memory; browsers cap the total, and phones reach it.
 */
export function releaseAfterUpload<T extends THREE.Texture>(t: T): T {
  t.onUpdate = () => {
    const img = t.image as HTMLCanvasElement | undefined;
    if (img && typeof img.getContext === "function") {
      img.width = 1;
      img.height = 1;
    }
    t.onUpdate = null;
  };
  return t;
}

const ROUGH_SEALED = 120;
const SEALED_EDGE = 0.012;
/** Where the zip runs, and the dashed tear line above it (v, 0 bottom … 1 top of the body). */
const ZIP_V = 1 - 100 / Math.round(1200 * BODY_H);

/** A face's film: its normal map and the drops on it (shared by the colour and surface maps). */
interface Film {
  drops: Drop[];
  aspect: number;
  normal: THREE.Texture;
}
interface FilmSet {
  front: Film;
  back: Film;
  right: Film;
  left: Film;
}

/** One set of films; bags alternate between two, so neighbours never wear the same drops. */
function filmSet(variant: number, scale: number, anisotropy: number): FilmSet {
  const make = (seed: number, aspect: number, w: number, kind: "panel" | "gusset"): Film => {
    // The bigger drops on the front and back are loose: they run down as the story scrolls.
    const drops = condensation(seed, aspect, 1, [[0.975, 1]], kind === "panel" ? 0.011 : Infinity);
    const fw = Math.round(w * scale);
    const fh = Math.round(640 * BODY_H * scale);
    const key = JSON.stringify(["film", seed, aspect, fw, fh, kind]);
    const c = cachedCanvas(key, fw, fh, () =>
      filmNormal({
        w: fw,
        h: fh,
        seed,
        aspect,
        creases: kind,
        zip: kind === "panel" ? ZIP_V : undefined,
        bottomSeam: kind === "panel",
        edgeSeams: kind === "panel",
        wave: 0.8,
        paper: false,
        drops,
      }),
    );
    const normal = releaseAfterUpload(new THREE.CanvasTexture(c));
    normal.anisotropy = anisotropy;
    return { drops, aspect, normal };
  };
  const base = 11 + variant * 101;
  const front = BAG_W / BODY_H;
  const side = BAG_D / BODY_H;
  return {
    front: make(base, front, 640, "panel"),
    back: make(base + 1, front, 640, "panel"),
    right: make(base + 2, side, Math.round(640 * BAG_D), "gusset"),
    left: make(base + 3, side, Math.round(640 * BAG_D), "gusset"),
  };
}

function bagTextures(
  bag: BagInfo,
  print: BagPrint,
  font: string,
  anisotropy: number,
  scale: number,
  films: FilmSet,
  beans: HTMLCanvasElement | null,
  /** Everything else this bag's pictures are painted from (see art-cache). */
  artKey: string,
) {
  const W = 1200;
  const H = Math.round(W * BODY_H); // the front panel's proportions
  const SW = Math.round(W * BAG_D); // a side panel
  const words = bagWords(bag);
  const facts = bag.facts.slice(0, 4);
  /** Gold: a soft sweep on the colour map, one flat value on the surface map. */
  const gold = (
    ctx: CanvasRenderingContext2D,
    ink: string,
    foil: boolean,
    x0 = 0,
    y0 = 0,
    x1 = W,
    y1 = H,
  ) => (foil ? ink : goldFill(ctx, x0, y0, x1, y1, print.light));
  const text = (
    ctx: CanvasRenderingContext2D,
    str: string,
    x: number,
    y: number,
    weight: number,
    size: number,
    track = 0,
    align: CanvasTextAlign = "center",
    /** Longer words are set smaller, to fit. */
    maxWidth = W - 160,
  ) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    spacing(ctx, track);
    const wide = ctx.measureText(str).width / maxWidth;
    if (wide > 1) {
      track /= wide;
      ctx.font = `${weight} ${size / wide}px ${font}`;
      spacing(ctx, track);
    }
    // Letter spacing adds a space after the last letter too: centre the letters themselves.
    ctx.fillText(str, align === "center" ? x + track / 2 : x, y);
    spacing(ctx, 0);
  };
  const zipLine = (ctx: CanvasRenderingContext2D, fill: string | CanvasGradient, w: number) => {
    const zy = (1 - ZIP_V) * H;
    ctx.fillStyle = fill;
    ctx.fillRect(0, zy - 16, w, 3);
    ctx.fillRect(0, zy + 12, w, 7);
  };

  // Front: the logo, COFFEE, the coffee's name, and the gold sweep with its window of beans.
  const front = printedFace(
    W,
    H,
    print,
    (ctx) => {
      paintZipAndNotches(ctx, W, H);
    },
    (ctx, ink, paper, foil) => {
      ctx.save();
      const g = gold(ctx, ink, foil);
      zipLine(ctx, g, W);
      drawWordmark(ctx, W / 2, 540, 232, g, paper, font);
      ctx.fillStyle = g;
      text(ctx, words.underLogo.toUpperCase(), W / 2, 760, 500, 64, 44);
      text(ctx, words.name.toUpperCase(), W / 2, 900, 700, 84, 10);
      text(ctx, words.line1.toUpperCase(), W / 2, 990, 500, 38, 5);
      text(ctx, words.line2.toUpperCase(), W / 2, 1046, 500, 38, 5);
      ctx.fillRect(W / 2 - 120, 1100, 240, 2);
      beanWindow(ctx, W, H, beans, foil, `rgb(0,${ROUGH_PHOTO},0)`, print.body);
      swooshes(ctx, W, H, g);
      ctx.fillStyle = g;
      if (bag.netWeight) {
        text(ctx, "NET WT.", 90, H - 168, 500, 34, 3, "left");
        text(ctx, bag.netWeight, 90, H - 112, 600, 48, 2, "left");
      }
      if (words.origin) {
        text(ctx, "PRODUCT OF", W - 90, H - 168, 500, 30, 3, "right");
        text(ctx, words.origin.toUpperCase(), W - 90, H - 116, 600, 44, 4, "right", 440);
      }
      ctx.restore();
    },
    films.front,
    scale,
    `${artKey}|front`,
  );

  // A side: the logo high up, a coffee branch climbing the rest (mirrored on the other side).
  const side = (mirror: boolean, film: Film, name: string) =>
    printedFace(
      SW,
      H,
      print,
      () => {},
      (ctx, ink, paper, foil) => {
        ctx.save();
        const g = gold(ctx, ink, foil, 0, 0, SW, H);
        zipLine(ctx, g, SW);
        // Where the gusset folds in at the top the panel is narrow: the logo sits lower.
        drawWordmark(ctx, SW / 2, 760, 96, g, paper, font);
        ctx.fillStyle = g;
        text(ctx, words.underLogo.toUpperCase(), SW / 2, 850, 500, 30, 18, "center", 340);
        if (mirror) {
          ctx.translate(SW, 0);
          ctx.scale(-1, 1);
        }
        branch(ctx, SW * 0.78, H - 120, SW * 0.32, 980, SW * 0.42, ink, foil, print.light);
        ctx.restore();
      },
      film,
      scale,
      `${artKey}|${name}`,
    );
  const right = side(false, films.right, "right");
  const left = side(true, films.left, "left");

  // Back: the logo; the facts set large (the story reads them up close); then what the image's
  // back carries, kept to what is true for this coffee.
  const back = printedFace(
    W,
    H,
    print,
    (ctx, soft, _paper, foil) => {
      if (foil) return;
      paintZipAndNotches(ctx, W, H);
      ctx.fillStyle = soft;
      text(ctx, words.storage, W / 2, layout.storage, 400, 30, 1);
      // The flag is printed in colour, next to "Product of Ethiopia".
      if (/^ethiopia$/i.test(words.origin)) ethiopianFlag(ctx, W / 2 + 170, layout.origin - 30, 64);
    },
    (ctx, ink, paper, foil) => {
      ctx.save();
      const g = gold(ctx, ink, foil);
      zipLine(ctx, g, W);
      drawWordmark(ctx, W / 2, 230, 120, g, paper, font);
      ctx.fillStyle = g;
      ctx.strokeStyle = g;
      text(ctx, words.underLogo.toUpperCase(), W / 2, 330, 500, 36, 24);
      const inner = W - 300;
      facts.forEach((row, i) => {
        const cy = (1 - factRowV(i, facts.length)) * H;
        ctx.fillRect(150, cy - 92, inner, 2);
        text(ctx, row.label.toUpperCase(), 150, cy - 40, 600, 32, 3, "left");
        fitFont(ctx, row.value, 800, 92, 44, inner, font);
        spacing(ctx, -2);
        ctx.textAlign = "left";
        ctx.fillText(ellipsize(ctx, row.value, inner), 146, cy + 46);
        spacing(ctx, 0);
      });
      ctx.fillRect(150, layout.icons - 110, inner, 2);
      // What this coffee is, as icons.
      const marks: [IconName, string][] = [];
      if (bag.highland && words.grown) marks.push(["mountain", words.grown]);
      if (words.arabica) marks.push(["bean", words.arabica]);
      if (bag.process.trim()) marks.push([processIcon(bag.process), bag.process.trim()]);
      if (words.roasted) marks.push(["flame", words.roasted]);
      row(ctx, marks, layout.icons, ink, foil, g);
      if (bag.brewMethods.length > 0) {
        text(ctx, words.brewTitle.toUpperCase(), W / 2, layout.brewTitle, 600, 32, 5);
        row(
          ctx,
          bag.brewMethods.slice(0, 4).map((m) => [brewIcon(m), m.trim()] as [IconName, string]),
          layout.brew,
          ink,
          foil,
          g,
        );
      }
      ctx.fillRect(W / 2 - 160, layout.storage - 70, 320, 2);
      if (words.origin) {
        // (Moved over for the flag, which only Ethiopia has.)
        const flag = /^ethiopia$/i.test(words.origin) ? 40 : 0;
        text(ctx, `Product of ${words.origin}`, W / 2 - flag, layout.origin, 600, 36, 1);
      }
      // A label box for the barcode, and the box the roast date is stamped into.
      ctx.lineWidth = 2;
      ctx.strokeRect(150, H - 250, 330, 120);
      const bw = 300;
      const bx = W - 150 - bw;
      if (words.roastedOn) {
        ctx.strokeRect(bx, H - 250, bw, 120);
        const label = words.roastedOn.toUpperCase();
        text(ctx, label, bx + 18, H - 212, 600, 24, 2, "left", bw - 36);
      }
      ctx.restore();
    },
    films.back,
    scale,
    `${artKey}|back`,
  );
  /** Icons in a row, each with its label under it. */
  function row(
    ctx: CanvasRenderingContext2D,
    items: [IconName, string][],
    y: number,
    ink: string,
    foil: boolean,
    g: string | CanvasGradient,
  ) {
    const n = items.length;
    const step = Math.min(230, (W - 300) / Math.max(1, n));
    items.forEach(([name, label], i) => {
      const x = W / 2 + (i - (n - 1) / 2) * step;
      icon(ctx, name, x, y, 92, ink);
      ctx.fillStyle = g;
      fitFont(ctx, label, 500, 30, 10, step - 20, font);
      ctx.textAlign = "center";
      ctx.fillText(label, x, y + 92);
    });
  }

  const tex = (c: HTMLCanvasElement, color = false) => {
    const t = releaseAfterUpload(new THREE.CanvasTexture(c));
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    return t;
  };
  const face = (f: ReturnType<typeof printedFace>) => {
    const surface = tex(f.surface);
    return { map: tex(f.color, true), metalnessMap: surface, roughnessMap: surface };
  };
  return { front: face(front), side: face(right), left: face(left), back: face(back) };
}

/** Where the back's lower blocks sit (pixels from the top of a 1200-wide back panel). */
const layout = (() => {
  const H = Math.round(1200 * BODY_H);
  return {
    icons: Math.round(H * 0.555),
    brewTitle: Math.round(H * 0.67),
    brew: Math.round(H * 0.72),
    storage: Math.round(H * 0.815),
    origin: Math.round(H * 0.86),
  };
})();

/** The zip's two fine lines, and the tear notches at each edge on the dashed tear line. */
function paintZipAndNotches(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.save();
  const zy = (1 - ZIP_V) * H;
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(0, zy - 14, W, 3);
  ctx.fillRect(0, zy + 11, W, 3);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(0, zy - 11, W, 2);
  ctx.fillRect(0, zy + 14, W, 2);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  for (const [x, d] of [
    [0, 1],
    [W, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x, 46 - 12);
    ctx.lineTo(x + d * 18, 46);
    ctx.lineTo(x, 46 + 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Crimped seal: fine vertical ribs, used as a bump map. */
function sealTexture() {
  const { c, ctx } = canvas2d(1024, 64);
  for (let x = 0; x < 1024; x += 6) {
    ctx.fillStyle = "#9a9a9a";
    ctx.fillRect(x, 0, 3, 64);
    ctx.fillStyle = "#6a6a6a";
    ctx.fillRect(x + 3, 0, 3, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** The heat seal: serrated along the top, with a tear notch cut into each side. */
function sealGeometry(): THREE.BufferGeometry {
  const w = BAG_W * 1.035;
  const h = SEAL_H;
  const teeth = 72;
  const tooth = 0.0065;
  const notchY = -h / 2 + h * 0.34;
  const notch = 0.022;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, notchY - 0.012);
  shape.lineTo(w / 2 - notch, notchY);
  shape.lineTo(w / 2, notchY + 0.012);
  shape.lineTo(w / 2, h / 2 - tooth);
  for (let i = teeth - 1; i >= 0; i--) {
    const x0 = -w / 2 + (w * (i + 1)) / teeth;
    const x1 = -w / 2 + (w * i) / teeth;
    shape.lineTo((x0 + x1) / 2, h / 2);
    shape.lineTo(x1, h / 2 - tooth);
  }
  shape.lineTo(-w / 2, notchY + 0.012);
  shape.lineTo(-w / 2 + notch, notchY);
  shape.lineTo(-w / 2, notchY - 0.012);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.026, bevelEnabled: false });
  g.translate(0, 0, -0.013);
  return g;
}

/** The valve's face: a ring, its vent holes and the centre. */
function valveTexture(): THREE.CanvasTexture {
  const { c, ctx } = canvas2d(256, 256);
  ctx.fillStyle = "#1b1b1b";
  ctx.fillRect(0, 0, 256, 256);
  const ring = (r: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(118, "#2c2c2c", 6);
  ring(92, "#111", 3);
  ring(70, "#303030", 2);
  ctx.fillStyle = "#050505";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * 46, 128 + Math.sin(a) * 46, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#262626";
  ctx.beginPath();
  ctx.arc(128, 128, 18, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The front panel's surface at (u, v): its position in the bag's group, and its normal. */
function frontPoint(u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) {
  const z = (uu: number, vv: number) => (BAG_D / 2) * depthAt(vv) + bulgeAt(uu, vv);
  const widen = 1 + 0.035 * smooth(0.6, 1, v) + 0.012 * (1 - v);
  const uu = 2 * u - 1;
  p.set(uu * (BAG_W / 2) * widen, v * BODY_H - BAG_HEIGHT / 2, z(uu, v));
  const e = 0.002;
  const dzdx = (z(uu + e, v) - z(uu - e, v)) / (2 * e * (BAG_W / 2));
  const dzdy = (z(uu, v + e) - z(uu, v - e)) / (2 * e * BODY_H);
  n.set(-dzdx, -dzdy, 1).normalize();
}

/** A loose drop: where it starts, how big, and how it runs down. */
interface LooseDrop {
  back: boolean;
  u: number;
  v: number;
  /** Radius, in bag widths. */
  r: number;
  /** When it starts to run (0…1 of the run) and for how long. */
  start: number;
  span: number;
  /** How far it runs (in body heights). */
  fall: number;
  seed: number;
}

/** A point on the front or back panel, and the panel's normal there. */
/** Into p and n (no garbage: this runs every frame while drops run). */
function panelPoint(back: boolean, u: number, v: number, p: THREE.Vector3, n: THREE.Vector3) {
  // The back's u runs the other way (seen from behind, its left is the bag's right).
  frontPoint(back ? 1 - u : u, v, p, n);
  if (back) {
    p.z = -p.z;
    n.z = -n.z;
  }
}

function looseDrops(film: FilmSet): LooseDrop[] {
  const list: LooseDrop[] = [];
  let k = 0;
  for (const [back, f] of [
    [false, film.front],
    [true, film.back],
  ] as const) {
    for (const d of f.drops) {
      if (!d.loose) continue;
      k++;
      const big = d.r >= 0.016;
      list.push({
        back,
        u: d.u,
        v: d.v,
        r: d.r,
        // Big drops run first and furthest; some small ones never move.
        start: hash(k * 3.1) * 0.7,
        span: 0.18 + hash(k * 5.7) * 0.22,
        fall: big ? 0.12 + hash(k * 7.3) * 0.3 : hash(k * 9.1) < 0.5 ? 0 : 0.05 + hash(k) * 0.1,
        seed: k,
      });
    }
  }
  return list;
}

const DROP_UP = new THREE.Vector3(0, 1, 0);
/** Instances per loose drop: the bead, then its trail in pieces. */
const TRAIL_PIECES = 5;
const DROP_INSTANCES = 1 + TRAIL_PIECES;
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

/**
 * Place a bag's loose drops for a run of t (0 = all at rest … 1 = all have run): each runs in
 * a few stops and starts, as water does, leaving a thin wet trail behind it.
 */
function placeDrops(mesh: THREE.InstancedMesh, drops: LooseDrop[], t: number) {
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    const k = clamp01((t - d.start) / d.span);
    // Stick and slip: three short runs with pauses between them.
    const q = k * 3;
    const whole = Math.floor(Math.min(q, 2.999));
    const e = (whole + smooth(0.55, 1, q - whole)) / 3;
    const v = Math.max(0.03, d.v - d.fall * (k >= 1 ? 1 : e));
    const r = d.r * BAG_W;
    panelPoint(d.back, wander(d, v), v, _p, _n);
    _q.setFromUnitVectors(DROP_UP, _n);
    // Running drops stretch a little.
    const stretch = 1.08 + (k > 0 && k < 1 ? 0.25 : 0);
    _m.compose(_p.addScaledVector(_n, 0.0015), _q, _s.set(r, r * 0.55, r * stretch));
    const base = i * DROP_INSTANCES;
    mesh.setMatrixAt(base, _m);
    // The trail, from where it started to just above the bead: short pieces that follow the
    // film's curve (one straight piece would leave the bag's shoulder).
    const top = d.v;
    const bottom = v + (r * 0.6) / BODY_H;
    const span = Math.max(0, top - bottom);
    for (let j = 0; j < TRAIL_PIECES; j++) {
      if (span * BODY_H < r * 0.3) {
        mesh.setMatrixAt(base + 1 + j, _zero);
        continue;
      }
      const a = bottom + (span * j) / TRAIL_PIECES;
      const b = bottom + (span * (j + 1)) / TRAIL_PIECES;
      const mid = (a + b) / 2;
      panelPoint(d.back, wander(d, mid), mid, _p, _n);
      _q.setFromUnitVectors(DROP_UP, _n);
      // Thinner further up, where it has had longer to dry.
      const thin = 1 - (j / TRAIL_PIECES) * 0.45;
      _m.compose(
        _p.addScaledVector(_n, 0.001),
        _q,
        _s.set(r * 0.3 * thin, r * 0.07, (((b - a) * BODY_H) / 2) * 1.15),
      );
      mesh.setMatrixAt(base + 1 + j, _m);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/** A drop's sideways wander at height v (the bead and its trail share it, so they line up). */
const wander = (d: LooseDrop, v: number) => d.u + Math.sin(v * 31 + d.seed) * 0.004;

/**
 * A bead of water on the film, as the eye reads one: see-through in the middle, a darker rim
 * where it bends the light, a sharp highlight from the key light, and a bright crescent low
 * down where light gathers through it. (Physical glass would need a costly extra pass.)
 */
function waterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uLight: { value: new THREE.Vector3(-0.45, 0.6, 0.66).normalize() } },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        // Normals by the inverse-transpose of the (very unevenly scaled) instance matrix, as
        // three.js does it; the bag's own scale is even, so its matrix is fine as it is.
        mat3 im = mat3(instanceMatrix);
        vec3 nn = normal / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));
        vN = normalize(mat3(modelMatrix) * (im * nn));
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec3 n = normalize(vN);
        float facing = clamp(dot(n, vV), 0.0, 1.0);
        float rim = pow(1.0 - facing, 2.2);
        float spec = pow(max(dot(reflect(-uLight, n), vV), 0.0), 90.0);
        // Light gathering in the lower part of the bead (it acts as a small lens).
        float crescent = smoothstep(0.15, 0.75, -n.y) * smoothstep(0.0, 0.5, facing) * 0.55;
        float glow = max(spec * 1.4, crescent);
        vec3 col = mix(vec3(0.05, 0.04, 0.03), vec3(1.0), clamp(glow, 0.0, 1.0));
        float a = clamp(0.06 + rim * 0.5 + glow, 0.0, 0.95);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }
    `,
  });
}

export interface BagKit {
  /** Paint this coffee's bag ahead of time (the slow part), so `make` is quick. */
  prepare(info: BagInfo): void;
  /** A new bag for this coffee (materials are shared between bags of the same coffee). */
  make(info: BagInfo): THREE.Group;
  /** Open a bag: t 0 (sealed) … 1 (seal torn away, top open on the beans). Cheap; per frame. */
  open(bag: THREE.Group, t: number): void;
  /** Let a bag's loose drops run: t 0 (at rest) … 1 (all have run). Cheap; call per frame. */
  run(bag: THREE.Group, t: number): void;
  /** Where the key light comes from (a direction), for the drops' highlights. */
  light(dir: THREE.Vector3): void;
  /** Free one bag's own pieces (its drops and bean heap); its shared materials stay. */
  unmake(bag: THREE.Group): void;
  /** Forget a coffee's bag and free its materials (none of its bags may be drawn any more). */
  forget(info: BagInfo): void;
  /** Send every prepared coffee's textures to the GPU now (not when a bag first shows). */
  warm(renderer: THREE.WebGLRenderer): void;
  dispose(): void;
}

/** Shared pieces for every bag on the page; materials made once per coffee. */
export function createBagKit(
  font: string,
  anisotropy: number,
  envMap: THREE.Texture,
  /** Texture size, 1 = full (phones use less, to save memory). */
  textureScale = 1,
  /** Roasted beans for the front's window (rendered by the scene; null: an empty window). */
  beans: HTMLCanvasElement | null = null,
): BagKit {
  const bodyGeo = bagGeometry();
  const sealGeo = sealGeometry();
  const discGeo = new THREE.CylinderGeometry(0.062, 0.066, 0.012, 32);
  const ringGeo = new THREE.TorusGeometry(0.036, 0.005, 8, 32);
  const dotGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.016, 16);
  const paper = paperNormalMap();
  paper.repeat.set(2, 3);
  // Whether the print's typeface had loaded (a picture painted in a stand-in face isn't kept as
  // the real one).
  const fontReady =
    typeof document !== "undefined" && document.fonts
      ? document.fonts.check(`800 188px ${font}`) && document.fonts.check(`600 100px ${font}`)
      : false;
  const seal = sealTexture();
  const valveFace = valveTexture();
  // The two sets of film and drops, made when a bag first needs them.
  const films: FilmSet[] = [];
  const loose: LooseDrop[][] = [];
  // One bead shape for every drop: a flattened half sphere.
  const dome = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const filmFor = (variant: number) => {
    if (!films[variant]) {
      const f = filmSet(variant, textureScale, anisotropy);
      films[variant] = f;
      loose[variant] = looseDrops(f);
      disposables.push(f.front.normal, f.back.normal, f.right.normal, f.left.normal);
    }
    return films[variant];
  };
  // Water: clear beads drawn the way the eye reads them (see waterMaterial).
  const water = waterMaterial();
  // Inside: the beans' surface (from the photo of beans), and the bag's foil lining.
  const beanTex = beans ? new THREE.CanvasTexture(beans) : null;
  if (beanTex) beanTex.colorSpace = THREE.SRGBColorSpace;
  const beanTop = new THREE.MeshPhysicalMaterial({
    color: beanTex ? 0xffffff : 0x2a1a10,
    map: beanTex,
    roughness: 0.45,
    clearcoat: 0.3,
    envMap,
    envMapIntensity: 0.4,
  });
  // A heap of real 3D beans inside an open bag, on top of the beans' surface: a low mound in
  // layers, each bean a shade lighter or darker, tumbled at random.
  const heapGeo = beanGeometry(textureScale < 1 ? 16 : 22, textureScale < 1 ? 12 : 16);
  const heapMat = stageBeanMaterial(3, paper);
  heapMat.envMap = envMap;
  heapMat.envMapIntensity = 0.55;
  // Fewer beans in the heap on phones, fewer still on weak devices.
  const HEAP = textureScale < 0.5 ? 70 : textureScale < 1 ? 130 : 240;
  const heapMatrices = (() => {
    const list: THREE.Matrix4[] = [];
    const halfW = (BAG_W / 2) * 0.88;
    const halfD = (BAG_D / 2) * 0.78;
    const surface = BEANS_V * BODY_H - BAG_HEIGHT / 2;
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    for (let i = 0; i < HEAP; i++) {
      const x = (hash(i * 3.17) * 2 - 1) * halfW;
      const z = (hash(i * 7.31) * 2 - 1) * halfD;
      const mound = 0.07 * (1 - (x / halfW) ** 2) * (1 - (z / halfD) ** 2);
      p.set(x, surface + mound * hash(i * 1.9) + (i % 3) * 0.012, z);
      e.set(hash(i * 2.3) * 6.28, hash(i * 4.7) * 6.28, hash(i * 6.1) * 6.28);
      q.setFromEuler(e);
      sc.setScalar(0.05 + hash(i * 8.3) * 0.01);
      list.push(new THREE.Matrix4().compose(p, q, sc));
    }
    return list;
  })();
  const shade = new THREE.Color();
  function makeHeap() {
    const mesh = new THREE.InstancedMesh(heapGeo, heapMat, HEAP);
    heapMatrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, shade.setScalar(0.75 + hash(i * 5.3) * 0.5));
    });
    mesh.frustumCulled = false;
    return mesh;
  }
  const liner = new THREE.MeshPhysicalMaterial({
    color: 0x2c2a28,
    metalness: 0.8,
    roughness: 0.42,
    side: THREE.BackSide,
    envMap,
    envMapIntensity: 0.5,
  });
  const disposables: { dispose(): void }[] = [
    bodyGeo,
    sealGeo,
    discGeo,
    ringGeo,
    dotGeo,
    paper,
    seal,
    valveFace,
    water,
    dome,
    beanTop,
    liner,
    heapGeo,
    heapMat,
    ...(beanTex ? [beanTex] : []),
  ];
  const looks = new Map<
    string,
    { mats: THREE.Material[]; variant: number; own: { dispose(): void }[] }
  >();
  const vV = 0.82;
  const slope = (frontZ(vV + 0.01) - frontZ(vV - 0.01)) / (BODY_H * 0.02);

  function look(info: BagInfo) {
    const key = JSON.stringify(info);
    const hit = looks.get(key);
    if (hit) return hit;
    // The design in this coffee's own colour, with gold foil (bronze on light bags).
    const print = bagPrint(info.bagColor);
    // Coffees alternate between the two sets of drops.
    const variant = looks.size % 2;
    const film = filmFor(variant);
    const artKey = JSON.stringify([
      "bag",
      info,
      font,
      fontReady,
      textureScale,
      variant,
      beans ? [beans.width, beans.height] : null,
    ]);
    const t = bagTextures(info, print, font, anisotropy, textureScale, film, beans, artKey);
    const body = new THREE.Color(print.body);
    // Soft-touch film: a faint sheen in the bag's own colour, and only soft reflections, so the
    // colour stays rich instead of going grey.
    const matte = {
      normalMap: paper,
      normalScale: new THREE.Vector2(0.14, 0.14),
      sheen: 0.18,
      sheenRoughness: 0.8,
      // A faint warm sheen at grazing angles, in the bag's own colour (never grey).
      sheenColor: body.clone().lerp(new THREE.Color("#fff1dc"), print.light ? 0.3 : 0.18),
      envMap,
    };
    const printed = (maps: (typeof t)["front"], f: Film) =>
      new THREE.MeshPhysicalMaterial({
        ...matte,
        ...maps,
        // This face's own film: creases, zip, seams and drops.
        normalMap: f.normal,
        normalScale: new THREE.Vector2(1, 1),
        metalness: 1,
        roughness: 1,
        envMapIntensity: 0.55,
        // A laminated plastic pouch: a clear, glossy layer over the matte print. It follows the
        // film's creases, so highlights run along every crinkle as the bag turns.
        clearcoat: 0.35,
        clearcoatRoughness: 0.3,
        clearcoatNormalMap: f.normal,
        clearcoatNormalScale: new THREE.Vector2(0.45, 0.45),
      });
    const plain = new THREE.MeshPhysicalMaterial({
      ...matte,
      color: body,
      roughness: ROUGH_MATTE / 255,
      envMapIntensity: 0.55,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
    });
    const sealMat = new THREE.MeshPhysicalMaterial({
      color: body.clone().multiplyScalar(0.8),
      roughness: 0.55,
      bumpMap: seal,
      bumpScale: 1.2,
      // Black like the bag: only a faint sheen on its ribs.
      sheen: 0.15,
      sheenColor: new THREE.Color("#3a352e"),
      envMap,
      envMapIntensity: 1,
    });
    const valveMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#1a1a1a"),
      roughness: 0.32,
      clearcoat: 0.6,
      envMap,
    });
    const ringMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(print.foil ? print.ink : "#c8a96a"),
      metalness: 1,
      roughness: 0.3,
      envMap,
      envMapIntensity: 1.4,
    });
    // BoxGeometry face order: +x (right side), -x, +y, -y, +z (front), -z (back).
    const valveTop = new THREE.MeshPhysicalMaterial({
      map: valveFace,
      roughness: 0.4,
      clearcoat: 0.5,
      envMap,
    });
    const mats = [
      printed(t.side, film.right),
      printed(t.left, film.left),
      // The top face: folded away out of sight when sealed, the beans when open.
      beanTop,
      plain,
      printed(t.front, film.front),
      printed(t.back, film.back),
      sealMat,
      valveMat,
      ringMat,
      valveTop,
    ];
    const own = [
      ...mats.filter((m) => m !== beanTop),
      ...[t.front, t.side, t.left, t.back].flatMap((f) => [f.map, f.metalnessMap]),
    ];
    const made = { mats, variant, own };
    looks.set(key, made);
    return made;
  }

  return {
    prepare(info) {
      look(info);
    },
    make(info) {
      const { mats, variant } = look(info);
      const body = new THREE.Mesh(bodyGeo, mats.slice(0, 6));
      body.position.y = BODY_H / 2 - BAG_HEIGHT / 2;
      const sealMesh = new THREE.Mesh(sealGeo, mats[6]);
      sealMesh.position.y = BODY_H + SEAL_H / 2 - 0.012 - BAG_HEIGHT / 2;
      const valve = new THREE.Group();
      const ring = new THREE.Mesh(ringGeo, mats[8]);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.007;
      // CylinderGeometry's groups: side, top (facing out once turned), bottom.
      valve.add(
        new THREE.Mesh(discGeo, [mats[7], mats[9], mats[7]]),
        ring,
        new THREE.Mesh(dotGeo, mats[7]),
      );
      valve.rotation.x = Math.PI / 2 + Math.atan(slope);
      valve.position.set(0, BODY_H * vV - BAG_HEIGHT / 2, frontZ(vV) + 0.004);
      // The lining, seen only from inside once the bag is open.
      const lining = new THREE.Mesh(bodyGeo, liner);
      lining.position.copy(body.position);
      lining.scale.setScalar(0.995);
      lining.visible = false;
      const group = new THREE.Group();
      group.add(body, lining, sealMesh, valve);
      group.userData.open = {
        body,
        lining,
        seal: sealMesh,
        sealY: sealMesh.position.y,
        heap: null as THREE.InstancedMesh | null,
        t: 0,
      };
      const list = loose[variant] ?? [];
      if (list.length > 0) {
        // Each drop and its trail. Its instance buffer is the bag's own (freed by unmake).
        const drops = new THREE.InstancedMesh(dome, water, list.length * DROP_INSTANCES);
        drops.renderOrder = 2;
        drops.frustumCulled = false;
        placeDrops(drops, list, 0);
        group.add(drops);
        group.userData.drops = { mesh: drops, list, t: 0 };
      }
      return group;
    },
    light(dir) {
      (water.uniforms.uLight.value as THREE.Vector3).copy(dir).normalize();
    },
    open(bag, t) {
      const o = bag.userData.open as
        | {
            body: THREE.Mesh;
            lining: THREE.Mesh;
            seal: THREE.Mesh;
            sealY: number;
            heap: THREE.InstancedMesh | null;
            t: number;
          }
        | undefined;
      if (!o || Math.abs(o.t - t) < 1e-4) return;
      // The beans inside, made the first time this bag opens.
      if (t > 0 && !o.heap) {
        o.heap = makeHeap();
        bag.add(o.heap);
      }
      o.t = t;
      // The seal tears away first, up and off to one side; then the top opens.
      const tear = smooth(0, 0.4, t);
      o.seal.position.set(tear * 0.25, o.sealY + tear * 0.45, tear * 0.1);
      o.seal.rotation.set(0, tear * 0.4, tear * 0.9);
      o.seal.visible = tear < 0.98;
      o.seal.scale.setScalar(1 - smooth(0.25, 0.4, t) * 0.4);
      const mouth = smooth(0.2, 0.65, t);
      o.body.morphTargetInfluences![0] = mouth;
      o.lining.morphTargetInfluences![0] = mouth;
      o.lining.visible = mouth > 0.001;
      if (o.heap) {
        o.heap.visible = mouth > 0.05;
        // They settle up into view as the top opens.
        o.heap.position.y = (mouth - 1) * 0.08;
      }
    },
    run(bag, t) {
      const d = bag.userData.drops as
        { mesh: THREE.InstancedMesh; list: LooseDrop[]; t: number } | undefined;
      if (!d || Math.abs(d.t - t) < 1e-4) return;
      d.t = t;
      placeDrops(d.mesh, d.list, t);
    },
    unmake(bag) {
      (bag.userData.drops as { mesh: THREE.InstancedMesh } | undefined)?.mesh.dispose();
      (bag.userData.open as { heap: THREE.InstancedMesh | null } | undefined)?.heap?.dispose();
      bag.removeFromParent();
    },
    forget(info) {
      const key = JSON.stringify(info);
      for (const d of looks.get(key)?.own ?? []) d.dispose();
      looks.delete(key);
    },
    warm(renderer) {
      const seen = new Set<THREE.Texture>();
      for (const { mats } of looks.values()) {
        for (const m of mats) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) seen.add(v);
        }
      }
      for (const t of seen) renderer.initTexture(t);
    },
    dispose() {
      for (const d of disposables) d.dispose();
      for (const { own } of looks.values()) for (const d of own) d.dispose();
      looks.clear();
    },
  };
}

/**
 * The LENS bean mark in 3D: the bean's outline (14 × 20 in the mark's own units) with its S
 * crease cut right through, extruded and bevelled like a cast badge. Same drawing as
 * components/brand/glyph.tsx. About one unit tall, centred.
 */
export function markGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absellipse(16, 22, 14, 20, 0, Math.PI * 2, false, 0);
  // The crease: the mark's two curves, thickened into a thin S-shaped slot with round ends.
  const curve = new THREE.CurvePath<THREE.Vector2>();
  curve.add(
    new THREE.CubicBezierCurve(
      new THREE.Vector2(21, 5),
      new THREE.Vector2(12, 5),
      new THREE.Vector2(11, 15),
      new THREE.Vector2(16, 22),
    ),
  );
  curve.add(
    new THREE.CubicBezierCurve(
      new THREE.Vector2(16, 22),
      new THREE.Vector2(21, 29),
      new THREE.Vector2(20, 39),
      new THREE.Vector2(11, 39),
    ),
  );
  const steps = 64;
  const half = 1.35;
  const pts = curve.getSpacedPoints(steps);
  const left: THREE.Vector2[] = [];
  const right: THREE.Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(steps, i + 1)];
    const t = b.clone().sub(a).normalize();
    const nrm = new THREE.Vector2(-t.y, t.x).multiplyScalar(half);
    left.push(pts[i].clone().add(nrm));
    right.push(pts[i].clone().sub(nrm));
  }
  const hole = new THREE.Path();
  hole.moveTo(left[0].x, left[0].y);
  for (const p of left) hole.lineTo(p.x, p.y);
  // Round end at the bottom, back along the other side, round end at the top.
  const end = pts[steps];
  const endA = Math.atan2(left[steps].y - end.y, left[steps].x - end.x);
  hole.absarc(end.x, end.y, half, endA, endA - Math.PI, true);
  for (let i = steps; i >= 0; i--) hole.lineTo(right[i].x, right[i].y);
  const start = pts[0];
  const startA = Math.atan2(right[0].y - start.y, right[0].x - start.x);
  hole.absarc(start.x, start.y, half, startA, startA - Math.PI, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 4.2,
    bevelEnabled: true,
    bevelThickness: 1.1,
    bevelSize: 0.9,
    bevelSegments: 5,
    curveSegments: 72,
  });
  g.center();
  // SVG y runs down; turn it the right way up and bring it to one unit tall.
  g.scale(1 / 42, -1 / 42, 1 / 42);
  g.computeVertexNormals();
  return g;
}
