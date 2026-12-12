import * as THREE from "three";
import { markGeometry } from "./bag";
import { clamp01, smooth } from "./bean";

/*
 * "Coffee Arabica" as real 3D letters standing in a ring round the bag, in the site's own
 * typeface: each letter is drawn, its outline traced and extruded with a bevel. The LENS bean
 * sits between the repeats. Letters rise into place one after another and fold away again.
 *
 * Also the ribbon that winds round the bag carrying the coffee's facts: a strip with a gentle
 * wave and twist (not a flat band), printed on both sides so it always reads the right way.
 */

/* ── Letters from the brand font ─────────────────────────────────── */

interface Glyph {
  geometry: THREE.BufferGeometry | null;
  /** Width it takes up, in cap heights. */
  advance: number;
}

/** Trace the inside of a coverage image (0…1 per pixel) at 0.5: closed loops, in pixels. */
function trace(a: Float32Array, w: number, h: number): [number, number][][] {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]);
  const W = w + 1;
  // Edge keys: horizontal edge from (x,y) to (x+1,y) is 2k, vertical from (x,y) to (x,y+1) is
  // 2k+1, k = y * W + x (corner grid, one wider than the image).
  const point = new Map<number, [number, number]>();
  const key = (x: number, y: number, vertical: boolean) => (y * W + x) * 2 + (vertical ? 1 : 0);
  const edge = (x: number, y: number, vertical: boolean) => {
    const k = key(x, y, vertical);
    if (!point.has(k)) {
      const a0 = at(x, y);
      const a1 = vertical ? at(x, y + 1) : at(x + 1, y);
      const t = Math.abs(a1 - a0) < 1e-6 ? 0.5 : (0.5 - a0) / (a1 - a0);
      point.set(k, vertical ? [x, y + t] : [x + t, y]);
    }
    return k;
  };
  const links = new Map<number, number[]>();
  const link = (p: number, q: number) => {
    (links.get(p) ?? links.set(p, []).get(p)!).push(q);
    (links.get(q) ?? links.set(q, []).get(q)!).push(p);
  };
  for (let y = -1; y < h; y++) {
    for (let x = -1; x < w; x++) {
      const tl = at(x, y) > 0.5 ? 8 : 0;
      const tr = at(x + 1, y) > 0.5 ? 4 : 0;
      const br = at(x + 1, y + 1) > 0.5 ? 2 : 0;
      const bl = at(x, y + 1) > 0.5 ? 1 : 0;
      const c = tl | tr | br | bl;
      if (c === 0 || c === 15) continue;
      const T = () => edge(x, y, false);
      const B = () => edge(x, y + 1, false);
      const L = () => edge(x, y, true);
      const R = () => edge(x + 1, y, true);
      switch (c) {
        case 1:
        case 14:
          link(L(), B());
          break;
        case 2:
        case 13:
          link(B(), R());
          break;
        case 3:
        case 12:
          link(L(), R());
          break;
        case 4:
        case 11:
          link(T(), R());
          break;
        case 6:
        case 9:
          link(T(), B());
          break;
        case 7:
        case 8:
          link(L(), T());
          break;
        case 5:
          link(L(), T());
          link(B(), R());
          break;
        case 10:
          link(T(), R());
          link(L(), B());
          break;
      }
    }
  }
  const loops: [number, number][][] = [];
  const seen = new Set<number>();
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const loop: [number, number][] = [];
    let prev = -1;
    let cur = start;
    while (!seen.has(cur)) {
      seen.add(cur);
      loop.push(point.get(cur)!);
      const next = links.get(cur)!.find((q) => q !== prev && !seen.has(q));
      if (next === undefined) break;
      prev = cur;
      cur = next;
    }
    if (loop.length >= 6) loops.push(loop);
  }
  return loops;
}

