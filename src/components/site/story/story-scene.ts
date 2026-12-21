import * as THREE from "three";
import type { TypedBagWords } from "./bag-words";
import {
  beanGeometry,
  clamp01,
  hash,
  lerp,
  ROAST_STAGES,
  smooth,
  STAGE_OF,
  stageBeanMaterial,
  type RoastLevel,
} from "./bean";
import {
  CINI_EMPTY_Y,
  CINI_FULL_Y,
  CINI_RIM_Y,
  JEBENA_HEIGHT,
  ciniGeometry,
  ciniInnerRadius,
  ciniMaterial,
  ciniRimGeometry,
  coffeeMaterial,
  coffeeSurface,
  goldMaterial,
  groundGeometry,
  groundMaterial,
  jebenaMaterial,
  JEBENA_BAND,
  jebenaModel,
} from "./brew";
import { BAG_HEIGHT, BAG_WIDTH, markGeometry, type BagFact } from "./bag";
import type { Shared3D } from "./shared-3d";
import { lineupLayout, type LineupLayout } from "./layout";
import { clayPotMaps } from "./surface";
import { createTypeRing, ribbonGeometry } from "./type-ring";
import { chapterAt, progress, timeline, type ChapterName, type Timeline } from "./timeline";

/**
 * The homepage story in plain three.js (no React). Loaded only in the browser.
 *
 * The canvas is transparent and fixed over the story's pinned screen: the page's colour wash is
 * drawn by the page behind it. Units: the plane z = 0 maps 1:1 to CSS pixels (camera at
 * dist = h / 2 / tan(15°)), x right and y up from the middle of the screen, so sizes and places
 * are written in pixels and line up with the page's text.
 */

export interface StoryCoffee {
  name: string;
  roast: RoastLevel;
  roastLabel: string;
  bagColor: string;
  notes: string[];
  facts: BagFact[];
  /** Printed on the bag: see BagInfo. */
  process: string;
  highland: boolean;
  brewMethods: string[];
  netWeight: string | null;
  words?: TypedBagWords;
}

export interface StoryFrame {
  /** Scroll through the story, in screen heights (the scene eases towards it). */
  s: number;
  /** The ring's position in bag steps (whole = a bag at the front); includes any drag. */
  ring: number;
  /** The coffee in focus (0-based). */
  selected: number;
  /**
   * Lineup: the coffee pointed at or chosen (-1 none), which coffees match the filter, and how
   * far the chosen bag has gone on opening its way into its page (0 none … 1 done).
   */
  picked: number;
  shown: boolean[];
  opening: number;
  /** Pointer over the page, -1…1 each way (0 = middle). */
  pointer: { x: number; y: number };
  /** Whether a mouse is over the page (never true for touch). */
  pointerIn: boolean;
  /** Whether the page colour behind is light (steam and ring text go dark). */
  lightPage: boolean;
}

export interface StoryScene {
  /** Draws a frame; returns the eased scroll position it drew (for the page's text). */
  render(frame: StoryFrame): number;
  /**
   * Where the eye should be after the last frame, as fractions of the screen (0,0 top left):
   * the page puts its pool of light there.
   */
  focus: { x: number; y: number };
  resize(): void;
  /** Coming back after being parked (see parkScene): the next frame starts where the page is. */
  resume(): void;
  dispose(): void;
}

export interface StorySceneOptions {
  /** The visit's shared 3D (renderer, light, every coffee's bags; see shared-3d.ts). */
  shared: Shared3D;
  coffees: StoryCoffee[];
  fontFamily: string;
  phone: boolean;
  /** True once this build is no longer wanted (closed, or the context was lost): it stops. */
  isStale?: () => boolean;
  /** How far the build has got, 0…1 (for the loading screen). */
  onProgress?: (done: number) => void;
  /** Chapters staff switched off in the admin (skipped: no scrolling, nothing drawn). */
  hidden?: readonly ChapterName[];
}

/** How many bags turn on the ring: at least 6 (3 on phones), whole rounds of the coffees. */
export function ringSize(coffees: number, phone: boolean) {
  const min = phone ? 4 : 8;
  if (coffees <= 0) return 0;
  return coffees * Math.max(1, Math.ceil(min / coffees));
}

interface Pose {
  x: number;
  y: number;
  z: number;
  /** Bag height on screen (px at z = 0). */
  size: number;
  rx: number;
  ry: number;
  rz: number;
}
const pose = (): Pose => ({ x: 0, y: 0, z: 0, size: 0, rx: 0, ry: 0, rz: 0 });
function mix(a: Pose, b: Pose, t: number, out: Pose) {
  out.x = lerp(a.x, b.x, t);
  out.y = lerp(a.y, b.y, t);
  out.z = lerp(a.z, b.z, t);
  out.size = lerp(a.size, b.size, t);
  out.rx = lerp(a.rx, b.rx, t);
  out.ry = lerp(a.ry, b.ry, t);
  out.rz = lerp(a.rz, b.rz, t);
  return out;
}
function copyPose(a: Pose, out: Pose) {
  return mix(a, a, 0, out);
}

const DROP_GRAVITY = 3.2;

/** Hand the main thread back to the browser for a moment (between the slow parts of the build). */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Builds the scene in steps, letting the page breathe between them (painting every bag's
 * textures in one go would freeze the page for most of a second, more on a phone).
 */
export async function createStoryScene(options: StorySceneOptions): Promise<StoryScene> {
  return build(options);
}

