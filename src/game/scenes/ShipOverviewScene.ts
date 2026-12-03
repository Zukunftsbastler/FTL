import { equipFromCargo, unequipToCargo } from '../logic/ShipLoadout';
import { ShipOverviewScreen } from '../ui/ShipOverviewScreen';
import { drawMapBackdrop } from './MapBackdrop';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Ship Overview (state UPGRADE): systems, equipped weapons and cargo, over the dimmed map. */
export class ShipOverviewScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: ShipOverviewScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen = new ShipOverviewScreen(ctx.renderer, ctx.input);
  }

  update(): void {
    const { world, router, systems } = this.ctx;
    drawMapBackdrop(this.ctx);
    systems.tutorialTriggers.updateShipOverview(world);
    const action = this.screen.draw(world);
    if (action === null) return;
    switch (action.kind) {
      case 'EQUIP':   equipFromCargo(world, action.weaponId);     break;
      case 'UNEQUIP': unequipToCargo(world, action.weaponEntity); break;
      case 'BACK':    router.goTo('STAR_MAP');                    break;
    }
  }
}
