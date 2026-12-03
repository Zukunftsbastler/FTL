import { GameOverScreen, type RunEnd } from '../ui/GameOverScreen';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/**
 * End of a run: the player ship or the whole crew is lost ('LOST'), or the flagship of the final
 * battle is destroyed ('WON'). The button returns to the hangar.
 */
export class GameOverScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: GameOverScreen;
  private readonly end: RunEnd;

  constructor(ctx: SceneContext, end: RunEnd) {
    this.ctx    = ctx;
    this.end    = end;
    this.screen = new GameOverScreen(ctx.renderer, ctx.input);
  }

  update(): void {
    // startNewRun clears the old world and run state when the next run is launched.
    if (this.screen.draw(this.end) === 'RESTART') this.ctx.router.goTo('HANGAR');
  }
}
