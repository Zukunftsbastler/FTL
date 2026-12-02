import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Shown when the player ship or the whole crew is lost. Restart returns to the hangar. */
export class GameOverScene implements Scene {
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  update(): void {
    const { renderer, input, router, systems } = this.ctx;
    // startNewRun clears the old world and run state when the next run is launched.
    if (systems.victory.drawGameOver(renderer, input)) router.goTo('HANGAR');
  }
}
