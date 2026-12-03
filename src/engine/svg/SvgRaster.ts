/**
 * Turns SVG markup into bitmaps for the canvas, once per picture.
 *
 * Art builders return markup strings (engine/svg/Svg.ts). Drawing markup needs an image
 * decode, which is asynchronous, so `get` starts it the first time a key is asked for and
 * returns null until the bitmap is ready (callers skip the picture for that frame or draw a
 * fallback). `preload` decodes a list ahead of time, so the first combat frame is complete.
 *
 * Bitmaps are rendered at `scale` device pixels per logical pixel; `setScale` (called on
 * window resize) drops every bitmap of a different scale so art stays sharp.
 * The browser backend uses `data:` URLs because the CSP allows `data:` images but not `blob:`.
 */

/** A picture as SVG markup and its size in logical pixels. */
export interface SvgPicture {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
}

/** A decoded picture: the bitmap and the logical size to draw it at. */
export interface RasterImage<I> {
  readonly image: I;
  readonly width: number;
  readonly height: number;
}

/**
 * Decodes markup into a bitmap of `width·scale × height·scale` pixels and calls `done` with it,
 * or with null if the markup cannot be decoded.
 */
export interface RasterBackend<I> {
  rasterize(svg: string, width: number, height: number, scale: number, done: (image: I | null) => void): void;
}

/** Largest bitmap scale; beyond this the memory cost outweighs the sharpness. */
const MAX_SCALE = 4;
/** Most bitmaps kept; the least recently used ones go first. */
const MAX_ENTRIES = 600;

export class SvgRaster<I> {
  private readonly backend: RasterBackend<I>;
  private scale: number;
  private readonly ready   = new Map<string, RasterImage<I>>();
  private readonly pending = new Map<string, Array<() => void>>();
  /** Keys whose markup failed to decode: never retried, so a broken picture costs one error. */
  private readonly failed  = new Set<string>();

  private readonly maxEntries: number;

  constructor(backend: RasterBackend<I>, scale = 2, maxEntries = MAX_ENTRIES) {
    this.backend    = backend;
    this.scale      = SvgRaster.normalise(scale);
    this.maxEntries = maxEntries;
  }

  /** Bitmap scale in use (device pixels per logical pixel). */
  getScale(): number {
    return this.scale;
  }

  /**
   * Sets the bitmap scale (device pixels per logical pixel, rounded up to half steps).
   * A different scale clears the cache: pictures are decoded again when next asked for.
   */
  setScale(scale: number): void {
    const s = SvgRaster.normalise(scale);
    if (s === this.scale) return;
    this.scale = s;
    this.ready.clear();
    this.pending.clear();
  }

  /**
   * The decoded picture for `key`, or null while it is still being decoded. `build` runs only
   * the first time a key is seen, so it may be costly; the key must name everything the
   * picture depends on (id, size, state).
   */
  get(key: string, build: () => SvgPicture): RasterImage<I> | null {
    const hit = this.ready.get(key);
    if (hit !== undefined) {
      // Move to the back: Map order is the eviction order.
      this.ready.delete(key);
      this.ready.set(key, hit);
      return hit;
    }
    if (!this.pending.has(key) && !this.failed.has(key)) this.start(key, build());
    return null;
  }

  /** Decodes every entry that is not cached yet; resolves when all are ready (or failed). */
  preload(entries: ReadonlyArray<readonly [string, () => SvgPicture]>): Promise<void> {
    return Promise.all(entries.map(([key, build]) => new Promise<void>((resolve) => {
      if (this.ready.has(key) || this.failed.has(key)) { resolve(); return; }
      const waiting = this.pending.get(key);
      if (waiting !== undefined) { waiting.push(resolve); return; }
      this.start(key, build(), resolve);
    }))).then(() => undefined);
  }

  /** Number of decoded pictures (for tests and diagnostics). */
  size(): number {
    return this.ready.size;
  }

  private start(key: string, pic: SvgPicture, onReady?: () => void): void {
    const waiting: Array<() => void> = onReady === undefined ? [] : [onReady];
    this.pending.set(key, waiting);
    const scale = this.scale;
    this.backend.rasterize(pic.svg, pic.width, pic.height, scale, (image) => {
      // A scale change while decoding makes this bitmap stale: drop it.
      if (this.pending.get(key) !== waiting || scale !== this.scale) return;
      this.pending.delete(key);
      if (image === null) this.failed.add(key);
      else this.ready.set(key, { image, width: pic.width, height: pic.height });
      while (this.ready.size > this.maxEntries) {
        const oldest = this.ready.keys().next().value;
        if (oldest === undefined) break;
        this.ready.delete(oldest);
      }
      for (const resolve of waiting) resolve();
    });
  }

  private static normalise(scale: number): number {
    const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
    return Math.min(MAX_SCALE, Math.ceil(s * 2) / 2);
  }
}

/** Browser backend: data-URL image → canvas. Without a DOM (unit tests) it never finishes. */
export const browserRasterBackend: RasterBackend<HTMLCanvasElement> = {
  rasterize(svg, width, height, scale, done) {
    if (typeof document === 'undefined' || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      const canvas  = document.createElement('canvas');
      canvas.width  = Math.max(1, Math.ceil(width * scale));
      canvas.height = Math.max(1, Math.ceil(height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx === null) { done(null); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      done(canvas);
    };
    img.onerror = () => {
      console.error('SvgRaster: picture failed to decode', svg.slice(0, 200));
      done(null);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  },
};

/** The game's shared rasterizer. Render code draws its results with `IRenderer.drawCanvas`. */
export const svgRaster = new SvgRaster<HTMLCanvasElement>(browserRasterBackend);
