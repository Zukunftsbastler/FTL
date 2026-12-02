import type { SceneContext } from './SceneContext';

const NO_MAP_ACTIONS = { onCombat: () => {}, onEvent: () => {}, onStore: () => {}, onExit: () => {} };

/** Draws the star map dimmed and non-interactive, as the backdrop of an overlay screen. */
export function drawMapBackdrop(ctx: SceneContext): void {
  const { renderer, input, world, systems } = ctx;
  const { width, height } = renderer.getCanvasSize();
  renderer.clear('#00000f');
  systems.map.drawStarMap(renderer, input, world, NO_MAP_ACTIONS, { interactive: false });
  renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.65)', true);
}
