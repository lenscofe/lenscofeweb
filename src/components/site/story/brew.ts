import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hash, lerp, noise1 } from "./bean";

/*
 * The coffee ceremony pieces for the homepage flow, built the same way as the beans: shapes made
 * in code, a little noise in the vertex colours so the surface is not machined, and the shared
 * fine normal map for its texture.
 *
 * - Ground coffee: small irregular chunks (instanced).
 * - Jebena: the black clay pot (round body, long neck, short spout, handle), about 1 tall,
 *   centred on its body.
 * - The coffee's surface: a small wave simulation, so the stream rings it and it sloshes.
 * - Cini: the small white porcelain cup without a handle, with a thin gold rim and the coffee
 *   inside, about 0.42 tall and 0.73 wide, standing on y = 0.
 */

/** (radius, height) points of a turned shape, bottom to top. */
type Profile = [number, number][];

const v2 = (p: Profile) => p.map(([r, y]) => new THREE.Vector2(r, y));

/** Soft mottling, like the beans' roast: a shade around 1 for each vertex. */
function mottle(g: THREE.BufferGeometry, depth: number) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const colors: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const m = (noise1(x * 6.1 + z * 4.7 + 1.3) + noise1(y * 7.3 - z * 5.9 + 4.1)) * 0.5;
    const shade = 1 - depth + m * depth * 2;
    colors.push(shade, shade * 0.98, shade * 0.95);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
}

/** A tube along a curve whose radius goes from r0 to r1. */
function taperedTube(points: THREE.Vector3[], r0: number, r1: number, segments = 40, radial = 18) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const centre = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, centre);
    const r = lerp(r0, r1, t);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(centre).multiplyScalar(r).add(centre);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return { geometry: g, curve };
}

/* ── Jebena ──────────────────────────────────────────────────────── */

// Shaped after real Ethiopian jebenas: a round body on a small flat foot, a long neck with
// incised rings where it meets the shoulder and a flared, trumpet-like lip, a short conical
// spout out of the shoulder, and a strap handle from high on the neck down to the shoulder.
const JEBENA_BODY: Profile = (() => {
  const p: Profile = [
    [0, 0],
    [0.13, 0],
    [0.15, 0.008],
    [0.162, 0.03],
  ];
  // The round body: an ellipse, 0.315 wide and 0.27 high, around y = 0.285.
  for (let i = 0; i <= 22; i++) {
    const t = lerp(-0.6, 0.74, i / 22) * (Math.PI / 2);
    p.push([0.315 * Math.cos(t), 0.285 + 0.27 * Math.sin(t)]);
  }
  p.push(
    // Shoulder into the neck, with two incised rings at its foot.
    [0.095, 0.565],
    [0.078, 0.595],
    [0.072, 0.615],
    [0.066, 0.622],
    [0.072, 0.629],
    [0.066, 0.637],
    [0.071, 0.644],
    // The neck, flaring into the lip, then down inside the opening.
    [0.066, 0.68],
    [0.062, 0.76],
    [0.064, 0.82],
    [0.072, 0.865],
    [0.086, 0.905],
    [0.1, 0.935],
    [0.106, 0.948],
    [0.1, 0.952],
    [0.088, 0.944],
    [0.072, 0.915],
    [0.058, 0.885],
    [0, 0.875],
  );
  return p;
})();

/**
 * The texture height (the turned body's v, 0 at the foot … 1 inside the opening) at height y on
 * the outside of the pot: where the clay maps paint the shoulder's band.
 */
export function jebenaV(y: number) {
  const n = JEBENA_BODY.length - 1;
  for (let j = 0; j < n; j++) {
    const [, y0] = JEBENA_BODY[j];
    const [, y1] = JEBENA_BODY[j + 1];
    if (y1 > y0 && y >= y0 && y <= y1) return (j + (y - y0) / (y1 - y0)) / n;
  }
  return 1;
}
/** The incised band on the shoulder (texture v, bottom to top). */
export const JEBENA_BAND: [number, number] = [jebenaV(0.44), jebenaV(0.5)];
/** A plain stretch of the neck (texture v), where the spout and handle take their clay from. */
const JEBENA_PLAIN: [number, number] = [jebenaV(0.69), jebenaV(0.79)];

