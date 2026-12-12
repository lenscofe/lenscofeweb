import * as THREE from "three";
import { beanGeometry, hash, stageBeanMaterial } from "./bean";

/**
 * A pile of roasted beans, rendered once with the story's own 3D beans and read back into a 2D
 * canvas, for the window printed on the bag's front (a "photo" of real beans, in our light).
 * The renderer is left exactly as it was found.
 */
export function renderBeanPile(
  renderer: THREE.WebGLRenderer,
  envMap: THREE.Texture,
  normalMap: THREE.Texture | null,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#120f0c");
  scene.environment = envMap;
  scene.environmentIntensity = 0.5;
  const key = new THREE.DirectionalLight(0xffe2b8, 3.2);
  key.position.set(-0.5, 1, 0.9);
  const rim = new THREE.DirectionalLight(0xffc890, 1.4);
  rim.position.set(1, 0.3, -0.4);
  scene.add(key, rim, new THREE.HemisphereLight(0xfff0dc, 0x1a120c, 0.35));

  const geometry = beanGeometry(32, 24);
  // Mostly a dark roast, a few a shade lighter or darker, as in a real bag.
  const materials = [2, 3, 3, 4].map((stage) => {
    const m = stageBeanMaterial(stage, normalMap);
    m.envMapIntensity = 0.6;
    return m;
  });
  // Packed full: three layers, so no gap shows anywhere in the frame.
  const COUNT = 720;
  const meshes = materials.map((m) => {
    const mesh = new THREE.InstancedMesh(geometry, m, COUNT);
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  // A heap, seen from a little above, filling the frame: beans tumbled at random in layers.
  for (let i = 0; i < COUNT; i++) {
    const layer = i % 3;
    const x = (hash(i * 3.3) * 2 - 1) * 2.5;
    const z = hash(i * 1.7) * 2.6 - 1.45;
    const y = -0.35 + layer * 0.1 + 0.25 * (1 - (x / 2.8) ** 2) + hash(i * 5.1) * 0.06;
    p.set(x, y, z);
    e.set(hash(i * 7.7) * 6.28, hash(i * 9.1) * 6.28, hash(i * 2.9) * 6.28);
    q.setFromEuler(e);
    s.setScalar(0.22 + hash(i * 4.4) * 0.04);
    m4.compose(p, q, s);
    const mesh = meshes[i % meshes.length];
    mesh.setMatrixAt(mesh.count++, m4);
  }
  for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;

  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50);
  camera.position.set(0, 1.6, 4.2);
  camera.lookAt(0, 0, 0);

  const target = new THREE.WebGLRenderTarget(width, height, {
    colorSpace: THREE.SRGBColorSpace,
    samples: 4,
  });
  const before = renderer.getRenderTarget();
  const clear = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();
  let out: HTMLCanvasElement | null = null;
  try {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x120f0c, 1);
    renderer.clear();
    renderer.render(scene, camera);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d");
    if (ctx) {
      const img = ctx.createImageData(width, height);
      // WebGL rows run bottom to top.
      for (let row = 0; row < height; row++) {
        img.data.set(
          pixels.subarray((height - 1 - row) * width * 4, (height - row) * width * 4),
          row * width * 4,
        );
      }
      ctx.putImageData(img, 0, 0);
    } else {
      out = null;
    }
  } finally {
    renderer.setRenderTarget(before);
    renderer.setClearColor(clear, clearAlpha);
    target.dispose();
    geometry.dispose();
    for (const m of materials) m.dispose();
    for (const mesh of meshes) mesh.dispose();
  }
  return out;
}
