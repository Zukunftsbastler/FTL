/**
 * Minimal SVG markup builders. Pure string functions (no DOM), so art builders stay testable
 * in Node; engine/svg/SvgRaster turns the markup into a canvas for drawing.
 */

/** Attribute values; undefined attributes are left out. */
export type SvgAttrs = Readonly<Record<string, string | number | undefined>>;

/** A point in SVG user units. */
export interface Pt {
  readonly x: number;
  readonly y: number;
}

/** Number formatted for markup: at most two decimals, no trailing zeros. */
export function num(v: number): string {
  return String(Math.round(v * 100) / 100);
}

function escapeAttr(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** One element: `el('rect', { x: 1, y: 2 })` → `<rect x="1" y="2"/>`. */
export function el(tag: string, attrs: SvgAttrs = {}, ...children: string[]): string {
  const a = Object.entries(attrs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ` ${k}="${escapeAttr(typeof v === 'number' ? num(v) : String(v))}"`)
    .join('');
  return children.length === 0 ? `<${tag}${a}/>` : `<${tag}${a}>${children.join('')}</${tag}>`;
}

/** Group with optional attributes (transform, opacity …). */
export function g(attrs: SvgAttrs, ...children: string[]): string {
  return el('g', attrs, ...children);
}

/** A complete standalone SVG document of the given size in user units. */
export function svgDoc(width: number, height: number, ...children: string[]): string {
  return el('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    width, height, viewBox: `0 0 ${num(width)} ${num(height)}`,
  }, ...children);
}

/** Path data through the points (straight segments). */
export function polyD(points: readonly Pt[], closed = true): string {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  return `M${num(first.x)} ${num(first.y)}` + rest.map((p) => `L${num(p.x)} ${num(p.y)}`).join('') + (closed ? 'Z' : '');
}

/**
 * Closed path through the points with rounded corners: each corner is replaced by a quadratic
 * curve that starts and ends `radius` before and after it (less on short edges).
 */
export function roundedD(points: readonly Pt[], radius: number): string {
  const n = points.length;
  if (n < 3) return polyD(points);
  const cut = (a: Pt, b: Pt, r: number): Pt => {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const t = Math.min(r, len / 2) / len;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const cur  = points[i];
    const next = points[(i + 1) % n];
    const a = cut(cur, prev, radius);
    const b = cut(cur, next, radius);
    d += (i === 0 ? `M${num(a.x)} ${num(a.y)}` : `L${num(a.x)} ${num(a.y)}`) + `Q${num(cur.x)} ${num(cur.y)} ${num(b.x)} ${num(b.y)}`;
  }
  return d + 'Z';
}

/** Linear gradient definition (vertical by default); stops as [offset 0–1, colour, opacity?]. */
export function linearGradient(
  id: string, stops: ReadonlyArray<readonly [number, string, number?]>,
  dir: { x1: number; y1: number; x2: number; y2: number } = { x1: 0, y1: 0, x2: 0, y2: 1 },
): string {
  return el('linearGradient', { id, ...dir },
    ...stops.map(([o, c, op]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': op })));
}

/** Radial gradient definition centred in the shape; stops as for linearGradient. */
export function radialGradient(id: string, stops: ReadonlyArray<readonly [number, string, number?]>): string {
  return el('radialGradient', { id },
    ...stops.map(([o, c, op]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': op })));
}
