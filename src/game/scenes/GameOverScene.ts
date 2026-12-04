import { audioEngine } from '../../engine/audio/AudioEngine';
import { finalizeRun, type RunEndSummary } from '../meta/RunSummary';
import { GameOverScreen, type RunEnd } from '../ui/GameOverScreen';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/**
 * End of a run: finalizes run stats/score/unlocks into MetaProfile once on enter,
 * clears the permadeath save, and returns to the hangar on click.
 */
export class GameOverScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: GameOverScreen;
  private readonly end: RunEnd;
  private summary: RunEndSummary | null = null;

  constructor(ctx: SceneContext, end: RunEnd) {
    this.ctx    = ctx;
    this.end    = end;
    this.screen = new GameOverScreen(ctx.renderer, ctx.input);
  }

  enter(): void {
    audioEngine.setMusicMode('EXPLORE');
    audioEngine.playSfx(this.end === 'WON' ? 'victory' : 'defeat');
    this.summary = finalizeRun(this.ctx.world, this.end === 'WON');
  }

  update(): void {
    if (this.screen.draw(this.end, this.summary) === 'RESTART') {
      this.summary = null;
      this.ctx.router.goTo('HANGAR');
    }
  }
}
