/**
 * Copies what a WebGL canvas shows into a plain 2D canvas and releases the WebGL context.
 *
 * Browsers keep only about 16 live WebGL contexts and drop the oldest when a new one is created;
 * the dropped canvas goes blank (ships, planets or backgrounds disappear). A generator that
 * renders an image once must therefore never keep its context alive.
 */
export function snapshotAndRelease(glCanvas: HTMLCanvasElement, gl: WebGL2RenderingContext): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width  = glCanvas.width;
  out.height = glCanvas.height;
  out.getContext('2d')?.drawImage(glCanvas, 0, 0);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return out;
}
