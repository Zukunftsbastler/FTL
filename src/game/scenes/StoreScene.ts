import { buyStoreItem } from '../logic/StorePurchase';
import { Run } from '../resources/RunState';
import { StoreScreen } from '../ui/StoreScreen';
import { StoreGenerator } from '../world/StoreGenerator';
import { StarMapScreen } from '../ui/StarMapScreen';
import { drawMapBackdrop } from './MapBackdrop';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Store over the dimmed map. Every visit rolls a fresh inventory. */
export class StoreScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: StoreScreen;
  private readonly backdrop: StarMapScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen   = new StoreScreen(ctx.renderer, ctx.input);
    this.backdrop = new StarMapScreen(ctx.renderer, ctx.input);
  }

  enter(): void {
    const run = this.ctx.world.resource(Run);
    run.currentStore = StoreGenerator.generateStore(this.ctx.world, run.sectorNumber);
  }

  update(): void {
    const { world, router } = this.ctx;
    const run = world.resource(Run);
    drawMapBackdrop(this.ctx, this.backdrop);
    const action = run.currentStore === null ? { kind: 'LEAVE' as const } : this.screen.draw(world, run.currentStore);
    if (action === null) return;
    if (action.kind === 'BUY') {
      buyStoreItem(world, action.itemId);
    } else {
      run.currentStore = null;
      router.goTo('STAR_MAP');
    }
  }
}
