import { svgRaster, type SvgPicture } from './SvgRaster';
import type { IRenderer } from '../IRenderer';

/**
 * Draws an SVG picture through the shared rasterizer: decoded once per `key`, then blitted.
 * Draws nothing (and returns false) while the picture is still decoding.
 * Without width/height it is drawn at the picture's own logical size.
 */
export function drawSvg(
  renderer: IRenderer, key: string, build: () => SvgPicture,
  x: number, y: number, width?: number, height?: number,
): boolean {
  const pic = svgRaster.get(key, build);
  if (pic === null) return false;
  renderer.drawCanvas(pic.image, x, y, width ?? pic.width, height ?? pic.height);
  return true;
}
