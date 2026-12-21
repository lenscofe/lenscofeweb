/*
 * The bags' painted pictures (every coffee's printed faces, the film, the paper grain, the photo
 * of beans), kept in the browser between visits. Painting them is most of what the first visit
 * waits for; on a later visit they are read back instead, which takes a fraction of the time.
 *
 * - Stored lossless (WebP, or PNG where the browser can't write WebP), so a picture read back
 *   is exactly the one painted.
 * - Keyed by everything a picture is painted from, and by the build (each deploy starts afresh),
 *   so a changed coffee or a changed design is painted again, never shown stale.
 * - Read back as files and decoded one coffee at a time, just before it is needed, so a weak
 *   phone never holds every picture decoded at once.
 * - Saved by a small background worker once the visit's loading is done (earlier only if too
 *   much is waiting), so saving doesn't slow the first visit.
 * - Everything here is optional: without Cache Storage, workers or OffscreenCanvas (or if any
 *   step fails), pictures are simply painted as before.
 */

const VERSION = process.env.NEXT_PUBLIC_ART_VERSION || "dev";
/** This build's name for its pictures. */
export const ART_VERSION = VERSION;
/**
 * Holds ART_VERSION in localStorage once this build's pictures are saved: a returning visitor
 * then skips the loading screen (see the site layout and app-loader.tsx).
 */
export const ART_FLAG = "lens-art";
const PREFIX = "lens-art-";
const NAME = `${PREFIX}${VERSION}`;
/** Reading the pictures back must never hold the visit up for long. */
const READ_LIMIT_MS = 4000;

/** Pictures read back this visit, not yet used (by address): the file, then decoded. */
const stored = new Map<string, { key: string; blob: Blob; bitmap?: ImageBitmap }>();
/** Addresses of the pictures this visit used (the rest are dropped from the store). */
const used = new Set<string>();
/** Addresses already in the store (or on their way into it). */
const saved = new Set<string>();
let loading: Promise<void> | null = null;
let worker: Worker | null = null;
let workerFailed = false;
let finished = false;

function markSaved() {
  try {
    localStorage.setItem(ART_FLAG, VERSION);
  } catch {
    // Storage refused: the loading screen just shows next time too.
  }
}

function available() {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "caches" in window &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    typeof createImageBitmap !== "undefined"
  );
}

/** A short, stable address for a key (the full key is kept with the picture and checked). */
function addressOf(key: string) {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return `${location.origin}/__lens-art/${hex(a)}${hex(b)}-${key.length}`;
}

/**
 * Read every stored picture's file (not yet decoded: see decodeArt). Call before painting;
 * resolves quickly when nothing is stored, and always resolves (failures just mean painting).
 */
export function loadArt(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    if (!available()) return;
    try {
      // Pictures from earlier builds are no longer right.
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== NAME) void caches.delete(name);
      }
      const cache = await caches.open(NAME);
      const requests = await cache.keys();
      // Nothing kept (never saved, or the browser cleared it): next visit shows the loading
      // screen again.
      if (requests.length === 0) {
        try {
          localStorage.removeItem(ART_FLAG);
        } catch {
          // (Storage refused.)
        }
      }
      let late = false;
      const read = Promise.all(
        requests.map(async (request) => {
          const response = await cache.match(request);
          if (!response) return;
          const key = decodeURIComponent(response.headers.get("x-art-key") ?? "");
          const blob = await response.blob();
          if (late) return;
          saved.add(request.url);
          stored.set(request.url, { key, blob });
        }),
      ).catch(() => {});
      let timer = 0;
      await Promise.race([
        read,
        new Promise<void>((resolve) => {
          timer = window.setTimeout(resolve, READ_LIMIT_MS);
        }),
      ]);
      window.clearTimeout(timer);
      late = true;
    } catch {
      // Storage refused (private mode, quota, …): paint as usual.
    }
  })();
  return loading;
}

/**
 * Decode (off the main thread, all at once) the stored pictures whose key matches: call just
 * before painting what they are for (takeArt only uses decoded ones).
 */
export async function decodeArt(match: (key: string) => boolean): Promise<void> {
  const todo = [...stored.values()].filter((e) => !e.bitmap && match(e.key));
  await Promise.all(
    todo.map(async (entry) => {
      try {
        const bitmap = await createImageBitmap(entry.blob, {
          colorSpaceConversion: "none",
          premultiplyAlpha: "none",
        });
        // Released meanwhile (finishArt): not wanted any more.
        if (finished && !stored.has(addressOf(entry.key))) bitmap.close();
        else entry.bitmap = bitmap;
      } catch {
        // Unreadable: it is painted (and saved again).
      }
    }),
  );
}

