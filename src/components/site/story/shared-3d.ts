import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { decodeArt, keepArt, loadArt, takeArt } from "./art-cache";
import { createQuality, type Quality } from "./quality";

/** The visit has loaded: save its painted pictures for next time (see art-cache). */
export { finishArt } from "./art-cache";
import { createBagKit, type BagInfo, type BagKit } from "./bag";
import { paperNormalMap } from "./bean";
import { renderBeanPile } from "./bean-pile";
import { releaseRenderer } from "./webgl";

/*
 * The 3D for the whole visit, built once: one renderer (one WebGL context, its canvas moved
 * into whichever page is showing), the room's light, the photo of beans, and every coffee's
 * bag with its textures already on the GPU. The homepage story, /beans and each coffee's page
 * only place bags and draw; nothing is downloaded, painted or uploaded again as people move
 * between them.
 */

export interface Shared3D {
  renderer: THREE.WebGLRenderer;
  /** The room's reflections (shared by every scene). */
  env: THREE.Texture;
  /** A fine surface normal map (beans, clay). */
  surfaceNormal: THREE.Texture;
  anisotropy: number;
  kit: BagKit;
  phone: boolean;
  /** How much the device can take (see Quality). */
  quality: Quality;
  /**
   * Its WebGL context was lost at some point (even if the browser has given it back since:
   * what was on the GPU is gone, and the textures' canvases were freed after upload).
   */
  readonly lost: boolean;
  /** Free everything and give the context back. */
  dispose(): void;
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * A weak device (few cores or little memory, as many low-end Android phones): everything is
 * drawn lighter (no antialiasing, smaller textures, fewer pieces).
 */
export function isLowEnd(): boolean {
  if (typeof navigator === "undefined") return false;
  // iPhones and iPads report two cores whatever they have (against fingerprinting), and no
  // memory: there the frame-time check (Quality) alone decides.
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (apple) return false;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return cores <= 4 || memory <= 3;
}

let current: {
  phone: boolean;
  font: string;
  ready: Promise<Shared3D>;
  value: Shared3D | null;
  /** Coffees whose bags are painted and on the GPU. */
  prepared: Set<string>;
} | null = null;

type SharedOptions = {
  bags: BagInfo[];
  fontFamily: string;
  phone: boolean;
  onProgress?: (done: number) => void;
};

/**
 * The shared engine, with these coffees' bags ready. The first call builds it (reporting
 * progress 0…1); later calls return at once, preparing only coffees not seen yet. A lost
 * context, or a switch between phone and computer sizes, builds it again.
 *
 * Never returns an engine whose context was lost (say, the phone switched apps while it was
 * being built): that one is thrown away and built again, twice at most.
 */
export async function getShared3D(opts: SharedOptions): Promise<Shared3D> {
  for (let tries = 0; ; tries++) {
    try {
      const shared = await getSharedOnce(opts);
      if (!shared.lost) return shared;
      resetShared(shared);
    } catch (error) {
      // Thrown away while this call waited (another page heard of a loss), or the context was
      // lost mid-build: try again.
      if (!(error instanceof Error && RETRY.includes(error.message))) throw error;
    }
    if (tries >= 2) throw new Error("The 3D context keeps being lost");
  }
}

const REBUILT = "Shared 3D was rebuilt";
const PHOTO_LOST = "The 3D context was lost while the beans were photographed";
const RETRY = [REBUILT, PHOTO_LOST];

async function getSharedOnce(opts: {
  bags: BagInfo[];
  fontFamily: string;
  phone: boolean;
  onProgress?: (done: number) => void;
}): Promise<Shared3D> {
  const { bags, fontFamily, phone, onProgress } = opts;
  const lost = current?.value?.lost;
  if (current && (current.phone !== phone || current.font !== fontFamily || lost)) {
    resetShared();
  }
  if (!current) {
    const entry = {
      phone,
      font: fontFamily,
      value: null as Shared3D | null,
      prepared: new Set<string>(),
      ready: null as unknown as Promise<Shared3D>,
    };
    entry.ready = build(fontFamily, phone, isLowEnd(), (p) => onProgress?.(p * 0.25)).then((v) => {
      // Reset while it was being built: this one is not wanted.
      if (current !== entry) {
        v.dispose();
        throw new Error(REBUILT);
      }
      entry.value = v;
      return v;
    });
    current = entry;
    // A failed build is forgotten, so the next caller tries again.
    entry.ready.catch(() => {
      if (current === entry) current = null;
    });
  }
  const entry = current;
  const shared = await entry.ready;
  // The coffees' bags: most of the work, one at a time so the page stays responsive.
  const todo = bags.filter((b) => !entry.prepared.has(key(b)));
  let done = 0;
  for (const info of todo) {
    await pause();
    // This coffee's pictures from an earlier visit, decoded just now (see art-cache).
    const own = JSON.stringify(info);
    await decodeArt((k) => k.includes(own));
    if (current !== entry) throw new Error(REBUILT);
    shared.kit.prepare(info);
    entry.prepared.add(key(info));
    onProgress?.(0.25 + (0.6 * ++done) / todo.length);
  }
  if (todo.length > 0) {
    await pause();
    shared.kit.warm(shared.renderer);
  }
  onProgress?.(1);
  return shared;
}

const key = (b: BagInfo) => JSON.stringify(b);

/** Free a bag no longer wanted (the admin's preview: its words changed). */
export function forgetBag(shared: Shared3D, info: BagInfo) {
  if (current?.value !== shared) return;
  shared.kit.forget(info);
  current.prepared.delete(key(info));
}

/** A real photo: every pixel solid (an empty read-back from a lost context is all clear). */
function photoLooksRight(photo: HTMLCanvasElement | null) {
  if (!photo) return true; // (No 2D canvas: the window is simply empty, as before.)
  const ctx = photo.getContext("2d");
  if (!ctx) return true;
  // One row across the middle (one read-back).
  const row = ctx.getImageData(0, photo.height >> 1, photo.width, 1).data;
  for (let i = 3; i < row.length; i += 4) if (row[i] !== 255) return false;
  return true;
}

async function build(
  fontFamily: string,
  phone: boolean,
  lite: boolean,
  report: (done: number) => void,
): Promise<Shared3D> {
  // Start reading kept pictures now, alongside making the renderer and the light.
  const art = loadArt();
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "absolute inset-0 block h-full w-full";
  // Lost even once (a phone backgrounding the tab, a GPU reset), the engine is not used again,
  // whether or not a page with 3D was showing at the time.
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => {
    lost = true;
  });
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // Edges are softened only where the device can afford it.
    antialias: !lite,
    powerPreference: "high-performance",
    alpha: true,
    premultipliedAlpha: true,
  });
  try {
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    report(0.3);
    await pause();
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    // Pictures painted on an earlier visit (read while the light was being made); the ones
    // every bag shares are decoded now, each coffee's own as it is prepared.
    await art;
    await decodeArt((k) => !k.startsWith('["bag"'));
    const surfaceNormal = paperNormalMap();
    const photoW = lite ? 400 : phone ? 540 : 900;
    const photoH = lite ? 270 : phone ? 360 : 600;
    const photoKey = JSON.stringify(["beans", photoW, photoH]);
    let beanPhoto = takeArt(photoKey, photoW, photoH);
    if (!beanPhoto) {
      beanPhoto = renderBeanPile(renderer, envTarget.texture, surfaceNormal, photoW, photoH);
      // Read back from a context lost meanwhile, the photo is empty: it must never be printed
      // on a bag or kept (it would show on every later visit). Lost and already given back
      // (`lost`), the light it was lit by may be missing and the photo too dark, so the same.
      // The build stops; getShared3D builds again.
      if (lost || renderer.getContext().isContextLost() || !photoLooksRight(beanPhoto)) {
        throw new Error(PHOTO_LOST);
      }
      if (beanPhoto) keepArt(photoKey, beanPhoto);
    }
    report(0.7);
    await pause();
    // Texture size: full on computers, less on phones, least on weak devices.
    const scale = lite ? 0.45 : phone ? 0.6 : 1;
    const kit = createBagKit(fontFamily, anisotropy, envTarget.texture, scale, beanPhoto);
    report(1);
    return {
      renderer,
      env: envTarget.texture,
      surfaceNormal,
      anisotropy,
      kit,
      phone,
      quality: createQuality(lite, phone, window.devicePixelRatio || 1),
      get lost() {
        return lost;
      },
      dispose() {
        kit.dispose();
        surfaceNormal.dispose();
        envTarget.dispose();
        releaseRenderer(renderer);
      },
    };
  } catch (error) {
    releaseRenderer(renderer);
    throw error;
  }
}

