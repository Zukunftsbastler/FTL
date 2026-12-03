import { COLOR } from '../../engine/ui/Theme';
import { applyCombatReward } from '../logic/RewardApplier';
import { VictoryScreen } from '../ui/VictoryScreen';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Reward overlay on top of the frozen combat scene. Collecting jumps back to the map. */
export class VictoryScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: VictoryScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen = new VictoryScreen(ctx.renderer, ctx.input);
  }

  update(): void {
    const { world, renderer, router, systems } = this.ctx;
    renderer.clear(COLOR.backdrop);
    systems.render.update(world);

    const reward = systems.victory.getReward();
    if (reward === null) return;
    if (this.screen.draw(reward, systems.victory.wasCrewKill()) === 'COLLECT') {
      applyCombatReward(world, reward);
      systems.victory.destroyEnemyShip(world);
      systems.drones.recallPlayerDrones(world); // drones return on every jump
      router.goTo('STAR_MAP');
    }
  }
}