/** The spout's, handle's and spout rim's texture: plain clay from the neck, not the band. */
function plainUvs(g: THREE.BufferGeometry, u0: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const [v0, v1] = JEBENA_PLAIN;
  for (let i = 0; i < uv.count; i++) {
    // Tubes: x runs along, y round. Round goes once across the map, which wraps: no seam, and
    // about the neck's own scale.
    uv.setXY(i, u0 + uv.getY(i), v0 + uv.getX(i) * (v1 - v0));
  }
}

/** Shift so the origin is in the upper body: the jebena tips about there when it pours. */
const JEBENA_LIFT = -0.36;
/** Height of the jebena (bottom to lip). */
export const JEBENA_HEIGHT = 0.952;

export interface JebenaModel {
  geometry: THREE.BufferGeometry;
  /** Where the coffee leaves the spout (model space). */
  spoutTip: THREE.Vector3;
  /** The opening at the top of the neck, where the grounds go in (model space). */
  mouth: THREE.Vector3;
}

export function jebenaModel(segments = 72): JebenaModel {
  const body = new THREE.LatheGeometry(v2(JEBENA_BODY), segments);
  // Short and conical, out of the shoulder.
  const spout = taperedTube(
    [
      new THREE.Vector3(0.19, 0.4, 0),
      new THREE.Vector3(0.27, 0.455, 0),
      new THREE.Vector3(0.34, 0.51, 0),
      new THREE.Vector3(0.4, 0.565, 0),
    ],
    0.07,
    0.028,
    24,
  );
  const handle = taperedTube(
    [
      new THREE.Vector3(-0.05, 0.8, 0),
      new THREE.Vector3(-0.15, 0.83, 0),
      new THREE.Vector3(-0.25, 0.77, 0),
      new THREE.Vector3(-0.3, 0.62, 0),
      new THREE.Vector3(-0.285, 0.5, 0),
      new THREE.Vector3(-0.24, 0.44, 0),
    ],
    0.03,
    0.034,
    48,
    14,
  );
  // A strap, not a rod: flattened across the pot.
  handle.geometry.scale(1, 1, 1.35);
  // A rim around the spout's mouth, so it reads as an opening, not a cut.
  const mouth = new THREE.TorusGeometry(0.028, 0.006, 10, 24);
  const tip = spout.curve.getPointAt(1);
  const dir = spout.curve.getTangentAt(1).normalize();
  mouth.lookAt(dir);
  mouth.translate(tip.x, tip.y, tip.z);
  plainUvs(spout.geometry, 0.1);
  plainUvs(handle.geometry, 0.45);
  plainUvs(mouth, 0.8);

  const parts = [body, spout.geometry, handle.geometry, mouth];
  // (All four parts have position, normal, uv and colour, so they merge.)
  for (const g of parts) mottle(g, 0.06);
  const geometry = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  geometry.translate(0, JEBENA_LIFT, 0);
  return {
    geometry,
    spoutTip: tip.clone().setY(tip.y + JEBENA_LIFT),
    mouth: new THREE.Vector3(0, JEBENA_HEIGHT - 0.03 + JEBENA_LIFT, 0),
  };
}

/**
 * Burnished black clay (see clayPotMaps): a satin sheen polished in by hand, smoky brown where
 * the firing left it lighter, the incised band catching the light.
 */
export function jebenaMaterial(maps: {
  color: THREE.Texture;
  normal: THREE.Texture;
  rough: THREE.Texture;
}) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#ffffff"),
    map: maps.color,
    roughness: 1,
    roughnessMap: maps.rough,
    clearcoat: 0.12,
    clearcoatRoughness: 0.4,
    sheen: 0.25,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color("#5a4535"),
    envMapIntensity: 0.5,
    normalMap: maps.normal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    vertexColors: true,
    side: THREE.DoubleSide,
  });
}

/* ── Cini ────────────────────────────────────────────────────────── */

const CINI_OUTER: Profile = [
  [0, 0],
  [0.165, 0],
  [0.185, 0.008],
  [0.19, 0.03],
  [0.2, 0.042],
  [0.245, 0.09],
  [0.29, 0.17],
  [0.33, 0.28],
  [0.355, 0.38],
  [0.364, 0.415],
];
const CINI_INNER: Profile = [
  [0.35, 0.422],
  [0.342, 0.4],
  [0.318, 0.29],
  [0.278, 0.18],
  [0.225, 0.11],
  [0.15, 0.068],
  [0, 0.06],
];
export const CINI_RIM_Y = 0.419;
export const CINI_FULL_Y = 0.35;
export const CINI_EMPTY_Y = 0.062;

