import { Run } from '../resources/RunState';
import type { StarMapScreen } from '../ui/StarMapScreen';
import type { SceneContext } from './SceneContext';

/** Draws the star map dimmed and non-interactive, as the backdrop of an overlay screen. */
export function drawMapBackdrop(ctx: SceneContext, map: StarMapScreen): void {
  const { renderer, world } = ctx;
  const { width, height } = renderer.getCanvasSize();
  renderer.clear('#00000f');
  map.draw(world, world.resource(Run), false);
  renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.65)', true);
}
