import { equipFromCargo, unequipToCargo } from '../logic/ShipLoadout';
import { upgradeReactor, upgradeSystem } from '../logic/ShipUpgrades';
import { ShipOverviewScreen } from '../ui/ShipOverviewScreen';
import { StarMapScreen } from '../ui/StarMapScreen';
import { drawMapBackdrop } from './MapBackdrop';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Ship Overview (state UPGRADE): upgrades, equipped weapons and cargo, over the dimmed map. */
export class ShipOverviewScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: ShipOverviewScreen;
  private readonly backdrop: StarMapScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen   = new ShipOverviewScreen(ctx.renderer, ctx.input);
    this.backdrop = new StarMapScreen(ctx.renderer, ctx.input);
  }

  update(): void {
    const { world, router, systems } = this.ctx;
    drawMapBackdrop(this.ctx, this.backdrop);
    systems.tutorialTriggers.updateShipOverview(world);
    const action = this.screen.draw(world);
    if (action === null) return;
    switch (action.kind) {
      case 'UPGRADE_SYSTEM':  upgradeSystem(world, action.systemEntity); break;
      case 'UPGRADE_REACTOR': upgradeReactor(world);                     break;
      case 'EQUIP':   equipFromCargo(world, action.weaponId);     break;
      case 'UNEQUIP': unequipToCargo(world, action.weaponEntity); break;
      case 'BACK':    router.goTo('STAR_MAP');                    break;
    }
  }
}