/** The stored picture for `key`, drawn into a fresh canvas of the given size (null if none). */
export function takeArt(key: string, width: number, height: number): HTMLCanvasElement | null {
  if (!available()) return null;
  const address = addressOf(key);
  used.add(address);
  const hit = stored.get(address);
  if (!hit?.bitmap) return null;
  const bitmap = hit.bitmap;
  stored.delete(address);
  if (hit.key !== key || bitmap.width !== width || bitmap.height !== height) {
    bitmap.close();
    saved.delete(address);
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx ? canvas : null;
}

let drafts = false;
/** From now on nothing painted is stored: the admin's preview paints a new bag as staff type. */
export function paintingDrafts() {
  drafts = true;
}

/** Store a freshly painted picture for later visits (a snapshot: the canvas may change after). */
export function keepArt(key: string, canvas: HTMLCanvasElement) {
  if (drafts || !available() || workerFailed) return;
  const address = addressOf(key);
  used.add(address);
  if (saved.has(address)) return;
  saved.add(address);
  const w = ensureWorker();
  if (!w) return;
  createImageBitmap(canvas)
    .then((bitmap) => w.postMessage({ address, key: encodeURIComponent(key), bitmap }, [bitmap]))
    .catch(() => saved.delete(address));
}

/** `takeArt`, or paint it (and keep it): the picture for `key`. */
export function cachedCanvas(
  key: string,
  width: number,
  height: number,
  paint: () => HTMLCanvasElement,
): HTMLCanvasElement {
  const hit = takeArt(key, width, height);
  if (hit) return hit;
  const canvas = paint();
  if (canvas.width === width && canvas.height === height) keepArt(key, canvas);
  return canvas;
}

/**
 * The visit's loading is done (every coffee prepared): save what was painted, free what was
 * read back and not used, and drop it from the store (coffees taken off the shop, the other
 * screen size).
 */
export function finishArt() {
  if (finished || !available()) return;
  finished = true;
  for (const { bitmap } of stored.values()) bitmap?.close();
  stored.clear();
  const stale = [...saved].filter((address) => !used.has(address));
  for (const address of stale) saved.delete(address);
  if (stale.length > 0) {
    void caches
      .open(NAME)
      .then((cache) => Promise.all(stale.map((address) => cache.delete(address))))
      .catch(() => {});
  }
  // Nothing new to save (all read back): already complete.
  if (worker) worker.postMessage({ go: true });
  else markSaved();
}

/*
 * The saver: pictures queue up while the visit loads and are written once it has (`go`), or
 * sooner if more than BUDGET bytes are waiting; one at a time, each freed once written.
 * Lossless WebP where the browser writes it exactly (checked once), PNG otherwise.
 */
const WORKER = `
const NAME = ${JSON.stringify(NAME)};
const BUDGET = 32 * 1024 * 1024;
const queue = [];
let go = false;
let busy = false;
let waiting = 0;
let type = null;
async function format() {
  if (type) return type;
  type = "image/png";
  try {
    const a = new OffscreenCanvas(8, 8).getContext("2d");
    const img = a.createImageData(8, 8);
    for (let i = 0; i < img.data.length; i++) img.data[i] = i % 4 === 3 ? 255 : (i * 73 + 11) % 256;
    a.putImageData(img, 0, 0);
    const blob = await a.canvas.convertToBlob({ type: "image/webp", quality: 1 });
    if (blob.type !== "image/webp") return type;
    const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const b = new OffscreenCanvas(8, 8).getContext("2d");
    b.drawImage(bitmap, 0, 0);
    bitmap.close();
    const want = a.getImageData(0, 0, 8, 8).data;
    const got = b.getImageData(0, 0, 8, 8).data;
    for (let i = 0; i < want.length; i++) if (want[i] !== got[i]) return type;
    type = "image/webp";
  } catch {}
  return type;
}
onmessage = (e) => {
  if (e.data.go) go = true;
  else {
    queue.push(e.data);
    waiting += e.data.bitmap.width * e.data.bitmap.height * 4;
  }
  if ((go || waiting > BUDGET) && !busy) run();
};
async function run() {
  busy = true;
  try {
    const cache = await caches.open(NAME);
    const as = await format();
    while (queue.length) {
      const { address, key, bitmap } = queue.shift();
      waiting -= bitmap.width * bitmap.height * 4;
      try {
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        canvas.getContext("2d").drawImage(bitmap, 0, 0);
        const blob = await canvas.convertToBlob({ type: as, quality: 1 });
        await cache.put(address, new Response(blob, {
          headers: { "content-type": blob.type, "x-art-key": key },
        }));
      } catch {}
      bitmap.close();
    }
    if (go) postMessage({ done: true });
  } catch {
    for (const { bitmap } of queue.splice(0)) bitmap.close();
    waiting = 0;
  }
  busy = false;
}
`;

function ensureWorker(): Worker | null {
  if (worker || workerFailed) return worker;
  try {
    const url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (e: MessageEvent<{ done?: boolean }>) => {
      if (e.data?.done) markSaved();
    };
    worker.onerror = () => {
      workerFailed = true;
      worker?.terminate();
      worker = null;
    };
    // Loading never finished properly (the 20-second limit): save anyway, a little later.
    window.setTimeout(() => worker?.postMessage({ go: true }), 30000);
  } catch {
    workerFailed = true;
    worker = null;
  }
  return worker;
}
