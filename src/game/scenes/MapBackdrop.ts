import { COLOR } from '../../engine/ui/Theme';
import { Run } from '../resources/RunState';
import type { StarMapScreen } from '../ui/StarMapScreen';
import type { SceneContext } from './SceneContext';

/** Draws the star map dimmed and non-interactive, as the backdrop of an overlay screen. */
export function drawMapBackdrop(ctx: SceneContext, map: StarMapScreen): void {
  const { renderer, world } = ctx;
  const { width, height } = renderer.getCanvasSize();
  renderer.clear(COLOR.backdrop);
  map.draw(world, world.resource(Run), false);
  renderer.drawRect(0, 0, width, height, COLOR.scrimStrong, true);
}
