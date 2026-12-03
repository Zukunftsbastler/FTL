import { GameOverScreen } from '../ui/GameOverScreen';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Shown when the player ship or the whole crew is lost. Restart returns to the hangar. */
export class GameOverScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: GameOverScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen = new GameOverScreen(ctx.renderer, ctx.input);
  }

  update(): void {
    // startNewRun clears the old world and run state when the next run is launched.
    if (this.screen.draw() === 'RESTART') this.ctx.router.goTo('HANGAR');
  }
}
