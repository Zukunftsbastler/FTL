import { Run } from '../resources/RunState';
import { rollRandomPlanet } from '../world/RandomPlanet';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Sector tree shown at a sector exit; the chosen sector generates the next star map. */
export class SectorSelectionScene implements Scene {
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  update(): void {
    const { world, renderer, input, router, systems } = this.ctx;
    systems.sectorMap.draw(world, renderer, input, (node, template) => {
      const run = world.resource(Run);
      run.currentSectorNodeId = node.id;
      run.sectorNumber        = node.level;
      const { width, height } = renderer.getCanvasSize();
      systems.map.nextSectorWithTemplate(run, template, width, height);
      rollRandomPlanet(run);
      router.goTo('STAR_MAP');
    });
  }
}
