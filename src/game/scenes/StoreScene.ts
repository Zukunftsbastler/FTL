import { audioEngine } from '../../engine/audio/AudioEngine';
import {
  buyStoreItem, sellAugment, sellCargoWeapon, sellDroneSchematic, sellEquippedWeapon,
} from '../logic/StorePurchase';
import { Run } from '../resources/RunState';
import { StoreScreen } from '../ui/StoreScreen';
import { StoreGenerator } from '../world/StoreGenerator';
import { StarMapScreen } from '../ui/StarMapScreen';
import { drawMapBackdrop } from './MapBackdrop';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Store over the dimmed map. Supports buying resources/gear/crew/drones and selling at 50%. */
export class StoreScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: StoreScreen;
  private readonly backdrop: StarMapScreen;

  constructor(ctx: SceneContext) {
    this.ctx      = ctx;
    this.screen   = new StoreScreen(ctx.renderer, ctx.input);
    this.backdrop = new StarMapScreen(ctx.renderer, ctx.input);
  }

  enter(): void {
    const run = this.ctx.world.resource(Run);
    run.stats.storesVisited += 1;
    run.currentStore = StoreGenerator.generateStore(this.ctx.world, run.sectorNumber);
  }

  update(): void {
    const { world, router } = this.ctx;
    const run = world.resource(Run);
    drawMapBackdrop(this.ctx, this.backdrop);
    const action = run.currentStore === null ? { kind: 'LEAVE' as const } : this.screen.draw(world, run.currentStore);
    if (action === null) return;

    switch (action.kind) {
      case 'BUY':
        audioEngine.playSfx(buyStoreItem(world, action.itemId) ? 'ui_buy' : 'ui_error');
        break;
      case 'SELL_CARGO_WEAPON':
        audioEngine.playSfx(sellCargoWeapon(world, action.index) > 0 ? 'ui_buy' : 'ui_error');
        break;
      case 'SELL_EQUIPPED_WEAPON':
        audioEngine.playSfx(sellEquippedWeapon(world, action.weaponEntity) > 0 ? 'ui_buy' : 'ui_error');
        break;
      case 'SELL_DRONE':
        audioEngine.playSfx(sellDroneSchematic(world, action.index) > 0 ? 'ui_buy' : 'ui_error');
        break;
      case 'SELL_AUGMENT':
        audioEngine.playSfx(sellAugment(world, action.index) > 0 ? 'ui_buy' : 'ui_error');
        break;
      case 'LEAVE':
        audioEngine.playSfx('ui_click');
        run.currentStore = null;
        router.goTo('STAR_MAP');
        break;
    }
  }
}
