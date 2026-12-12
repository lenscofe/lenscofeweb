/** Whether this browser can make a WebGL 2 context (the test context is released at once). */
export function webglAvailable() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Finish with a renderer for good: free its GPU objects and give its WebGL context back to the
 * browser (which allows only a few at a time). The visit's one renderer (shared-3d.ts) is the
 * only one using its context.
 */
export function releaseRenderer(renderer: {
  dispose(): void;
  forceContextLoss(): void;
  getContext(): WebGLRenderingContext | WebGL2RenderingContext;
}) {
  renderer.dispose();
  if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
}
