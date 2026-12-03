/**
 * Decides when a size-dependent image (e.g. a generated background) should be rebuilt: at once
 * the first time, then only after the canvas size has stayed the same for `stableFrames`
 * frames. While a window is being dragged, callers keep drawing the old image, stretched.
 */
export class ResizeSettle {
  private builtW = -1;
  private builtH = -1;
  private seenW  = -1;
  private seenH  = -1;
  private stable = 0;

  constructor(private readonly stableFrames: number = 12) {}

  /** Call once per frame with the current size. True when the image should be rebuilt now. */
  shouldRebuild(width: number, height: number): boolean {
    if (this.builtW < 0) return this.markBuilt(width, height);
    if (width !== this.seenW || height !== this.seenH) {
      this.seenW = width; this.seenH = height; this.stable = 0;
      return false;
    }
    if (width === this.builtW && height === this.builtH) return false;
    this.stable += 1;
    return this.stable >= this.stableFrames ? this.markBuilt(width, height) : false;
  }

  private markBuilt(width: number, height: number): true {
    this.builtW = this.seenW = width;
    this.builtH = this.seenH = height;
    this.stable = 0;
    return true;
  }
}