/** Fewer points along a closed loop, keeping its shape within `eps` pixels. */
function simplify(loop: [number, number][], eps: number): [number, number][] {
  const n = loop.length;
  const keep = new Uint8Array(n);
  const rdp = (i: number, j: number) => {
    const [ax, ay] = loop[i];
    const [bx, by] = loop[j % n];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let best = -1;
    let far = 0;
    for (let k = i + 1; k < j; k++) {
      const [px, py] = loop[k % n];
      const d = Math.abs((px - ax) * dy - (py - ay) * dx) / len;
      if (d > far) {
        far = d;
        best = k;
      }
    }
    if (far > eps && best > 0) {
      keep[best % n] = 1;
      rdp(i, best);
      rdp(best, j);
    }
  };
  keep[0] = 1;
  const half = Math.floor(n / 2);
  keep[half] = 1;
  rdp(0, half);
  rdp(half, n);
  return loop.filter((_, i) => keep[i]);
}

function contains(poly: [number, number][], [x, y]: [number, number]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** One letter as an extruded, bevelled solid: one cap height tall, centred on its advance. */
function glyph(
  ch: string,
  font: string,
  weight: number,
  depth: number,
  bevelSegments: number,
): Glyph {
  const px = 200;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.font = `${weight} ${px}px ${font}`;
  const cap = ctx.measureText("H").actualBoundingBoxAscent || px * 0.72;
  const m = ctx.measureText(ch);
  const advance = m.width / cap;
  if (!ch.trim()) return { geometry: null, advance };
  const pad = 8;
  const left = Math.ceil(m.actualBoundingBoxLeft);
  c.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2;
  c.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2;
  const base = pad + Math.ceil(m.actualBoundingBoxAscent);
  ctx.font = `${weight} ${px}px ${font}`;
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(ch, pad + left, base);
  const img = ctx.getImageData(0, 0, c.width, c.height).data;
  const cov = new Float32Array(c.width * c.height);
  for (let i = 0; i < cov.length; i++) cov[i] = img[i * 4 + 3] / 255;
  const loops = trace(cov, c.width, c.height).map((l) => simplify(l, 0.35));
  // Outlines are inside an even number of others; holes, an odd number.
  const depthOf = loops.map((l, i) => loops.filter((o, j) => j !== i && contains(o, l[0])).length);
  const toShape = (l: [number, number][]) =>
    l.map(([x, y]) => new THREE.Vector2((x - pad - left) / cap - advance / 2, (base - y) / cap));
  const shapes: THREE.Shape[] = [];
  loops.forEach((l, i) => {
    if (depthOf[i] % 2 !== 0) return;
    const shape = new THREE.Shape(toShape(l));
    loops.forEach((hole, j) => {
      if (depthOf[j] === depthOf[i] + 1 && contains(l, hole[0])) {
        shape.holes.push(new THREE.Path(toShape(hole)));
      }
    });
    shapes.push(shape);
  });
  if (shapes.length === 0) return { geometry: null, advance };
  const geometry = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.02,
    bevelSegments,
  });
  // Centred on its middle: half the cap above and below, half its depth in front and behind.
  geometry.translate(0, -0.5, -depth / 2);
  geometry.computeVertexNormals();
  return { geometry, advance };
}

/** 0 → 1 with a small overshoot past 1 before settling. */
function easeOutBack(k: number) {
  const c = 1.4;
  const t = clamp01(k) - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
}

/* ── The ring ────────────────────────────────────────────────────── */

export interface TypeRing {
  group: THREE.Group;
  /** The ring's radius in its own units (cap heights): scale the group to size it. */
  radius: number;
  /** reveal 0…1 (letters rise in one by one), dark: ink for a light page. */
  update(reveal: number, time: number, dark: boolean): void;
  dispose(): void;
}

