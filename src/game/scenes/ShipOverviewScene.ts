import { drawMapBackdrop } from './MapBackdrop';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Ship Overview (state UPGRADE): systems, equipped weapons and cargo, over the dimmed map. */
export class ShipOverviewScene implements Scene {
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  update(): void {
    const { world, renderer, input, router, systems } = this.ctx;
    drawMapBackdrop(this.ctx);
    systems.tutorialTriggers.updateShipOverview(world);
    systems.upgrades.drawUpgradeScreen(world, renderer, input, () => { router.goTo('STAR_MAP'); });
  }
}
