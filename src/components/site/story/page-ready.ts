/*
 * Which pages' 3D is still getting ready, so the first visit's loading screen can wait for the
 * page under it (not only the shared 3D) before it opens onto it.
 */

let pending = 0;
let waiters: (() => void)[] = [];
/** A page's 3D has finished getting ready at least once this visit. */
let anySettled = false;

/** A page's 3D starts getting ready; call the returned function once it is (or it gives up). */
export function trackPage3D(): () => void {
  pending++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    anySettled = true;
    pending--;
    if (pending <= 0) {
      pending = 0;
      const list = waiters;
      waiters = [];
      for (const w of list) w();
    }
  };
}

/** Resolves when no page's 3D is still getting ready (or after `timeout` ms, whichever first). */
function whenNoneGettingReady(timeout: number): Promise<void> {
  if (pending <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const waiter = () => {
      clearTimeout(t);
      resolve();
    };
    const t = setTimeout(() => {
      waiters = waiters.filter((w) => w !== waiter);
      resolve();
    }, timeout);
    waiters.push(waiter);
  });
}

/** A page still streaming in shows a placeholder marked aria-busy (see the pages' Suspense). */
const pageStreaming = () => document.querySelector('#main [aria-busy="true"]') !== null;

/**
 * For the first visit's loading screen: resolves once the page under it has arrived, had a moment
 * to start its 3D (up to 300 ms; pages without 3D start none), and that 3D is ready. Never later
 * than `timeout` ms. Without the wait for the page, a slow phone could finish the shared 3D
 * before the page's content (and its 3D) even existed, and open onto a page still building.
 */
export async function whenPages3DReady(timeout: number): Promise<void> {
  const end = performance.now() + timeout;
  const left = () => Math.max(0, end - performance.now());
  // 1. The page's content has replaced its placeholder.
  await new Promise<void>((resolve) => {
    if (!pageStreaming()) return resolve();
    const finish = () => {
      observer.disconnect();
      clearTimeout(t);
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (!pageStreaming()) finish();
    });
    observer.observe(document.getElementById("main") ?? document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-busy"],
    });
    const t = setTimeout(finish, left());
  });
  // 2. Its 3D has started (its effects run, and it is near enough the screen to load).
  // (Not needed if a page's 3D already got ready while the shared 3D loaded.)
  const startBy = performance.now() + (anySettled ? 0 : Math.min(300, left()));
  while (pending <= 0 && performance.now() < startBy) {
    await new Promise((r) => setTimeout(r, 16));
  }
  // 3. And is ready.
  await whenNoneGettingReady(left());
}