/** The inside wall's radius at height y (for the coffee's surface). */
export function ciniInnerRadius(y: number) {
  for (let i = CINI_INNER.length - 1; i > 0; i--) {
    const [r0, y0] = CINI_INNER[i];
    const [r1, y1] = CINI_INNER[i - 1];
    if (y >= y0 && y <= y1) return lerp(r0, r1, (y - y0) / (y1 - y0));
  }
  return y > CINI_INNER[0][1] ? CINI_INNER[0][0] : 0;
}

export function ciniGeometry(segments = 64) {
  const rim: Profile = [
    [0.364, 0.415],
    [0.362, 0.421],
    [0.356, 0.424],
    [0.35, 0.422],
  ];
  const g = new THREE.LatheGeometry(
    v2([...CINI_OUTER, ...rim.slice(1), ...CINI_INNER.slice(1)]),
    segments,
  );
  g.deleteAttribute("uv");
  mottle(g, 0.015);
  return g;
}

export function ciniMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#f7f4ef"),
    roughness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    sheen: 0.1,
    sheenColor: new THREE.Color("#ffffff"),
    vertexColors: true,
  });
}

/** The thin gold line round the rim, in the LENS gold. */
export function ciniRimGeometry(segments = 96) {
  const g = new THREE.TorusGeometry(0.359, 0.0055, 8, segments);
  g.rotateX(Math.PI / 2);
  g.translate(0, CINI_RIM_Y, 0);
  return g;
}

export function goldMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#c8a96a"),
    metalness: 1,
    roughness: 0.28,
  });
}

/** Freshly poured coffee: very dark, glossy, with a warm brown edge where it is thin. */
export function coffeeMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#120703"),
    roughness: 0.16,
    // Seen at a low angle, a room's worth of reflection turns the pool grey: keep it to the
    // highlights of the lights and a faint sheen of the room.
    envMapIntensity: 0.12,
  });
}

/* ── Ground coffee ───────────────────────────────────────────────── */

/** One irregular chunk of ground coffee, about 1 across. */
export function groundGeometry() {
  const g = new THREE.IcosahedronGeometry(0.5, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // The same corner gets the same push in every face it belongs to, so the chunk stays closed.
    const k =
      0.72 + hash(Math.round(x * 97) + Math.round(y * 57) * 3.1 + Math.round(z * 31) * 7.7) * 0.5;
    pos.setXYZ(i, x * k, y * k * 0.72, z * k * 0.86);
  }
  g.computeVertexNormals();
  return g;
}

export function groundMaterial() {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color("#3a1d0c"),
    roughness: 0.78,
    flatShading: true,
  });
}

/* ── The coffee's surface: a small wave simulation ───────────────── */

export interface CoffeeSurface {
  /** A disc of radius 1 in the xz plane, facing up; its heights follow the simulation. */
  geometry: THREE.BufferGeometry;
  /** A drop (or the stream) pushing the surface down at (x, z) on the unit disc. */
  push(x: number, z: number, strength: number): void;
  /** The whole surface tipped by a sideways shove (the cup moved): sloshes. */
  shove(x: number, z: number): void;
  /** Advances the simulation by dt seconds and updates the disc. */
  step(dt: number): void;
  reset(): void;
}

/**
 * The height field of the coffee in a cup: a grid running the wave equation (damped, with the
 * cup's wall reflecting the waves), sampled onto a round disc whose normals catch the light.
 */