async function build({
  shared,
  coffees,
  fontFamily,
  phone,
  isStale,
  hidden = [],
  onProgress,
}: StorySceneOptions): Promise<StoryScene> {
  // Borrowed for the visit: the story never disposes these (see shared-3d.ts).
  const { renderer, env, surfaceNormal, anisotropy, kit } = shared;
  const canvas = renderer.domElement;

  const n = coffees.length;
  const facts = Math.max(0, ...coffees.map((c) => c.facts.length));
  const tl: Timeline = timeline(facts, hidden);
  const shows = (name: ChapterName) => !hidden.includes(name);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 10000);
  let width = 1;
  let height = 1;
  let dist = 1;
  // Set by resize(): bag sizes per chapter, and the lineup's places.
  let sz!: ReturnType<typeof sizesFor>;
  let line: LineupLayout | null = null;

  scene.environment = env;
  scene.environmentIntensity = 0.45;

  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a2a20, 0.55));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
  key.position.set(-0.6, 0.8, 1);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe0c0, 1.6);
  rim.position.set(0.9, 0.4, -0.8);
  scene.add(rim);

  const disposables: { dispose(): void }[] = [];
  /** Bags made for this story (freed with it; their materials belong to the shared kit). */
  const madeBags: THREE.Group[] = [];
  /** Pause between steps; stop (freeing what was made so far) if the build is no longer wanted. */
  const step = async () => {
    await pause();
    if (isStale?.()) {
      for (const g of madeBags) kit.unmake(g);
      for (const d of disposables) d.dispose();
      throw new Error("Story build no longer wanted");
    }
  };

  /* ── Bags ── */
  const report = (done: number) => onProgress?.(Math.min(1, Math.max(0, done)));
  report(0.05);
  const bagInfo = coffees.map((c) => ({
    name: c.name,
    roastLabel: c.roastLabel,
    bagColor: c.bagColor,
    facts: c.facts,
    process: c.process,
    highland: c.highland,
    brewMethods: c.brewMethods,
    netWeight: c.netWeight,
    ...(c.words && { words: c.words }),
  }));
  // The bags are already painted (by the shared kit); prepare is instant for those.
  let prepared = 0;
  for (const info of bagInfo) {
    kit.prepare(info);
    report(0.05 + (0.15 * ++prepared) / Math.max(1, bagInfo.length));
  }
  await step();
  const M = ringSize(n, phone);
  const ringBags = Array.from({ length: M }, (_, j) => {
    const g = kit.make(bagInfo[j % n]);
    madeBags.push(g);
    scene.add(g);
    return g;
  });
  const lineBags = bagInfo.map((info) => {
    const g = kit.make(info);
    madeBags.push(g);
    g.visible = false;
    scene.add(g);
    return g;
  });

  // The gold LENS bean the ring turns around.
  // The LENS bean mark, cast in brushed gold, turning slowly in the middle of the ring.
  const goldBeanGeo = markGeometry();
  const goldBeanMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#b8924f"),
    metalness: 1,
    roughness: 0.5,
    clearcoat: 0.2,
    clearcoatRoughness: 0.5,
    normalMap: surfaceNormal,
    normalScale: new THREE.Vector2(0.25, 0.25),
    envMap: env,
    envMapIntensity: 0.45,
  });
  const goldBean = new THREE.Mesh(goldBeanGeo, goldBeanMat);
  scene.add(goldBean);
  disposables.push(goldBeanGeo, goldBeanMat);

  /* ── Floating beans: every roast, from raw green to oily black, one mesh per roast ── */
  const lite = shared.quality.lite;
  // Pieces in flight: fewer on phones, fewer still on weak devices.
  const PER_KIND = lite ? 12 : phone ? 22 : 44;
  const floatBean = beanGeometry(phone ? 20 : 28, phone ? 14 : 20);
  disposables.push(floatBean);
  const kinds = new Map<
    string,
    { material: THREE.Material; mesh: THREE.InstancedMesh; used: number }
  >();
  const stageKinds = ROAST_STAGES.map((_, i) => {
    const material = stageBeanMaterial(i, surfaceNormal);
    material.envMap = env;
    // Soft reflections: an oily bean should glint, not look like polished metal.
    material.envMapIntensity = 0.55;
    const mesh = new THREE.InstancedMesh(floatBean, material, PER_KIND);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    disposables.push(material, mesh);
    const kind = { material, mesh, used: 0 };
    kinds.set(`stage:${i}`, kind);
    return kind;
  });
  /** For each coffee: its own roast first (it leads, and becomes the grounds), then every roast. */
  const coffeeKinds = coffees.map((c) => [stageKinds[STAGE_OF[c.roast]], ...stageKinds]);

  /* ── Grounds, jebena, cini, stream, drops, steam (the brew) ── */
  const GROUND_POOL = lite ? 90 : phone ? 160 : 380;
  const grounds = new THREE.InstancedMesh(groundGeometry(), groundMaterial(), GROUND_POOL);
  grounds.frustumCulled = false;
  grounds.count = 0;
  const tint = new THREE.Color();
  for (let i = 0; i < GROUND_POOL; i++) {
    grounds.setColorAt(i, tint.setScalar(0.75 + hash(i * 5.3 + 1.1) * 0.5));
  }
  scene.add(grounds);

  const jebenaShape = jebenaModel(phone ? 48 : 72);
  await step();
  report(0.66);
  // Burnished black clay with its incised band (see clayPotMaps).
  const clayScale = lite ? 0.5 : phone ? 0.6 : 1;
  const clay = clayPotMaps(
    7,
    Math.round(clayScale * 1024),
    Math.round(clayScale * 512),
    JEBENA_BAND,
  );
  const clayColor = new THREE.CanvasTexture(clay.color);
  clayColor.colorSpace = THREE.SRGBColorSpace;
  const clayNormal = new THREE.CanvasTexture(clay.normal);
  const clayRough = new THREE.CanvasTexture(clay.rough);
  for (const t of [clayColor, clayNormal, clayRough]) {
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
  }
  disposables.push(clayColor, clayNormal, clayRough);
  const jebenaMat = jebenaMaterial({ color: clayColor, normal: clayNormal, rough: clayRough });
  jebenaMat.envMap = env;
  const jebenaMesh = new THREE.Mesh(jebenaShape.geometry, jebenaMat);
  const jebena = new THREE.Group();
  jebena.add(jebenaMesh);
  jebena.visible = false;
  scene.add(jebena);

  const ciniGeo = ciniGeometry(phone ? 48 : 64);
  const rimGeo = ciniRimGeometry();
  const ciniMat = ciniMaterial();
  const ciniGold = goldMaterial();
  const coffeeMat = coffeeMaterial();
  coffeeMat.envMap = env;
  const sim = phone ? coffeeSurface(28, 10, 36) : coffeeSurface(36, 14, 48);
  const cini = new THREE.Group();
  const coffeeTop = new THREE.Mesh(sim.geometry, coffeeMat);
  cini.add(new THREE.Mesh(ciniGeo, ciniMat), new THREE.Mesh(rimGeo, ciniGold), coffeeTop);
  cini.visible = false;
  scene.add(cini);

  // The cup sits on a round wooden tray (a rekebot), two more cups waiting behind it for the
  // next rounds, as at a coffee ceremony. All in the cup's own units (it is 0.415 tall).
  const shadowTex = softShadow();
  const trayTex = turnedWood();
  const trayGeo = new THREE.CylinderGeometry(0.82, 0.8, 0.07, phone ? 48 : 72);
  const trayRimGeo = new THREE.TorusGeometry(0.81, 0.022, 10, phone ? 48 : 72);
  const trayMat = new THREE.MeshPhysicalMaterial({
    map: trayTex,
    roughness: 0.5,
    clearcoat: 0.35,
    clearcoatRoughness: 0.35,
    envMap: env,
    envMapIntensity: 0.5,
  });
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const trayShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
    color: 0x000000,
  });
  const tray = new THREE.Group();
  const trayTop = new THREE.Mesh(trayGeo, trayMat);
  trayTop.position.y = -0.035;
  const trayRim = new THREE.Mesh(trayRimGeo, trayMat);
  trayRim.rotation.x = Math.PI / 2;
  const trayShadow = new THREE.Mesh(shadowGeo, trayShadowMat);
  trayShadow.rotation.x = -Math.PI / 2;
  trayShadow.position.y = -0.075;
  trayShadow.scale.setScalar(2.3);
  tray.add(trayShadow, trayTop, trayRim);
  for (const [x, z] of [
    [-0.4, -0.46],
    [0.42, -0.5],
  ]) {
    const waiting = new THREE.Group();
    waiting.add(new THREE.Mesh(ciniGeo, ciniMat), new THREE.Mesh(rimGeo, ciniGold));
    waiting.position.set(x, 0, z);
    waiting.scale.setScalar(0.84);
    tray.add(waiting);
  }
  // The tray is centred a little behind the cup, so the cup sits at its front.
  tray.position.z = -0.2;
  cini.add(tray);

  // The jebena's shadow on the same floor (it fades as the jebena is lifted to pour).
  const jebenaShadowMat = trayShadowMat.clone();
  const jebenaShadow = new THREE.Mesh(shadowGeo, jebenaShadowMat);
  jebenaShadow.rotation.x = -Math.PI / 2 + 0.4;
  jebenaShadow.visible = false;
  scene.add(jebenaShadow);
  disposables.push(shadowTex, trayTex, trayGeo, trayRimGeo, trayMat, shadowGeo, trayShadowMat);
  disposables.push(jebenaShadowMat);
  disposables.push(jebenaShape.geometry, jebenaMat, ciniGeo, rimGeo, ciniMat, ciniGold, coffeeMat);
  disposables.push(sim.geometry, grounds.geometry, grounds.material as THREE.Material);

  const STREAM_RINGS = 28;
  const STREAM_SIDES = 10;
  const streamGeo = new THREE.BufferGeometry();
  const streamPos = new Float32Array(STREAM_RINGS * (STREAM_SIDES + 1) * 3);
  const streamNrm = new Float32Array(streamPos.length);
  streamGeo.setAttribute("position", new THREE.BufferAttribute(streamPos, 3));
  streamGeo.setAttribute("normal", new THREE.BufferAttribute(streamNrm, 3));
  const streamIdx: number[] = [];
  for (let i = 0; i < STREAM_RINGS - 1; i++) {
    for (let j = 0; j < STREAM_SIDES; j++) {
      const a = i * (STREAM_SIDES + 1) + j;
      const b = a + STREAM_SIDES + 1;
      streamIdx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  streamGeo.setIndex(streamIdx);
  const stream = new THREE.Mesh(streamGeo, coffeeMat);
  stream.frustumCulled = false;
  stream.visible = false;
  scene.add(stream);
  disposables.push(streamGeo);

  const DROPS = phone ? 16 : 40;
  const dropGeo = new THREE.SphereGeometry(1, 10, 8);
  const drops = new THREE.InstancedMesh(dropGeo, coffeeMat, DROPS);
  drops.frustumCulled = false;
  drops.count = 0;
  scene.add(drops);
  disposables.push(dropGeo);
  const drop = Array.from({ length: DROPS }, () => ({
    alive: false,
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    size: 0,
  }));

  const steamTex = steamTexture();
  const spriteGeo = new THREE.PlaneGeometry(1, 1);
  const STEAM_POOL = 9;
  const steam = Array.from({ length: STEAM_POOL }, () => {
    const mat = new THREE.MeshBasicMaterial({
      map: steamTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(spriteGeo, mat);
    mesh.renderOrder = 4;
    mesh.visible = false;
    scene.add(mesh);
    disposables.push(mat);
    return mesh;
  });
  disposables.push(steamTex, spriteGeo);

  /* ── Rings of type round the bag (storm) ── */
  await step();
  report(0.72);
  const ring3d = createTypeRing({ text: "Coffee Arabica", font: fontFamily, envMap: env, phone });
  const ribbonTex = typeTexture(
    (coffees[0]?.facts.map((f) => f.value).join("  ·  ") || "LENS").toUpperCase(),
    fontFamily,
    600,
    phone,
  );
  const ribbonTexs = coffees.map((c, i) =>
    i === 0
      ? ribbonTex
      : typeTexture(
          (c.facts.map((f) => f.value).join("  ·  ") || "LENS").toUpperCase(),
          fontFamily,
          600,
          phone,
        ),
  );
  // Colours used every frame, parsed once.
  const INK_BROWN = new THREE.Color("#24160e");
  const INK_GOLD = new THREE.Color("#c8a96a");
  const BAND_FALLBACK = new THREE.Color("#3b2418");
  const bandColors = coffees.map((c) => new THREE.Color(c.bagColor));
  const ribbonMat = typeMaterial(ribbonTex, true);
  const typeRing = ring3d.group;
  const ribbon = new THREE.Mesh(ribbonGeometry(phone ? 200 : 360), ribbonMat);
  ribbon.renderOrder = 5;
  typeRing.visible = false;
  ribbon.visible = false;
  scene.add(typeRing, ribbon);
  disposables.push(ring3d, ribbon.geometry, ribbonMat, ...ribbonTexs);

  /** Where the page's pool of light goes (see StoryScene.focus). */
  const focus = { x: 0.5, y: 0.5 };

  /* ── Scratch ── */
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scl = new THREE.Vector3();
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const mouth = new THREE.Vector3();
  const pool = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const hero = pose();
  const pa = pose();
  const pb = pose();
  const frontKeep = pose();
  const hx = pose();
  const hy = pose();
  /** The selected coffee's own number of facts (they share the facts chapter evenly). */
  let nf = 0;

  let time = 0;
  let last = performance.now();
  let sE = 0;
  let ringE = 0;
  /** The pointer, smoothed; `on` fades in while it is over the page (never on touch). */
  const ptr = { x: 0, y: 0, on: 0 };
  let lastHero: THREE.Group | null = null;
  let started = false;
  let lastSelected = -1;
  let burstAt = -10;
  const lineState = coffees.map(() => ({ lift: 0, dim: 0 }));
  let lightPage = false;
  let pourOn = 0;
  let level = CINI_EMPTY_Y;
  let liquidSeen = 0;

  /** World size of something px big on screen, at depth z. */
  const worldSize = (px: number, z: number) => (px * (dist - z)) / dist;

  function place(g: THREE.Object3D, p: Pose) {
    const f = (dist - p.z) / dist;
    g.position.set(p.x * f, p.y * f, p.z);
    g.rotation.set(p.rx, p.ry, p.rz);
    g.scale.setScalar(worldSize(p.size, p.z) / BAG_HEIGHT);
  }

  /** Emit one piece of a kind at world position p, px big, turned by (a, b, c). */
  function piece(
    kind: { mesh: THREE.InstancedMesh; used: number },
    p: THREE.Vector3,
    px: number,
    a: number,
    b: number,
    c: number,
  ) {
    if (kind.used >= PER_KIND || px < 0.5) return;
    // Beans part around the pointer: pushed out from it on the screen, nearer ones further.
    if (ptr.on > 0.01) {
      const f = (dist - p.z) / dist;
      const sx = p.x / f;
      const sy = p.y / f;
      const dx = sx - ptr.x * width * 0.5;
      const dy = sy + ptr.y * height * 0.5;
      const d = Math.hypot(dx, dy);
      const reach = Math.min(width, height) * 0.22;
      if (d < reach && d > 0.001) {
        const push = (1 - d / reach) ** 2 * reach * 0.5 * ptr.on;
        p.x = (sx + (dx / d) * push) * f;
        p.y = (sy + (dy / d) * push) * f;
      }
    }
    euler.set(a, b, c);
    quat.setFromEuler(euler);
    scl.setScalar(worldSize(px, p.z));
    m4.compose(p, quat, scl);
    kind.mesh.setMatrixAt(kind.used++, m4);
  }

  let groundUsed = 0;
  function groundAt(p: THREE.Vector3, px: number, k: number) {
    if (px <= 0.3 || groundUsed >= GROUND_POOL) return;
    euler.set(hash(k * 1.3) * 6.28 + time * 0.7, hash(k * 2.9) * 6.28, hash(k * 4.1) * 6.28);
    quat.setFromEuler(euler);
    scl.setScalar(worldSize(px, p.z));
    m4.compose(p, quat, scl);
    grounds.setMatrixAt(groundUsed++, m4);
  }

  let steamUsed = 0;
  function wisp(p: THREE.Vector3, px: number, phase: number, k: number, strength: number) {
    if (steamUsed >= STEAM_POOL || strength <= 0.01) return;
    const s = steam[steamUsed++];
    s.position.set(
      p.x + Math.sin(phase * 5 + k * 2.1) * px * 0.18,
      p.y + px * phase * 1.6,
      p.z + 2,
    );
    s.scale.set(px * (0.5 + phase * 0.7), px * (0.9 + phase * 0.9), 1);
    s.rotation.z = Math.sin(phase * 3 + k) * 0.35;
    s.material.color.set(lightPage ? 0x8a7666 : 0xffffff);
    s.material.opacity = Math.sin(phase * Math.PI) * (lightPage ? 0.3 : 0.42) * strength;
    s.visible = true;
  }

  /* ── Layout: where things are, per chapter ── */

  /** Bag height on screen for each chapter (worked out again on resize, not every frame). */
  const sizes = () => sz;
  const sizesFor = () => ({
    ring: phone ? Math.min(height * 0.22, width * 0.4) : Math.min(height * 0.36, width * 0.19),
    step: phone ? Math.min(height * 0.34, width * 0.62) : Math.min(height * 0.62, width * 0.36),
    // Phones: the whole width of the back fits the screen.
    // The facts' views scale from this (0.95–1.3 of it).
    facts: phone
      ? Math.min(height * 0.48, (width * 0.78 * BAG_HEIGHT) / BAG_WIDTH)
      : Math.min(height * 0.82, (width * 0.36 * BAG_HEIGHT) / BAG_WIDTH),
    storm: phone ? Math.min(height * 0.34, width * 0.62) : Math.min(height * 0.52, width * 0.3),
  });

  function stepPose(out: Pose) {
    const S = sizes().step;
    out.x = phone ? 0 : width * 0.17;
    out.y = phone ? -height * 0.2 : -height * 0.02;
    out.z = 0;
    out.size = S;
    out.rx = 0.05;
    out.ry = -0.42 + Math.sin(time * 0.5) * 0.05;
    out.rz = 0.04;
    out.y += Math.sin(time * 0.9) * S * 0.012;
    return out;
  }

  /**
   * Where the bag rests for each fact: a different side each time, at a three-quarter angle,
   * some close and some further back. ry only ever grows, so it always turns on the same way
   * (the short way) to the next view. Sizes are in units of sizes().facts; x and y in screen
   * fractions.
   *
   *   back     close, the facts printed on it
   *   side     the coffee branch, turned towards us
   *   front    the logo and the window of beans
   *   side     the other branch
   */
  const FACT_VIEWS = [
    { ry: Math.PI - 0.5, rx: 0.07, rz: 0.04, size: 1.2, x: 0.22, y: -0.13 },
    { ry: Math.PI * 1.5 - 0.42, rx: 0.12, rz: -0.07, size: 0.95, x: 0.2, y: 0.0 },
    { ry: Math.PI * 2 + 0.42, rx: 0.05, rz: 0.06, size: 1.1, x: 0.22, y: -0.1 },
    { ry: Math.PI * 2.5 + 0.38, rx: -0.05, rz: -0.05, size: 0.98, x: 0.2, y: 0.02 },
  ];

  /** At fact view g (fractional while it turns on to the next). */
  function factPose(g: number, out: Pose) {
    const S = sizes().facts;
    const count = Math.max(1, Math.min(nf, FACT_VIEWS.length));
    const k = Math.min(count - 1, Math.max(0, g));
    const k0 = Math.floor(k);
    const t = k - k0;
    const a = FACT_VIEWS[k0];
    const b = FACT_VIEWS[Math.min(count - 1, k0 + 1)];
    // A little lift as it turns between views, so the move reads as a swing, not a slide.
    const swing = Math.sin(Math.PI * t);
    const size = lerp(a.size, b.size, t) * S * (1 - swing * 0.08);
    out.x = phone ? 0 : width * lerp(a.x, b.x, t);
    out.y = (phone ? -height * 0.12 : 0) + lerp(a.y, b.y, t) * size + swing * height * 0.03;
    out.z = 0;
    out.size = size;
    // While it rests: a slow sway, so it never sits dead still.
    const sway = Math.sin(time * 0.4) * 0.05 * (1 - swing);
    out.rx = lerp(a.rx, b.rx, t);
    out.ry = lerp(a.ry, b.ry, t) + sway;
    out.rz = lerp(a.rz, b.rz, t);
    return out;
  }

  function stormPose(t: number, out: Pose) {
    const S = sizes().storm;
    out.x = 0;
    out.y = phone ? -height * 0.04 : -height * 0.01;
    out.z = 0;
    out.size = S;
    out.rx = 0.08;
    out.ry = -0.4 + t * 2.2 + Math.sin(time * 0.4) * 0.08;
    out.rz = Math.sin(time * 0.7) * 0.04;
    out.y += Math.sin(time * 1.1) * S * 0.015;
    return out;
  }

  /** The bag that carries the story: where it is at scroll position s. */
  /** The chapters that play, in order (the ring always does). */
  const playing = (["ring", "step", "facts", "storm", "brew", "lineup"] as ChapterName[]).filter(
    (c) => c === "ring" || shows(c),
  );

  /** The hero bag's pose while in chapter c at s, on its own (no blending to the next). */
  function chapterPose(c: ChapterName, s: number, frontRing: Pose, o: Pose) {
    switch (c) {
      case "ring":
        return copyPose(frontRing, o);
      case "step":
        return stepPose(o);
      case "facts": {
        const f = progress(tl.at("facts"), s) * Math.max(1, nf);
        const k = Math.floor(f);
        const g = k + (k < nf - 1 ? smooth(0.72, 1, f - k) : 0);
        return factPose(nf > 0 ? Math.min(g, nf - 1, FACT_VIEWS.length - 1) : 0, o);
      }
      case "storm":
        return stormPose(progress(tl.at("storm"), s), o);
      case "brew":
      case "lineup": {
        // It rises up and away (gone by the lineup).
        stormPose(1, o);
        const B = tl.at(c);
        const away = c === "lineup" ? 1 : smooth(B.start, B.start + 0.45, s);
        o.y = lerp(o.y, height * 0.62, away);
        o.size = lerp(o.size, 0, away);
        o.ry += 2 * away;
        return o;
      }
    }
  }

  /**
   * With chapters switched off: the bag goes from each playing chapter straight on to the next
   * one that plays, gliding into it over the end of the one it leaves (never a jump).
   */
  function heroPoseSkipping(s: number, frontRing: Pose, out: Pose) {
    const current = chapterAt(tl, s).chapter.name;
    const i = Math.max(0, playing.indexOf(current));
    chapterPose(playing[i], s, frontRing, hx);
    const next = playing[i + 1];
    if (next) {
      const C = tl.at(playing[i]);
      const t = smooth(C.end - (playing[i] === "ring" ? 0.7 : 0.45), C.end, s);
      if (t > 0) {
        chapterPose(next, tl.at(next).start, frontRing, hy);
        // Turn the short way (angles wrap).
        hy.ry -= Math.PI * 2 * Math.round((hy.ry - hx.ry) / (Math.PI * 2));
        return mix(hx, hy, t, out);
      }
    }
    return copyPose(hx, out);
  }

  function heroPose(s: number, frontRing: Pose, out: Pose) {
    if (hidden.length > 0) return heroPoseSkipping(s, frontRing, out);
    const R = tl.at("ring");
    const F = tl.at("facts");
    const T = tl.at("storm");
    const B = tl.at("brew");
    if (s < R.end) {
      return mix(frontRing, stepPose(pa), smooth(R.end - 0.7, R.end, s), out);
    }
    if (s < F.start + 0.2) {
      return mix(stepPose(pa), factPose(0, pb), smooth(F.start - 0.4, F.start + 0.2, s), out);
    }
    if (s < F.end - 0.1) {
      // Views: rest, then turn on to the next one.
      const f = progress(F, s) * Math.max(1, nf);
      const k = Math.floor(f);
      // No turn after the last view: the bag goes straight on to the storm.
      const g = k + (k < nf - 1 ? smooth(0.72, 1, f - k) : 0);
      return factPose(nf > 0 ? Math.min(g, nf - 1, FACT_VIEWS.length - 1) : 0, out);
    }
    if (s < B.start) {
      const into = smooth(F.end - 0.05, T.start + 0.3, s);
      factPose(Math.max(0, Math.min(nf, FACT_VIEWS.length) - 1), pa);
      stormPose(progress(T, s), pb);
      // On to the storm the short way: no spinning back through every turn (angles wrap).
      pa.ry -= Math.PI * 2 * Math.round((pa.ry - pb.ry) / (Math.PI * 2));
      return mix(pa, pb, into, out);
    }
    // Brew: it rises up and away while its beans become the coffee.
    stormPose(1, pa);
    copyPose(pa, pb);
    pb.y = height * 0.62;
    pb.size = 0;
    pb.ry += 2;
    return mix(pa, pb, smooth(B.start, B.start + 0.45, s), out);
  }

  /* ── Pieces by chapter ── */

  function ringPieces(s: number, front: Pose, selected: number) {
    const R = tl.at("ring");
    const fade = 1 - smooth(R.end - 0.7, R.end - 0.2, s);
    if (fade <= 0.01) return;
    const list = coffeeKinds[selected];
    const age = time - burstAt;
    // The burst when a coffee comes to the front.
    if (age < 2.6) {
      const count = phone ? 14 : 26;
      for (let i = 0; i < count; i++) {
        const k = selected * 100 + i;
        const kind = list[1 + (i % Math.max(1, list.length - 1))] ?? list[0];
        const a = hash(k * 0.71) * Math.PI * 2;
        const e = hash(k * 1.93) * 1.6 - 0.8;
        const speed = (phone ? 0.5 : 0.75) * (0.55 + hash(k * 3.1) * 0.6);
        const out = (1 - Math.exp(-age * 2.4)) * speed * (phone ? width : height);
        const r = Math.sqrt(1 - e * e);
        v.set(
          front.x + Math.cos(a) * r * out,
          front.y + e * out * 0.8 - age * age * 30,
          front.z + Math.sin(a) * r * out * 0.6 + 40,
        );
        const grow = smooth(0, 0.25, age) * (1 - smooth(1.8, 2.6, age));
        const px = (phone ? 0.06 : 0.065) * height * (0.7 + hash(k * 5.1) * 0.6) * grow * fade;
        piece(kind, v, px, hash(k) * 6 + age * 2, hash(k * 2) * 6 + age, hash(k * 3) * 6);
      }
    }
    // A few beans and notes drifting round the ring all the time.
    const drift = phone ? 6 : 12;
    for (let i = 0; i < drift; i++) {
      const kind = list[i % list.length];
      const a = (i / drift) * Math.PI * 2 + time * 0.08 * (i % 2 ? 1 : -1);
      const Rr = (phone ? width * 0.62 : width * 0.44) * (0.85 + hash(i * 9.1) * 0.3);
      v.set(
        Math.sin(a) * Rr,
        (hash(i * 4.3) - 0.5) * height * 0.8 + Math.sin(time * 0.6 + i) * 12,
        -Rr * 0.5 + Math.cos(a) * Rr * 0.5,
      );
      const px = height * 0.045 * (0.7 + hash(i * 2.2) * 0.5) * fade;
      piece(kind, v, px, time * 0.3 + i, time * 0.4 + i * 2, i);
    }
  }

  function stepPieces(s: number, heroP: Pose, selected: number) {
    const S = tl.at("step");
    const on = smooth(S.start - 0.4, S.start + 0.2, s) * (1 - smooth(S.end - 0.1, S.end + 0.4, s));
    if (on <= 0.01) return;
    const list = coffeeKinds[selected];
    const count = phone ? 6 : 10;
    for (let i = 0; i < count; i++) {
      const kind = list[1 + (i % Math.max(1, list.length - 1))] ?? list[0];
      const a = (i / count) * Math.PI * 2 + time * 0.25;
      const r = heroP.size * (0.62 + hash(i * 3.3) * 0.25);
      v.set(
        heroP.x + Math.cos(a) * r * (phone ? 0.9 : 0.8),
        heroP.y + Math.sin(a * 1.3 + i) * heroP.size * 0.42,
        Math.sin(a) * r * 0.6,
      );
      const px = heroP.size * 0.12 * (0.7 + hash(i * 7.7) * 0.5) * on;
      piece(kind, v, px, time * 0.4 + i, time * 0.5 + i * 3, i * 1.7);
    }
  }

  function factPieces(s: number, selected: number) {
    const F = tl.at("facts");
    const on = smooth(F.start - 0.2, F.start + 0.3, s) * (1 - smooth(F.end - 0.2, F.end + 0.2, s));
    if (on <= 0.01) return;
    const list = coffeeKinds[selected];
    const count = phone ? 10 : 18;
    const rel = (s - F.start) * height;
    for (let i = 0; i < count; i++) {
      const k = i * 7.31 + 3;
      const kind = list[i % list.length];
      const speed = 0.8 + hash(k) * 1.6;
      const span = height * 1.6;
      const y = ((((rel * speed + hash(k * 2) * span) % span) + span) % span) - span / 2;
      const near = hash(k * 3) > 0.55;
      v.set(
        (phone ? -0.45 + hash(k * 4) * 0.9 : 0.02 + hash(k * 4) * 0.46) * width,
        y,
        near ? 120 + hash(k * 5) * 160 : -200 - hash(k * 5) * 300,
      );
      const px = height * (near ? 0.07 : 0.05) * (0.7 + hash(k * 6) * 0.5) * on;
      piece(kind, v, px, time * 0.5 + i + rel * 0.003, time * 0.3 + i, i);
    }
  }

  function stormPieces(s: number, heroP: Pose, selected: number) {
    const T = tl.at("storm");
    const B = tl.at("brew");
    const inT = smooth(T.start - 0.2, T.start + 0.5, s);
    const burst = smooth(B.start + 0.02, B.start + 0.3, s);
    if (inT <= 0.01 || burst >= 1) return;
    const list = coffeeKinds[selected];
    const count = phone ? 20 : 46;
    const rel = s - T.start;
    for (let i = 0; i < count; i++) {
      const k = i * 3.77 + 11;
      // Every other piece is a bean (they become the coffee).
      const isBean = i % 2 === 0;
      const kind = isBean ? list[0] : (list[1 + (i % Math.max(1, list.length - 1))] ?? list[0]);
      const lane = hash(k);
      const r = heroP.size * (0.5 + lane * 1.05) * (phone ? 0.85 : 1) * (2 - inT);
      const a = hash(k * 2) * Math.PI * 2 + time * (0.35 + (1 - lane) * 0.5) + rel * 1.2;
      const tilt = (hash(k * 3) - 0.5) * 0.9;
      v.set(
        heroP.x + Math.cos(a) * r,
        heroP.y + Math.sin(a) * r * tilt + (hash(k * 4) - 0.5) * heroP.size * 0.9,
        Math.sin(a) * r * 0.7,
      );
      if (isBean && burst > 0) {
        // Bursting into ground coffee.
        for (let g = 0; g < (phone ? 8 : 10); g++) {
          const gk = i * 97 + g;
          const ga = hash(gk * 0.71) * Math.PI * 2;
          const ge = hash(gk * 1.93) * 2 - 1;
          const out = heroP.size * 0.06 * (0.4 + hash(gk * 3.17) * 1.3) * burst;
          w.set(
            v.x + Math.cos(ga) * Math.sqrt(1 - ge * ge) * out,
            v.y + Math.sin(ga) * Math.sqrt(1 - ge * ge) * out,
            v.z + ge * out,
          );
          groundAt(w, heroP.size * 0.012 * (0.5 + hash(gk * 5.3)), gk);
        }
      }
      const fade = isBean ? 1 - burst : 1 - smooth(B.start, B.start + 0.25, s);
      const px = heroP.size * (isBean ? 0.075 : 0.1) * (0.7 + hash(k * 5) * 0.6) * inT * fade;
      piece(kind, v, px, time * 0.6 + i, time * 0.4 + i * 2, i);
    }
  }

  /** Brew, p 0 → 1 through its chapter. */
  function drawBrew(p: number) {
    const f = phone ? 1 : -1;
    const S0 = phone ? Math.min(height * 0.3, width * 0.52) : Math.min(height * 0.5, width * 0.3);
    const S = S0 * (1 - smooth(0.9, 1, p)) * smooth(0.02, 0.14, p);
    if (S < 1) {
      // Gone (before it grows or after it shrinks away): the cup goes too, so its coffee calms.
      cini.visible = false;
      jebenaShadow.visible = false;
      return;
    }
    const ax = phone ? -width * 0.08 : width * 0.2;
    const ay = phone ? -height * 0.06 : -height * 0.02;

    // The floor the tray and the jebena stand on. The jebena rests there, and is lifted high
    // to pour, then set down again.
    const floorY = ay - S * 0.42;
    const lift = smooth(0.38, 0.5, p) * (1 - smooth(0.84, 0.92, p));
    const tilt = -f * 1.0 * smooth(0.42, 0.55, p) * (1 - smooth(0.8, 0.88, p));
    const scaleJ = S / JEBENA_HEIGHT;
    const restY = floorY + 0.36 * scaleJ;
    jebena.position.set(ax - f * S * 0.22, lerp(restY, ay + S * 0.14, lift), 0);
    jebena.scale.setScalar(scaleJ);
    jebenaShadow.visible = true;
    jebenaShadow.position.set(ax - f * S * 0.22, floorY - S * 0.01, -10);
    jebenaShadow.scale.setScalar(S * (0.62 + lift * 0.5));
    jebenaShadowMat.opacity = 0.5 * (1 - lift * 0.75) * smooth(0.02, 0.2, p);
    jebena.rotation.set(0.12, 0, tilt);
    jebenaMesh.rotation.y = (f > 0 ? -0.3 : Math.PI + 0.3) + (1 - smooth(0, 0.4, p)) * 0.8;
    jebena.visible = true;
    jebena.updateMatrixWorld(true);

    // Dust: from where the beans burst, swirling down a funnel into the mouth.
    mouth.copy(jebenaShape.mouth).applyMatrix4(jebenaMesh.matrixWorld);
    const sJ = jebena.scale.x;
    const DUST = lite ? 60 : phone ? 110 : 260;
    for (let i = 0; i < DUST && groundUsed < GROUND_POOL; i++) {
      const k = 5000 + i;
      const start = 0.04 + hash(k * 0.53) * 0.2;
      const c = smooth(start, start + 0.14, p);
      if (c <= 0 || c >= 1) continue;
      const a0 = hash(k * 0.37) * Math.PI * 2;
      const r0 = (0.3 + hash(k * 1.71) * 0.7) * Math.min(width, height) * 0.55;
      v.set(Math.cos(a0) * r0, Math.sin(a0) * r0 * 0.7, (hash(k * 3.91) - 0.5) * 300);
      // Phones: the step's text is at the top; the dust starts below it.
      if (phone) v.y = Math.min(v.y, height * 0.08);
      const open = 1 - c;
      const ang = hash(k * 6.1) * 6.28 + c * 7;
      w.set(Math.cos(ang) * 0.45 * open, 0.55 * open ** 0.8, Math.sin(ang) * 0.45 * open)
        .multiplyScalar(sJ)
        .add(mouth);
      v.lerp(w, smooth(0, 0.55, c));
      groundAt(v, (phone ? 4 : 5) + hash(k * 5.7) * 5 * (1 - smooth(0.8, 1, c)), k);
    }

    const hot = smooth(0.28, 0.42, p) * (1 - smooth(0.88, 0.96, p));
    for (let k = 0; k < 3; k++) wisp(mouth, S * 0.16, (time * 0.3 + k / 3) % 1, k, hot);

    // The cini.
    const cupIn = smooth(0.32, 0.45, p);
    const cupPx = S * 0.42 * cupIn;
    if (cupPx < 1) {
      cini.visible = false;
      return;
    }
    const fill = smooth(0.54, 0.8, p);
    cini.position.set(ax + f * S * 0.55, floorY, 40);
    cini.scale.setScalar(cupPx / 0.73);
    cini.rotation.set(0.4, -f * 0.3, 0);
    level = lerp(CINI_EMPTY_Y, CINI_FULL_Y, fill);
    coffeeTop.visible = fill > 0.01;
    coffeeTop.position.y = level;
    coffeeTop.scale.setScalar(ciniInnerRadius(level) * 0.995);
    cini.visible = true;
    cini.updateMatrixWorld(true);

    // The pour.
    const head = smooth(0.5, 0.57, p);
    const tail = smooth(0.76, 0.82, p);
    pourOn = 0;
    if (head > tail + 0.01) {
      tip.copy(jebenaShape.spoutTip).applyMatrix4(jebenaMesh.matrixWorld);
      pool.set(0, level, 0).applyMatrix4(cini.matrixWorld);
      drawStream(tip, pool, 0.017 * sJ, tail, head);
      if (head > 0.995) pourOn = 1 - tail;
      v.copy(tip).lerp(pool, 0.4);
      for (let k = 0; k < 2; k++) {
        wisp(v, S * 0.12, (time * 0.4 + k / 2 + 0.25) % 1, k + 5, (head - tail) * 0.8);
      }
    }
    v.set(0, 0.42, 0).applyMatrix4(cini.matrixWorld);
    const steamOn = smooth(0.15, 0.5, fill) * (1 - smooth(0.9, 1, p));
    for (let k = 0; k < 4; k++) {
      w.copy(v);
      w.x += (k - 1.5) * cupPx * 0.12;
      wisp(w, cupPx * 0.34, (time * 0.25 + k / 4) % 1, k + 9, steamOn);
    }
  }

  function drawStream(
    from: THREE.Vector3,
    to: THREE.Vector3,
    radius: number,
    t0: number,
    t1: number,
  ) {
    const cx = lerp(from.x, to.x, 0.75);
    const cy = from.y;
    const cz = lerp(from.z, to.z, 0.5);
    const at = (t: number, out: THREE.Vector3) => {
      const u = 1 - t;
      return out.set(
        u * u * from.x + 2 * u * t * cx + t * t * to.x,
        u * u * from.y + 2 * u * t * cy + t * t * to.y,
        u * u * from.z + 2 * u * t * cz + t * t * to.z,
      );
    };
    for (let i = 0; i < STREAM_RINGS; i++) {
      const t = lerp(t0, t1, i / (STREAM_RINGS - 1));
      at(t, v);
      at(Math.min(1, t + 0.01), w);
      tan.subVectors(w, v);
      if (tan.lengthSq() < 1e-9) tan.set(0, -1, 0);
      tan.normalize();
      n1.crossVectors(tan, zAxis);
      if (n1.lengthSq() < 1e-6) n1.set(1, 0, 0);
      n1.normalize();
      n2.crossVectors(tan, n1).normalize();
      const ends = Math.sqrt(
        Math.min(1, (i / (STREAM_RINGS - 1)) * 6, (1 - i / (STREAM_RINGS - 1)) * 6),
      );
      v.addScaledVector(n1, Math.sin(t * 13 - time * 21) * radius * 0.5 * t);
      const pulse = 1 + 0.14 * Math.sin(t * 38 - time * 30) + 0.06 * Math.sin(t * 71 - time * 47);
      const r = radius * lerp(1, 0.6, t) * Math.max(0.15, ends) * pulse;
      for (let k = 0; k <= STREAM_SIDES; k++) {
        const ang = (k / STREAM_SIDES) * Math.PI * 2;
        const nx = Math.cos(ang) * n1.x + Math.sin(ang) * n2.x;
        const ny = Math.cos(ang) * n1.y + Math.sin(ang) * n2.y;
        const nz = Math.cos(ang) * n1.z + Math.sin(ang) * n2.z;
        const o = (i * (STREAM_SIDES + 1) + k) * 3;
        streamPos[o] = v.x + nx * r;
        streamPos[o + 1] = v.y + ny * r;
        streamPos[o + 2] = v.z + nz * r;
        streamNrm[o] = nx;
        streamNrm[o + 1] = ny;
        streamNrm[o + 2] = nz;
      }
    }
    streamGeo.attributes.position.needsUpdate = true;
    streamGeo.attributes.normal.needsUpdate = true;
    stream.visible = true;
  }

  /** The coffee in the cini: the stream's rings and splashes, on real time. */
  function liquidStep(dt: number) {
    const now = performance.now();
    if (!cini.visible) {
      // Calm the coffee once, as the cup goes; not on every frame it stays hidden.
      if (liquidSeen !== 0) {
        sim.reset();
        for (const d of drop) d.alive = false;
        drops.count = 0;
        liquidSeen = 0;
      }
      return;
    }
    // Back after a pause (the tab was away): start calm.
    if (liquidSeen !== 0 && now - liquidSeen > 250) {
      sim.reset();
      for (const d of drop) d.alive = false;
    }
    liquidSeen = now;
    const r = ciniInnerRadius(level);
    if (pourOn > 0 && dt > 0) {
      const jx = Math.sin(time * 9.1) * 0.06;
      const jz = Math.cos(time * 7.3) * 0.06;
      sim.push(jx, jz, 0.22 * pourOn * Math.min(3, dt * 60));
      const want = dt * 38 * pourOn;
      for (let k = 0; k < 4 && Math.random() < want - k; k++) {
        const d = drop.find((x) => !x.alive);
        if (!d) break;
        const a = Math.random() * Math.PI * 2;
        const up = 0.4 + Math.random() * 0.35;
        const flight = (2 * up) / DROP_GRAVITY;
        const out = (r * (0.15 + Math.random() * 0.55)) / flight;
        d.alive = true;
        d.p.set(jx * r, level + 0.004, jz * r);
        d.v.set(Math.cos(a) * out, up, Math.sin(a) * out);
        d.size = 0.004 + Math.random() * 0.006;
      }
    }
    sim.step(dt);
    const s = cini.scale.x;
    let shown = 0;
    for (const d of drop) {
      if (!d.alive) continue;
      d.v.y -= DROP_GRAVITY * dt;
      d.p.addScaledVector(d.v, dt);
      const out = Math.hypot(d.p.x, d.p.z);
      if (d.v.y < 0 && d.p.y <= level) {
        d.alive = false;
        if (out < r) sim.push(d.p.x / r, d.p.z / r, 0.08);
        continue;
      }
      if (d.p.y < CINI_RIM_Y && out > ciniInnerRadius(d.p.y) - d.size) {
        d.alive = false;
        continue;
      }
      pos.copy(d.p).applyMatrix4(cini.matrixWorld);
      const sz = d.size * s;
      quat.setFromUnitVectors(yAxis, tan.copy(d.v).normalize().applyQuaternion(cini.quaternion));
      scl.set(sz, sz * (1 + Math.min(1.2, d.v.length() * 1.4)), sz);
      m4.compose(pos, quat, scl);
      drops.setMatrixAt(shown++, m4);
    }
    drops.count = shown;
    drops.instanceMatrix.needsUpdate = true;
  }

  /** The rings of type round the bag in the storm. */
  function drawType(s: number, heroP: Pose, selected: number) {
    const T = tl.at("storm");
    const wrap = smooth(T.start + 0.2, T.start + 0.62, s);
    const unwind = smooth(T.end - 0.4, T.end - 0.02, s);
    const reveal = wrap * (1 - unwind);
    if (reveal <= 0.002) return;
    const half = (heroP.size / BAG_HEIGHT) * BAG_WIDTH * 0.5;
    // The letters: a ring wide enough to stand clear of the bag's corners, tipped towards us
    // so the front letters sit low across the bag and the back ones show above it.
    const R1 = half * 1.62;
    typeRing.visible = true;
    typeRing.position.set(heroP.x, heroP.y - heroP.size * 0.06, 0);
    typeRing.scale.setScalar(R1 / ring3d.radius);
    typeRing.rotation.set(0.2, time * 0.3 + s * 1.4, -0.1);
    ring3d.update(reveal, time, lightPage);

    // The ribbon: wider, tilted the other way, turning against the letters.
    const R2 = half * (phone ? 1.72 : 1.9);
    ribbon.visible = true;
    ribbon.position.set(heroP.x, heroP.y + heroP.size * 0.14, 0);
    ribbon.scale.setScalar(R2);
    ribbon.rotation.set(-0.26, -time * 0.22 - s * 1.1, 0.22);
    ribbonMat.uniforms.uReveal.value = reveal;
    ribbonMat.uniforms.uOpacity.value = smooth(0, 0.25, reveal);
    ribbonMat.uniforms.uMap.value = ribbonTexs[selected] ?? ribbonTex;
    ribbonMat.uniforms.uBand.value.copy(bandColors[selected] ?? BAND_FALLBACK);
    ribbonMat.uniforms.uColor.value.copy(lightPage ? INK_BROWN : INK_GOLD);
  }

  function drawLineup(s: number, frame: StoryFrame, dt: number) {
    const L = tl.at("lineup");
    const B = tl.at("brew");
    const on = smooth(B.end - 0.25, L.start + 0.35, s);
    for (const g of lineBags) g.visible = false;
    if (on <= 0.001) return;
    line ??= lineupLayout(width, height, n, phone);
    const { size, slots } = line;
    const k = 1 - Math.exp(-dt * 9);
    for (let i = 0; i < n; i++) {
      const st = lineState[i];
      st.lift += ((frame.picked === i ? 1 : 0) - st.lift) * k;
      st.dim += ((frame.shown[i] === false ? 1 : 0) - st.dim) * k;
      const enter = smooth(0, 1, clamp01(on * 1.4 - i * 0.08));
      pa.x = slots[i].x;
      pa.y = slots[i].y - (1 - enter) * height * 0.8 + st.lift * size * 0.06;
      pa.z = -st.dim * 200;
      pa.size = size * (1 - st.dim * 0.12) * enter ** 0.5;
      pa.rx = 0.04;
      pa.ry = -0.25 + (i - (n - 1) / 2) * 0.12 + st.lift * Math.sin(time * 1.6) * 0.18;
      pa.rz = 0;
      // Chosen: it comes to the middle facing us, tears open, and we dip in to its beans (the
      // page then opens its coffee). The others step back out of the way.
      const o = frame.opening;
      if (o > 0 && frame.picked === i) {
        pb.x = 0;
        pb.y = -height * 0.04;
        pb.z = 0;
        pb.size = height * 0.72;
        pb.rx = 0.05;
        pb.ry = 0;
        pb.rz = 0;
        mix(pa, pb, smooth(0, 0.35, o), pa);
        const dip = smooth(0.55, 1, o);
        pa.y = lerp(pa.y, -height * 0.75, dip);
        pa.size = lerp(pa.size, height * 2.4, dip);
        pa.rx += dip * 1.05;
        kit.open(lineBags[i], smooth(0.25, 0.6, o));
      } else if (o > 0) {
        const away = smooth(0, 0.4, o);
        pa.z -= away * 600;
        pa.size *= 1 - away;
      } else {
        kit.open(lineBags[i], 0);
      }
      if (pa.size < 1) continue;
      place(lineBags[i], pa);
      lineBags[i].visible = true;
    }
  }

  function render(frame: StoryFrame): number {
    const now = performance.now();
    const raw = started ? (now - last) / 1000 : 0;
    const dt = Math.min(0.05, raw);
    last = now;
    // Too slow for this device: draw at a lower resolution (see Quality in shared-3d.ts).
    if (shared.quality.frame(raw)) resize();
    time += dt;
    lightPage = frame.lightPage;
    if (!started) {
      sE = frame.s;
      ringE = frame.ring;
      started = true;
    }
    sE += (frame.s - sE) * (1 - Math.exp(-dt * 7));
    if (Math.abs(frame.s - sE) < 1e-4) sE = frame.s;
    ringE += (frame.ring - ringE) * (1 - Math.exp(-dt * 5));
    const s = sE;
    const sel = Math.min(n - 1, Math.max(0, frame.selected));
    if (sel !== lastSelected) {
      if (lastSelected !== -1) burstAt = time;
      lastSelected = sel;
    }

    for (const k of kinds.values()) k.used = 0;
    groundUsed = 0;
    steamUsed = 0;
    for (const st of steam) st.visible = false;
    stream.visible = false;
    jebena.visible = false;
    jebenaShadow.visible = false;
    typeRing.visible = false;
    ribbon.visible = false;

    const R = tl.at("ring");
    nf = coffees[sel]?.facts.length ?? 0;
    // An ellipse seen from a little above: wide across the screen, the back of it higher up.
    const ringX = phone ? width * 0.52 : width * 0.43;
    const ringR = phone ? width * 0.7 : Math.min(width * 0.32, height * 0.7);
    // The other bags clear away as the story moves on (not when the ring is all there is).
    const away = playing.length > 1 ? smooth(R.end - 0.8, R.end - 0.1, s) : 0;
    const front = Math.round(ringE);
    const frontIdx = ((front % M) + M) % M;
    // The pointer, smoothed (so everything that follows it glides), and how present it is.
    const kp = 1 - Math.exp(-dt * 7);
    ptr.x += (frame.pointer.x - ptr.x) * kp;
    ptr.y += (frame.pointer.y - ptr.y) * kp;
    ptr.on += ((frame.pointerIn ? 1 : 0) - ptr.on) * (1 - Math.exp(-dt * 4));
    const px = ptr.x * ptr.on;
    const py = ptr.y * ptr.on;
    // The key light leans with the pointer, so highlights travel over the bag and its drops.
    key.position.set(-0.6 + px * 0.75, 0.8 - py * 0.45, 1);
    kit.light(key.position);

    // The ring.
    let frontPose: Pose | null = null;
    for (let j = 0; j < M; j++) {
      const phi = ((j - ringE) / M) * Math.PI * 2;
      const isFront = j === frontIdx;
      pa.x = Math.sin(phi) * ringX * (1 + (isFront ? 0 : away * 0.7));
      pa.z = (Math.cos(phi) - 1) * ringR * (1 + (isFront ? 0 : away * 0.5));
      pa.y =
        (1 - Math.cos(phi)) * height * (phone ? 0.05 : 0.07) -
        height * (phone ? 0.06 : 0.08) +
        Math.sin(phi * 2 + time * 0.7) * sz.ring * 0.04;
      // Front bag largest; bags further round the ring get smaller, so the sides don't crowd.
      pa.size =
        sz.ring *
        (0.72 + 0.28 * (0.5 + 0.5 * Math.cos(phi)) + 0.16 * Math.max(0, Math.cos(phi)) ** 6);
      pa.rx = py * 0.08;
      pa.ry = phi * 0.85 + px * 0.25;
      pa.rz = -Math.sin(phi) * 0.12;
      if (isFront) {
        frontPose = copyPose(pa, frontKeep);
        continue;
      }
      pa.size *= 1 - away;
      ringBags[j].visible = pa.size > 1;
      if (ringBags[j].visible) place(ringBags[j], pa);
    }

    // The bag that carries the story.
    heroPose(s, frontPose ?? frontKeep, hero);
    if (!phone) {
      hero.ry += px * 0.32;
      hero.rx += py * 0.14;
    }
    const heroBag = ringBags[frontIdx];
    heroBag.visible = hero.size > 1;
    if (heroBag.visible) place(heroBag, hero);
    // Its drops run down as the story comes in close (the step and the facts on its back).
    const St = tl.at("step");
    const Fa = tl.at("facts");
    kit.run(heroBag, clamp01((s - St.start + 0.2) / (Fa.end - St.start + 0.2)));
    if (lastHero && lastHero !== heroBag) kit.run(lastHero, 0);
    lastHero = heroBag;

    // The gold bean in the middle of the ring.
    const beanPx = (phone ? height * 0.26 : height * 0.5) * (1 - away);
    goldBean.visible = beanPx > 1;
    if (goldBean.visible) {
      const z = -ringR * 1.05;
      const f = (dist - z) / dist;
      goldBean.position.set(
        px * 14 * f,
        (height * (phone ? 0.05 : 0.16) + Math.sin(time * 0.8) * 8) * f,
        z,
      );
      goldBean.scale.setScalar(worldSize(beanPx, z));
      // Turns to and fro (never edge-on for long), leaning a little with the pointer.
      goldBean.rotation.set(-0.12 + py * 0.1, Math.sin(time * 0.45) * 0.75 + px * 0.3, 0.18);
    }

    ringPieces(s, frontPose ?? hero, sel);
    if (shows("step")) stepPieces(s, hero, sel);
    if (shows("facts")) factPieces(s, sel);
    if (shows("storm")) {
      stormPieces(s, hero, sel);
      drawType(s, hero, sel);
    }
    const Bc = tl.at("brew");
    if (shows("brew") && s > Bc.start - 0.05 && s < Bc.end + 0.3) drawBrew(progress(Bc, s));
    else cini.visible = false;
    liquidStep(dt);
    if (shows("lineup")) drawLineup(s, frame, dt);
    else for (const g of lineBags) g.visible = false;

    for (const k of kinds.values()) {
      k.mesh.count = k.used;
      k.mesh.instanceMatrix.needsUpdate = true;
    }
    grounds.count = groundUsed;
    grounds.instanceMatrix.needsUpdate = true;

    // Where the eye goes: the bag, then the jebena and cup, then the lineup.
    const Lc = tl.at("lineup");
    const brewW = smooth(Bc.start, Bc.start + 0.4, s) * (1 - smooth(Bc.end - 0.3, Bc.end + 0.1, s));
    const lineW = smooth(Lc.start - 0.3, Lc.start + 0.2, s);
    let fx = lerp(hero.x, phone ? -width * 0.12 : width * 0.12, brewW);
    let fy = lerp(hero.y, phone ? -height * 0.06 : -height * 0.02, brewW);
    fx = lerp(fx, 0, lineW);
    fy = lerp(fy, height * 0.05, lineW);
    focus.x = 0.5 + fx / width;
    focus.y = 0.5 - fy / height;

    renderer.render(scene, camera);
    return s;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, r.width);
    height = Math.max(1, r.height);
    // The pixel ratio the device can keep smooth (see Quality in shared-3d.ts).
    renderer.setPixelRatio(shared.quality.dpr);
    renderer.setSize(width, height, false);
    dist = height / 2 / Math.tan((15 * Math.PI) / 180);
    camera.aspect = width / height;
    camera.near = dist * 0.05;
    camera.far = dist * 4;
    camera.position.set(0, 0, dist);
    camera.updateProjectionMatrix();
    sz = sizesFor();
    line = null;
  }

  resize();
  // Compile every material now, so the first frame of each chapter doesn't stall (in the
  // background where the browser can).
  await step();
  report(0.78);
  await renderer.compileAsync(scene, camera);
  report(0.88);
  // Send every texture to the GPU now, a few at a time, rather than the first time its side of
  // a bag turns into view (that upload stalled a frame mid-scroll).
  await uploadTextures(renderer, scene, step, (f) => report(0.88 + f * 0.1));
  // Draw everything once while the canvas is still hidden, so each shape is on the GPU before
  // its chapter first shows it (a first draw stalled a frame, e.g. as the brew began).
  warmUp(renderer, scene, camera);
  report(1);

  return {
    render,
    resize,
    focus,
    resume() {
      started = false;
    },
    dispose() {
      // Only what this story made: the renderer, light and bags' materials are the visit's.
      for (const g of madeBags) kit.unmake(g);
      for (const d of disposables) d.dispose();
      grounds.dispose();
      drops.dispose();
    },
  };
}

/** A wisp of steam: soft puffs along a gently curling line, fading at its ends. */
function steamTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const x = w / 2 + Math.sin(t * 5.5) * w * 0.16;
    const y = h * (0.9 - t * 0.8);
    const r = w * (0.18 + 0.12 * Math.sin(t * Math.PI));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.32 * Math.sin(t * Math.PI + 0.2);
    g.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  return new THREE.CanvasTexture(c);
}

/** A strip of text repeated round a band (white on transparent; the material colours it). */
function typeTexture(
  text: string,
  font: string,
  weight: number,
  small: boolean,
): THREE.CanvasTexture {
  // Phones: half the width (the band is never wider than the screen there).
  const W = small ? 2048 : 4096;
  const H = small ? 128 : 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  const size = (weight >= 800 ? 200 : 110) * (H / 256);
  ctx.font = `${weight} ${size}px ${font}`;
  if ("letterSpacing" in ctx) {
    (ctx as { letterSpacing: string }).letterSpacing = `${(4 * H) / 256}px`;
  }
  const unit = `${text}   ·   `;
  const uw = Math.max(1, ctx.measureText(unit).width);
  const repeats = Math.max(1, Math.round(W / uw));
  // Stretched a touch so whole repeats meet seamlessly round the band.
  ctx.save();
  ctx.scale(W / (uw * repeats), 1);
  for (let i = 0; i < repeats; i++) ctx.fillText(unit, i * uw, H / 2 + size * 0.04);
  ctx.restore();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  // Repeats round the ribbon (its strip is made of whole repeats, so they meet seamlessly).
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * Text round an open band. uReveal (0…1) wraps it on round the band; a band colour (with alpha)
 * can sit behind the letters. Both sides draw, so the back of the band shows through behind the bag.
 */
function typeMaterial(map: THREE.Texture, band: boolean) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: map },
      uColor: { value: new THREE.Color("#ffffff") },
      uBand: { value: new THREE.Color("#3b2418") },
      uBandAlpha: { value: band ? 0.97 : 0 },
      uRepeat: { value: 2 },
      uReveal: { value: 0 },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform vec3 uBand;
      uniform float uBandAlpha;
      uniform float uReveal;
      uniform float uOpacity;
      uniform float uRepeat;
      varying vec2 vUv;
      void main() {
        if (vUv.x > uReveal) discard;
        // From behind, read the strip the other way, so the print is never mirrored.
        // The texture repeats (wrapS), so the coordinate runs on without a jump (a jump would
        // pick the smallest mip for a pixel and draw a thin line across the ribbon).
        float u = (gl_FrontFacing ? vUv.x : -vUv.x) * uRepeat;
        float a = texture2D(uMap, vec2(u, vUv.y)).a;
        float alpha = max(uBandAlpha, a);
        if (alpha < 0.01) discard;
        // A little darker on the back, and towards the edges, so the twist reads.
        float side = (gl_FrontFacing ? 1.0 : 0.72) * (0.86 + 0.14 * sin(vUv.y * 3.14159));
        // Soft leading edge as it wraps on.
        float edge = 1.0 - smoothstep(uReveal - 0.04, uReveal, vUv.x);
        gl_FragColor = vec4(mix(uBand, uColor, a) * side, alpha * uOpacity * edge);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** A soft round shadow (black in the middle, fading out), for things standing on a floor. */
function softShadow(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  // Shadows come from alpha: the material's colour (black) is what shows.
  const t = new THREE.CanvasTexture(c);
  return t;
}

/** Turned walnut for the tray: rings round its centre, as a lathe leaves them. */
function turnedWood(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#4a2e1c";
  ctx.fillRect(0, 0, S, S);
  for (let r = 4; r < S * 0.72; r += 3) {
    const k = Math.sin(r * 0.21) * 0.5 + Math.sin(r * 0.057 + 1.3) * 0.5;
    ctx.strokeStyle =
      k > 0 ? `rgba(120,78,44,${0.18 + k * 0.2})` : `rgba(24,13,7,${0.18 - k * 0.2})`;
    ctx.lineWidth = 1.5 + Math.abs(k) * 2;
    ctx.beginPath();
    ctx.ellipse(S / 2, S / 2, r, r * (0.985 + Math.sin(r) * 0.01), r * 0.01, 0, Math.PI * 2);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Upload every texture in the scene to the GPU, pausing between batches. */
async function uploadTextures(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  step: () => Promise<void>,
  progress?: (done: number) => void,
) {
  const seen = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) seen.add(v);
      // Shader materials keep theirs in uniforms.
      const uniforms = (mat as THREE.ShaderMaterial).uniforms;
      if (uniforms)
        for (const u of Object.values(uniforms))
          if (u.value instanceof THREE.Texture) seen.add(u.value);
    }
  });
  let n = 0;
  for (const t of seen) {
    renderer.initTexture(t);
    if (++n % 6 === 0) {
      progress?.(n / seen.size);
      await step();
    }
  }
}

/** Render every object once (shown, instanced pools at one), then put everything back. */
function warmUp(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const restore: (() => void)[] = [];
  scene.traverse((o) => {
    if (!o.visible) {
      o.visible = true;
      restore.push(() => (o.visible = false));
    }
    if (o instanceof THREE.InstancedMesh && o.count === 0) {
      o.count = 1;
      restore.push(() => (o.count = 0));
    }
  });
  renderer.render(scene, camera);
  for (const r of restore) r();
}
