import { describe, expect, it } from 'vitest';
import { SvgRaster, type RasterBackend } from '../../src/engine/svg/SvgRaster.ts';
import { el, g, num, polyD, roundedD, svgDoc } from '../../src/engine/svg/Svg.ts';

/** Backend that decodes when the test says so, recording each request. */
class ManualBackend implements RasterBackend<string> {
  readonly requests: Array<{ svg: string; scale: number; done: (image: string | null) => void }> = [];
  rasterize(svg: string, _w: number, _h: number, scale: number, done: (image: string | null) => void): void {
    this.requests.push({ svg, scale, done });
  }
  finishAll(): void {
    for (const r of this.requests.splice(0)) r.done(`bitmap:${r.svg}@${r.scale}`);
  }
  failAll(): void {
    for (const r of this.requests.splice(0)) r.done(null);
  }
}

const pic = (svg: string) => () => ({ svg, width: 10, height: 20 });

describe('SvgRaster', () => {
  it('returns null until decoded, then the cached bitmap with its logical size', () => {
    const backend = new ManualBackend();
    const raster = new SvgRaster(backend, 2);
    expect(raster.get('a', pic('<svg/>'))).toBeNull();
    expect(raster.get('a', pic('<svg/>'))).toBeNull();
    expect(backend.requests).toHaveLength(1); // asked twice, decoded once
    backend.finishAll();
    expect(raster.get('a', pic('<svg/>'))).toEqual({ image: 'bitmap:<svg/>@2', width: 10, height: 20 });
  });

  it('builds a picture only the first time its key is seen', () => {
    const raster = new SvgRaster(new ManualBackend());
    let builds = 0;
    const build = () => { builds++; return { svg: 'x', width: 1, height: 1 }; };
    raster.get('k', build);
    raster.get('k', build);
    expect(builds).toBe(1);
  });

  it('preload resolves once every picture is decoded', async () => {
    const backend = new ManualBackend();
    const raster = new SvgRaster(backend);
    let done = false;
    const p = raster.preload([['a', pic('A')], ['b', pic('B')]]).then(() => { done = true; });
    await Promise.resolve();
    expect(done).toBe(false);
    backend.finishAll();
    await p;
    expect(done).toBe(true);
    expect(raster.size()).toBe(2);
  });

  it('a new scale drops the cache and ignores bitmaps decoded at the old scale', () => {
    const backend = new ManualBackend();
    const raster = new SvgRaster(backend, 1);
    raster.get('a', pic('A'));
    backend.finishAll();
    raster.get('b', pic('B')); // still decoding when the scale changes
    raster.setScale(2.2);
    expect(raster.getScale()).toBe(2.5); // rounded up to half steps
    backend.finishAll();                 // stale bitmap for 'b' arrives
    expect(raster.size()).toBe(0);
    expect(raster.get('a', pic('A'))).toBeNull();
    backend.finishAll();
    expect(raster.get('a', pic('A'))?.image).toBe('bitmap:A@2.5');
  });

  it('a picture that fails to decode is not retried and does not block preload', async () => {
    const backend = new ManualBackend();
    const raster = new SvgRaster(backend);
    const p = raster.preload([['bad', pic('<oops')]]);
    backend.failAll();
    await p;
    expect(raster.get('bad', pic('<oops'))).toBeNull();
    expect(backend.requests).toHaveLength(0);
  });

  it('drops the least recently used bitmap when full', () => {
    const backend = new ManualBackend();
    const raster = new SvgRaster(backend, 1, 2);
    raster.get('a', pic('A')); raster.get('b', pic('B'));
    backend.finishAll();
    raster.get('a', pic('A'));            // 'a' used again: 'b' is now the oldest
    raster.get('c', pic('C'));
    backend.finishAll();
    expect(raster.size()).toBe(2);
    expect(raster.get('a', pic('A'))).not.toBeNull();
    expect(raster.get('b', pic('B'))).toBeNull();
  });

  it('caps the scale', () => {
    const raster = new SvgRaster(new ManualBackend(), 9);
    expect(raster.getScale()).toBe(4);
  });
});

describe('Svg builders', () => {
  it('formats numbers with at most two decimals', () => {
    expect(num(1.23456)).toBe('1.23');
    expect(num(2)).toBe('2');
  });

  it('writes elements, escapes attributes and leaves out undefined ones', () => {
    expect(el('rect', { x: 1, y: undefined, title: 'a"b<c' })).toBe('<rect x="1" title="a&quot;b&lt;c"/>');
    expect(g({ opacity: 0.5 }, el('circle'))).toBe('<g opacity="0.5"><circle/></g>');
  });

  it('makes a standalone document with namespace and viewBox', () => {
    const doc = svgDoc(30, 40, '<rect/>');
    expect(doc).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(doc).toContain('viewBox="0 0 30 40"');
  });

  it('builds path data', () => {
    expect(polyD([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }])).toBe('M0 0L5 0L5 5Z');
    expect(polyD([{ x: 0, y: 0 }, { x: 5, y: 0 }], false)).toBe('M0 0L5 0');
    const rounded = roundedD([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], 2);
    expect(rounded.startsWith('M')).toBe(true);
    expect((rounded.match(/Q/g) ?? []).length).toBe(4);
  });
});