export function coffeeSurface(grid = 36, rings = 14, segments = 48): CoffeeSurface {
  const N = grid;
  let h = new Float32Array(N * N);
  let prev = new Float32Array(N * N);
  const inside = new Uint8Array(N * N);
  const cx = (i: number) => (i / (N - 1)) * 2 - 1;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) inside[j * N + i] = cx(i) ** 2 + cx(j) ** 2 < 0.97 ? 1 : 0;
  }

  // The disc: a centre point and rings of points, wound to face up (+y).
  const count = 1 + rings * segments;
  const position = new Float32Array(count * 3);
  const flat: [number, number][] = [[0, 0]];
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      flat.push([Math.cos(a) * (r / rings), Math.sin(a) * (r / rings)]);
    }
  }
  const index: number[] = [];
  const at = (r: number, s: number) => 1 + (r - 1) * segments + (s % segments);
  for (let s = 0; s < segments; s++) index.push(0, at(1, s + 1), at(1, s));
  for (let r = 1; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      index.push(at(r, s), at(r, s + 1), at(r + 1, s));
      index.push(at(r, s + 1), at(r + 1, s + 1), at(r + 1, s));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setIndex(index);

  const sample = (x: number, z: number) => {
    const gx = ((x + 1) / 2) * (N - 1);
    const gz = ((z + 1) / 2) * (N - 1);
    const i = Math.min(N - 2, Math.max(0, Math.floor(gx)));
    const j = Math.min(N - 2, Math.max(0, Math.floor(gz)));
    const fx = gx - i;
    const fz = gz - j;
    const k = j * N + i;
    return (
      (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fz) + (h[k + N] * (1 - fx) + h[k + N + 1] * fx) * fz
    );
  };
  /** Heights (grid units) → disc units. */
  const AMP = 0.02;
  const update = () => {
    for (let v = 0; v < count; v++) {
      const [x, z] = flat[v];
      position[v * 3] = x;
      // Pinned at the wall (where the coffee meets the cup), free in the middle.
      const edge = 1 - (x * x + z * z) ** 3;
      position[v * 3 + 1] = Math.max(-0.12, Math.min(0.12, sample(x, z) * AMP)) * edge;
      position[v * 3 + 2] = z;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  update();

  // Pushes waiting for the next step (x, z, strength), and the shove.
  const MAX_PUSHES = 32;
  const pending = new Float32Array(MAX_PUSHES * 3);
  let pushes = 0;
  let tiltX = 0;
  let tiltZ = 0;
  let acc = 0;
  const STEP = 1 / 120;
  const C = 0.42; // wave speed² (stable below 0.5)
  const DAMP = 0.993;

  return {
    geometry,
    push(x, z, strength) {
      if (pushes >= MAX_PUSHES) return;
      pending[pushes * 3] = x;
      pending[pushes * 3 + 1] = z;
      pending[pushes * 3 + 2] = strength;
      pushes++;
    },
    shove(x, z) {
      tiltX += x;
      tiltZ += z;
    },
    step(dt) {
      acc = Math.min(acc + dt, STEP * 4);
      let moved = false;
      while (acc >= STEP) {
        acc -= STEP;
        moved = true;
        for (let q = 0; q < pushes; q++) {
          const x = pending[q * 3];
          const z = pending[q * 3 + 1];
          const s = pending[q * 3 + 2];
          const gi = Math.round(((x + 1) / 2) * (N - 1));
          const gj = Math.round(((z + 1) / 2) * (N - 1));
          for (let dj = -2; dj <= 2; dj++) {
            for (let di = -2; di <= 2; di++) {
              const i = gi + di;
              const j = gj + dj;
              if (i < 0 || j < 0 || i >= N || j >= N || !inside[j * N + i]) continue;
              h[j * N + i] -= s * Math.exp(-(di * di + dj * dj) / 2);
            }
          }
        }
        pushes = 0;
        if (tiltX || tiltZ) {
          for (let j = 0; j < N; j++) {
            for (let i = 0; i < N; i++) {
              if (inside[j * N + i]) h[j * N + i] += tiltX * cx(i) + tiltZ * cx(j);
            }
          }
          tiltX = tiltZ = 0;
        }
        // One step of the wave equation; the wall reflects (outside cells mirror the inside).
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const k = j * N + i;
            if (!inside[k]) {
              prev[k] = 0;
              continue;
            }
            const c = h[k];
            const l = i > 0 && inside[k - 1] ? h[k - 1] : c;
            const r = i < N - 1 && inside[k + 1] ? h[k + 1] : c;
            const u = j > 0 && inside[k - N] ? h[k - N] : c;
            const d = j < N - 1 && inside[k + N] ? h[k + N] : c;
            prev[k] = (2 * c - prev[k] + C * (l + r + u + d - 4 * c)) * DAMP;
          }
        }
        const t = h;
        h = prev;
        prev = t;
      }
      if (moved) update();
    },
    reset() {
      h.fill(0);
      prev.fill(0);
      pushes = 0;
      tiltX = tiltZ = 0;
      acc = 0;
      update();
    },
  };
}
