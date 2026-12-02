import { GameStateData } from '../../engine/GameState';
import { StoreGenerator } from '../world/StoreGenerator';
import { drawMapBackdrop } from './MapBackdrop';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Store over the dimmed map. Every visit rolls a fresh inventory. */
export class StoreScene implements Scene {
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  enter(): void {
    GameStateData.currentStore = StoreGenerator.generateStore(this.ctx.world, GameStateData.sectorNumber);
  }

  update(): void {
    const { world, renderer, input, router, systems } = this.ctx;
    drawMapBackdrop(this.ctx);
    systems.upgrades.drawStoreScreen(
      world, renderer, input,
      () => { GameStateData.currentStore = null; router.goTo('STAR_MAP'); },
      () => { router.goTo('UPGRADE'); },
    );
  }
}
