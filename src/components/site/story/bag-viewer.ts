import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { BAG_HEIGHT, createBagKit, type BagInfo } from "./bag";
import { beanGeometry, hash, lerp, paperNormalMap, smooth, stageBeanMaterial } from "./bean";
import { renderBeanPile } from "./bean-pile";
import { releaseRenderer } from "./webgl";

/*
 * The LENS bags on their own, outside the homepage story: the /beans lineup and each coffee's
 * page. The page says where each bag is (in screen pixels, like the story) and how far it is
 * open; this draws them in the story's light, with the same bags, and plays the opening: the
 * seal tears away, the top opens on the roasted beans inside, and a few beans jump out.
 */

/** Where a bag is: x, y from the middle of the screen (y up), size = its height on screen. */
export interface ViewerPose {
  x: number;
  y: number;
  z: number;
  size: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface ViewerFrame {
  /** One per bag; null hides it. */
  poses: (ViewerPose | null)[];
  /** One per bag, 0 (closed) … 1 (open). */
  open: number[];
  /** The pointer over the page, -1…1, and whether a mouse is there at all. */
  pointer: { x: number; y: number; in: boolean };
}

export interface BagViewer {
  render(frame: ViewerFrame): void;
  resize(): void;
  /** Screen size the viewer draws at (CSS px). */
  readonly width: number;
  readonly height: number;
  dispose(): void;
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function createBagViewer(opts: {
  canvas: HTMLCanvasElement;
  bags: BagInfo[];
  fontFamily: string;
  phone: boolean;
  /** True once this build is no longer wanted: it stops and frees what it made. */
  isStale?: () => boolean;
}): Promise<BagViewer> {
  const { canvas, bags, fontFamily, phone, isStale } = opts;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
  });
  const disposables: { dispose(): void }[] = [];
  let kit: ReturnType<typeof createBagKit> | null = null;
  const step = async () => {
    await pause();
    if (isStale?.()) {
      // The outer catch frees everything (once).
      throw new Error("Bag viewer no longer wanted");
    }
  };
  try {
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 10000);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    const env = envTarget.texture;
    room.dispose();
    pmrem.dispose();
    scene.environment = env;
    scene.environmentIntensity = 0.45;
    disposables.push(envTarget);

    scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a2a20, 0.55));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    key.position.set(-0.6, 0.8, 1);
    const rim = new THREE.DirectionalLight(0xffe0c0, 1.6);
    rim.position.set(0.9, 0.4, -0.8);
    scene.add(key, rim);

    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const surfaceNormal = paperNormalMap();
    disposables.push(surfaceNormal);
    const beanPhoto = renderBeanPile(
      renderer,
      env,
      surfaceNormal,
      phone ? 540 : 900,
      phone ? 360 : 600,
    );
    await step();
    kit = createBagKit(fontFamily, anisotropy, env, phone ? 0.6 : 1, beanPhoto);
    for (const info of bags) {
      await step();
      kit.prepare(info);
    }
    const groups = bags.map((info) => {
      const g = kit!.make(info);
      g.visible = false;
      scene.add(g);
      return g;
    });

    // Beans that jump out of a bag as it opens: one small pool, shared.
    const JUMP = phone ? 14 : 24;
    const jumpGeo = beanGeometry(20, 14);
    const jumpMats = [2, 3, 4].map((stage) => {
      const m = stageBeanMaterial(stage, surfaceNormal);
      m.envMap = env;
      m.envMapIntensity = 0.55;
      return m;
    });
    const jumpers = jumpMats.map((m) => {
      const mesh = new THREE.InstancedMesh(jumpGeo, m, JUMP);
      mesh.count = 0;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
    disposables.push(jumpGeo, ...jumpMats, ...jumpers);

    let width = 1;
    let height = 1;
    let dist = 1;
    const ptr = { x: 0, y: 0, on: 0 };
    let last = performance.now();
    let time = 0;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const v = new THREE.Vector3();
    const mouth = new THREE.Vector3();

    function resize() {
      const r = canvas.getBoundingClientRect();
      width = Math.max(1, r.width);
      height = Math.max(1, r.height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
      renderer.setSize(width, height, false);
      dist = height / 2 / Math.tan((15 * Math.PI) / 180);
      camera.aspect = width / height;
      camera.near = dist * 0.05;
      camera.far = dist * 4;
      camera.position.set(0, 0, dist);
      camera.updateProjectionMatrix();
    }
    resize();
    await step();
    await renderer.compileAsync(scene, camera);
    // Every texture to the GPU now, not when its side first turns into view.
    const seen = new Set<THREE.Texture>();
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) seen.add(v);
      }
    });
    let uploaded = 0;
    for (const t of seen) {
      renderer.initTexture(t);
      if (++uploaded % 6 === 0) await step();
    }

    function render(frame: ViewerFrame) {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt;
      const kp = 1 - Math.exp(-dt * 7);
      ptr.x += (frame.pointer.x - ptr.x) * kp;
      ptr.y += (frame.pointer.y - ptr.y) * kp;
      ptr.on += ((frame.pointer.in ? 1 : 0) - ptr.on) * (1 - Math.exp(-dt * 4));
      const px = ptr.x * ptr.on;
      const py = ptr.y * ptr.on;
      key.position.set(-0.6 + px * 0.75, 0.8 - py * 0.45, 1);
      kit!.light(key.position);

      for (const j of jumpers) j.count = 0;
      groups.forEach((g, i) => {
        const p = frame.poses[i];
        g.visible = !!p && p.size > 1;
        if (!p || !g.visible) return;
        const f = (dist - p.z) / dist;
        g.position.set(p.x * f, p.y * f, p.z);
        g.rotation.set(p.rx, p.ry, p.rz);
        g.scale.setScalar((p.size * (dist - p.z)) / dist / BAG_HEIGHT);
        const t = frame.open[i] ?? 0;
        kit!.open(g, t);
        // Beans jump from the mouth while it opens, arc up and fall away (none once it is open).
        if (t > 0.35 && t < 0.999) {
          g.updateMatrixWorld(true);
          mouth.set(0, BAG_HEIGHT * 0.42, 0).applyMatrix4(g.matrixWorld);
          const scale = g.scale.x;
          for (let k = 0; k < JUMP; k++) {
            const start = 0.35 + hash(k * 1.3 + i) * 0.35;
            const a = Math.min(1, (t - start) / 0.45);
            if (a <= 0) continue;
            const ang = hash(k * 2.7 + i) * Math.PI * 2;
            const out = (0.15 + hash(k * 4.1) * 0.35) * a;
            v.set(
              Math.cos(ang) * out * scale,
              (a * 1.1 - a * a * 0.9) * scale * (0.6 + hash(k * 6.3) * 0.5),
              Math.sin(ang) * out * scale * 0.6,
            ).add(mouth);
            e.set(time * 3 + k, time * 2 + k * 1.7, k);
            q.setFromEuler(e);
            s.setScalar(scale * 0.055 * smooth(0, 0.15, a));
            m4.compose(v, q, s);
            const mesh = jumpers[k % jumpers.length];
            mesh.setMatrixAt(mesh.count++, m4);
          }
        }
      });
      for (const j of jumpers) j.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
    }

    return {
      render,
      resize,
      get width() {
        return width;
      },
      get height() {
        return height;
      },
      dispose() {
        kit?.dispose();
        for (const d of disposables) d.dispose();
        releaseRenderer(renderer);
      },
    };
  } catch (error) {
    kit?.dispose();
    for (const d of disposables) d.dispose();
    releaseRenderer(renderer);
    throw error;
  }
}

/** Ease a value towards a target over time (frame-rate independent). */
export const approach = (from: number, to: number, rate: number, dt: number) =>
  lerp(from, to, 1 - Math.exp(-rate * dt));
