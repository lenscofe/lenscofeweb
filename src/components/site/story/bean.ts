import * as THREE from "three";
import { cachedCanvas } from "./art-cache";

/*
 * The roasted coffee bean, used by the homepage story's 3D scene, with the small maths helpers
 * the story's modules share.
 */

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Deterministic 1D value noise. */
export function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise1(x: number) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
}

export type RoastLevel = "light" | "medium" | "dark";

/** Bean colour and finish by roast: darker roasts are browner and a little oily. */
export const BEAN_LOOK: Record<
  RoastLevel,
  { color: string; roughness: number; clearcoat: number }
> = {
  light: { color: "#7a4f30", roughness: 0.6, clearcoat: 0 },
  medium: { color: "#6b4126", roughness: 0.45, clearcoat: 0.15 },
  dark: { color: "#3b2417", roughness: 0.32, clearcoat: 0.5 },
};

/**
 * One roasted coffee bean, about 1 long (z), 0.78 wide (x) and 0.45 thick (y): a domed back and
 * a flatter face (y < 0) with the S-shaped centre crease, its edges slightly raised, and pale
 * chaff left inside the crease (vertex colour). A little noise keeps it from looking machined.
 */
export function beanGeometry(widthSegments = 40, heightSegments = 32): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, widthSegments, heightSegments);
  g.rotateX(Math.PI / 2); // poles at the bean's two ends
  const pos = g.attributes.position as THREE.BufferAttribute;
  const colors: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    // Gather the vertices around each ring towards the middle of the flat face, where the crease
    // needs them; the plain domed back gets fewer.
    const ring = Math.hypot(pos.getX(i), pos.getY(i));
    const a = Math.atan2(pos.getX(i), -pos.getY(i));
    const warped = Math.sign(a) * Math.PI * (Math.abs(a) / Math.PI) ** 1.5;
    const x = Math.sin(warped) * ring;
    const y = -Math.cos(warped) * ring;
    const z = pos.getZ(i);
    let X = x * 0.39;
    let Y = y > 0 ? y * 0.29 : y * 0.16;
    const Z = z * 0.5;
    const face = smooth(-0.05, -0.3, y); // 1 on the flat face
    const along = 1 - Math.abs(z) ** 5; // the crease fades out at the ends
    const d = X - 0.055 * Math.sin(z * Math.PI * 1.1); // distance from the S-curve
    const groove = Math.exp(-(d * d) / (0.028 * 0.028)) * along * face;
    const lips = Math.exp(-((Math.abs(d) - 0.07) ** 2) / (0.03 * 0.03)) * along * face;
    Y += groove * 0.14 - lips * 0.016;
    const n = (noise1(x * 7.1 + 3.3) + noise1(z * 6.3 + y * 5.1) - 1) * 0.012;
    X *= 1 + n;
    Y *= 1 + n * 0.8;
    pos.setXYZ(i, X, Y, Z);
    // Uneven roast: soft mottling across the surface, paler chaff in the crease.
    const mottle = (noise1(x * 4.3 + z * 3.1 + 7.7) + noise1(y * 5.7 - z * 4.9 + 2.3)) * 0.5;
    const shade = (0.86 + mottle * 0.26) * (1 + groove * 1.1 - lips * 0.12);
    colors.push(shade, shade * 0.97, shade * 0.92);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** The bean's surface for a roast. Instances can tint it (setColorAt); vertex colours add chaff. */
export function beanMaterial(roast: RoastLevel, normalMap: THREE.Texture | null) {
  const look = BEAN_LOOK[roast];
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(look.color),
    roughness: look.roughness,
    clearcoat: look.clearcoat,
    clearcoatRoughness: 0.45,
    sheen: 0.2,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color("#a07850"),
    normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    vertexColors: true,
  });
}

/**
 * The roast as heat takes it: raw green coffee, then light, medium and dark, to the oily,
 * nearly black beans of a very dark roast. The story's floating beans span all of them.
 */
export const ROAST_STAGES = [
  // Raw: grey-green, dry and matte, its silver skin catching a pale sheen.
  { color: "#6f6f55", roughness: 0.82, clearcoat: 0, sheen: "#9c9c80" },
  // Light (cinnamon): tan and dry.
  { color: "#a36a3c", roughness: 0.66, clearcoat: 0, sheen: "#d9a878" },
  // Medium: chestnut, a soft sheen.
  { color: "#6b4126", roughness: 0.45, clearcoat: 0.15, sheen: "#a07850" },
  // Dark: deep brown, oils starting to show.
  { color: "#3b2417", roughness: 0.32, clearcoat: 0.5, sheen: "#7a5a40" },
  // Very dark: nearly black and glossy with oil.
  { color: "#1c120b", roughness: 0.26, clearcoat: 0.7, sheen: "#5a4030" },
] as const;

/** Where each named roast sits in ROAST_STAGES. */
export const STAGE_OF: Record<RoastLevel, number> = { light: 1, medium: 2, dark: 3 };

export function stageBeanMaterial(stage: number, normalMap: THREE.Texture | null) {
  const look = ROAST_STAGES[Math.min(ROAST_STAGES.length - 1, Math.max(0, stage))];
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(look.color),
    roughness: look.roughness,
    clearcoat: look.clearcoat,
    clearcoatRoughness: 0.3,
    sheen: 0.25,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(look.sheen),
    normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    vertexColors: true,
  });
}

function beanCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d")! };
}

let paper: HTMLCanvasElement | null = null;

/** A soft paper-wrinkle normal map, drawn once. */
export function paperNormalMap(): THREE.CanvasTexture {
  const size = 512;
  // Painted once per visit (both the shared engine and the bag kit use it), and kept between
  // visits (see art-cache).
  paper ??= cachedCanvas(JSON.stringify(["paper", size]), size, size, () => paintPaper(size));
  const hc = paper;
  const t = new THREE.CanvasTexture(hc);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function paintPaper(size: number): HTMLCanvasElement {
  const { c: hc, ctx: h } = beanCanvas(size, size);
  h.fillStyle = "#808080";
  h.fillRect(0, 0, size, size);
  // Broad, soft creases from up-scaled random noise at two scales.
  for (const [cells, alpha] of [
    [10, 0.55],
    [36, 0.25],
  ] as const) {
    const { c, ctx } = beanCanvas(cells, cells);
    const img = ctx.createImageData(cells, cells);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = n;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    h.globalAlpha = alpha;
    h.imageSmoothingEnabled = true;
    h.imageSmoothingQuality = "high";
    h.drawImage(c, 0, 0, size, size);
  }
  h.globalAlpha = 1;
  const src = h.getImageData(0, 0, size, size).data;
  const out = h.createImageData(size, size);
  const at = (x: number, y: number) =>
    src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
      const len = Math.hypot(dx, dy, 1);
      const o = (y * size + x) * 4;
      out.data[o] = (-dx / len) * 127 + 128;
      out.data[o + 1] = (dy / len) * 127 + 128;
      out.data[o + 2] = (1 / len) * 127 + 128;
      out.data[o + 3] = 255;
    }
  }
  h.putImageData(out, 0, 0);
  return hc;
}
