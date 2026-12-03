import { drawSvg } from '../../engine/svg/DrawSvg';
import { buildSystemIcon } from './SystemIconArt';
import { BREACH_SIZE, FLAME_H, FLAME_W, buildBreachArt, buildFlameArt, type FlameFrame } from './HazardArt';
import type { IRenderer } from '../../engine/IRenderer';
import type { SystemType } from '../data/SystemType';

/**
 * Small pictures render code draws often, each through the shared rasterizer with a key
 * that names everything the picture depends on.
 */

/** A system icon of `size` px in one colour, top-left at (x, y). */
export function drawSystemIcon(renderer: IRenderer, type: SystemType, color: string, x: number, y: number, size: number): void {
  drawSvg(renderer, `icon:${type}:${color}:${size}`, () => ({ svg: buildSystemIcon(type, color, size), width: size, height: size }), x, y);
}

/** A flame standing on (x, y) (bottom centre). */
export function drawFlame(renderer: IRenderer, frame: FlameFrame, x: number, y: number): void {
  drawSvg(renderer, `flame:${frame}`, () => ({ svg: buildFlameArt(frame), width: FLAME_W, height: FLAME_H }), x - FLAME_W / 2, y - FLAME_H);
}

/** A hull breach centred on (x, y). */
export function drawBreach(renderer: IRenderer, x: number, y: number): void {
  drawSvg(renderer, 'breach', () => ({ svg: buildBreachArt(), width: BREACH_SIZE, height: BREACH_SIZE }), x - BREACH_SIZE / 2, y - BREACH_SIZE / 2);
}
