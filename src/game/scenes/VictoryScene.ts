import { applyCombatReward } from '../logic/RewardApplier';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Reward overlay on top of the frozen combat scene. Collecting jumps back to the map. */
export class VictoryScene implements Scene {
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  update(): void {
    const { world, renderer, input, router, systems } = this.ctx;
    renderer.clear('#000000');
    systems.render.update(world);
    systems.victory.drawVictory(renderer, input, () => {
      const reward = systems.victory.getReward();
      if (reward === null) return;
      applyCombatReward(world, reward);
      systems.victory.destroyEnemyShip(world);
      systems.drones.recallPlayerDrones(world); // drones return on every jump
      router.goTo('STAR_MAP');
    });
  }
}
