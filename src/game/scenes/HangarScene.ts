import { startNewRun } from '../logic/RunSetup';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Main menu: ship and difficulty selection. LAUNCH starts a new run. */
export class HangarScene implements Scene {
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  update(): void {
    const { world, renderer, input, router, systems } = this.ctx;
    renderer.clear('#000814');
    systems.hangar.draw(world, renderer, input, (shipId) => {
      router.goTo(startNewRun(world, systems, shipId, renderer.getCanvasSize()));
    });
  }
}