/*
 * Pages' built scenes, kept while their page is hidden (Next keeps visited pages alive), so
 * going back to one shows it at once: nothing is built, and no shader compiled, again.
 */
/** How many of each kind are kept: the homepage story, the /beans lineup, coffees' pages. */
const PARK_MAX = { story: 1, lineup: 1, coffee: 2 };
export type ParkKind = keyof typeof PARK_MAX;
let parked: { owner: Shared3D; kind: ParkKind; key: string; scene: { dispose(): void } }[] = [];

/**
 * Keep a page's scene, built for `key` (everything it was built from), for when that page shows
 * again. The oldest of its kind beyond the limit are freed.
 */
export function parkScene(
  shared: Shared3D,
  kind: ParkKind,
  key: string,
  scene: { dispose(): void },
) {
  if (shared.lost) {
    scene.dispose();
    return;
  }
  const same = (p: (typeof parked)[number]) => p.kind === kind && p.key === key;
  for (const p of parked) if (same(p)) p.scene.dispose();
  parked = parked.filter((p) => !same(p));
  parked.push({ owner: shared, kind, key, scene });
  const ofKind = parked.filter((p) => p.kind === kind);
  for (const old of ofKind.slice(0, Math.max(0, ofKind.length - PARK_MAX[kind]))) {
    old.scene.dispose();
    parked = parked.filter((p) => p !== old);
  }
}