export function createTypeRing(opts: {
  text: string;
  font: string;
  envMap: THREE.Texture;
  /** How many times the words go round. */
  repeats?: number;
  /** Simpler bevels on phones. */
  phone: boolean;
}): TypeRing {
  const depth = 0.26;
  const cache = new Map<string, Glyph>();
  const get = (ch: string) => {
    let g = cache.get(ch);
    if (!g) {
      g = glyph(ch, opts.font, 900, depth, opts.phone ? 2 : 3);
      cache.set(ch, g);
    }
    return g;
  };
  const face = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#f6efe6"),
    roughness: 0.42,
    clearcoat: 0.35,
    clearcoatRoughness: 0.4,
    sheen: 0.4,
    sheenColor: new THREE.Color("#ffffff"),
    envMap: opts.envMap,
    envMapIntensity: 0.8,
  });
  // The letters' sides: gold, like the foil on the bags.
  const sides = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#c8a96a"),
    metalness: 1,
    roughness: 0.36,
    envMap: opts.envMap,
    envMapIntensity: 1.1,
  });
  const beanGeo = markGeometry();
  const beanMat = sides;

  const tracking = 0.07;
  const items: { mesh: THREE.Object3D; x: number; size: number }[] = [];
  let x = 0;
  const repeats = opts.repeats ?? 2;
  const word = opts.text.toUpperCase();
  for (let r = 0; r < repeats; r++) {
    for (const ch of word) {
      const g = get(ch);
      if (g.geometry) {
        const mesh = new THREE.Mesh(g.geometry, [face, sides]);
        items.push({ mesh, x: x + g.advance / 2, size: 1 });
      }
      x += g.advance + tracking;
    }
    // The bean between repeats.
    x += 0.35;
    items.push({ mesh: new THREE.Mesh(beanGeo, beanMat), x: x + 0.3, size: 0.95 });
    x += 0.6 + 0.35;
  }
  const total = x;
  const radius = total / (Math.PI * 2);
  const group = new THREE.Group();
  for (const it of items) group.add(it.mesh);
  const N = items.length;

  const ink = new THREE.Color("#24160e");
  const white = new THREE.Color("#ffffff");
  const cream = new THREE.Color("#f6efe6");

  return {
    group,
    radius,
    update(reveal, time, dark) {
      face.color.copy(dark ? ink : cream);
      // A white sheen would wash dark ink out to grey on a light page: tint it instead (turning
      // sheen off would recompile the shader mid-scroll).
      face.sheenColor.copy(dark ? ink : white);
      items.forEach((it, i) => {
        // Front letters first: each rises in turn, overshooting a touch, then settles.
        const start = (i / N) * 0.6;
        const k = smooth(start, start + 0.4, reveal);
        const o = it.mesh;
        o.visible = k > 0.002;
        if (!o.visible) return;
        const a = (it.x / total) * Math.PI * 2;
        // Up from below, tipping upright, with a small overshoot; then a gentle bob, out of step
        // letter to letter.
        const bob = Math.sin(time * 1.3 + i * 0.45) * 0.05 * k;
        o.position.set(Math.sin(a) * radius, (1 - k) * -1.4 + bob, Math.cos(a) * radius);
        // Turned to face out first, then tipped about its own width (so letters at the sides
        // tip towards the middle as they rise, not sideways).
        o.rotation.order = "YXZ";
        o.rotation.set((1 - k) * -1.3, a, 0);
        o.scale.setScalar(it.size * easeOutBack(k));
      });
    },
    dispose() {
      for (const g of cache.values()) g.geometry?.dispose();
      beanGeo.dispose();
      face.dispose();
      sides.dispose();
    },
  };
}

/* ── The ribbon ──────────────────────────────────────────────────── */

/**
 * A closed strip of radius 1 round the y axis: it rises and falls twice on the way round and
 * twists a little, like a ribbon tied loosely round the bag. u runs along it (0…1), v across.
 */
export function ribbonGeometry(segments = 360, width = 0.17, wave = 0.14, twist = 0.55) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = t * Math.PI * 2;
    c.set(Math.sin(a), wave * Math.sin(2 * a + 0.6), Math.cos(a));
    n.set(Math.sin(a), 0, Math.cos(a));
    const tw = twist * Math.sin(3 * a);
    d.set(0, Math.cos(tw), 0).addScaledVector(n, Math.sin(tw));
    for (const side of [-1, 1]) {
      pos.push(
        c.x + d.x * side * width * 0.5,
        c.y + d.y * side * width * 0.5,
        c.z + d.z * side * width * 0.5,
      );
      uv.push(t, side < 0 ? 0 : 1);
    }
    if (i < segments) {
      const k = i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
