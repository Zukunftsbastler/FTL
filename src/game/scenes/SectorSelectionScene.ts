import { GameStateData } from '../../engine/GameState';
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
    const { renderer, input, router, systems } = this.ctx;
    systems.sectorMap.draw(renderer, input, (node, template) => {
      GameStateData.currentSectorNodeId = node.id;
      GameStateData.sectorNumber        = node.level;
      const { width, height } = renderer.getCanvasSize();
      systems.map.nextSectorWithTemplate(template, width, height);
      rollRandomPlanet();
      router.goTo('STAR_MAP');
    });
  }
}