/** The scene parked for exactly this kind and `key` on this engine, taken back (null if none). */
export function takeScene<T extends { dispose(): void }>(
  shared: Shared3D,
  kind: ParkKind,
  key: string,
): T | null {
  if (shared.lost) return null;
  const i = parked.findIndex((p) => p.owner === shared && p.kind === kind && p.key === key);
  if (i < 0) return null;
  const [p] = parked.splice(i, 1);
  return p.scene as T;
}

/**
 * Throw the engine away (its context was lost, or the screen changed between phone and
 * computer). With `lostEngine`: only if that is still the current engine (a page hearing of an
 * old engine's loss must not throw away a newer one, still being built).
 */
export function resetShared(lostEngine?: Shared3D) {
  if (lostEngine && current?.value !== lostEngine) return;
  for (const p of parked) p.scene.dispose();
  parked = [];
  // (One still being built disposes itself when it finishes; see getShared3D.)
  current?.value?.dispose();
  current = null;
}

/** Put the shared canvas into a page's 3D area (it leaves the previous one). */
export function attachCanvas(shared: Shared3D, host: HTMLElement) {
  const canvas = shared.renderer.domElement;
  if (canvas.parentElement !== host) host.appendChild(canvas);
  return canvas;
}

/** Take the shared canvas out of a page's 3D area, if it is still there. */
export function detachCanvas(shared: Shared3D, host: HTMLElement) {
  const canvas = shared.renderer.domElement;
  if (canvas.parentElement === host) canvas.remove();
}
