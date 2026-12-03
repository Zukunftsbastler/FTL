import { enterSector } from '../logic/StarMapNavigation';
import { Run } from '../resources/RunState';
import { SectorMapScreen } from '../ui/SectorMapScreen';
import { rollRandomPlanet } from '../world/RandomPlanet';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Sector tree shown at a sector exit; the chosen sector generates the next star map. */
export class SectorSelectionScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: SectorMapScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen = new SectorMapScreen(ctx.renderer, ctx.input);
  }

  update(): void {
    const { world, renderer, router } = this.ctx;
    const run    = world.resource(Run);
    const choice = this.screen.draw(run);
    if (choice === null) return;

    run.currentSectorNodeId = choice.node.id;
    run.sectorNumber        = choice.node.level;
    const { width, height } = renderer.getCanvasSize();
    enterSector(run, width, height, choice.template);
    rollRandomPlanet(run);
    router.goTo('STAR_MAP');
  }
}
