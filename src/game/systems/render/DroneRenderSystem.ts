import { COLOR, font } from '../../../engine/ui/Theme';
import { drawDrone } from '../../art/ArtSprites';
import { Drone, type DroneComponent } from '../../components/DroneComponent';
import { Position } from '../../components/PositionComponent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Half-size of the stand-in diamond, pixels. */
const DRONE_SIZE = 8;

const DRONE_ICON: Record<DroneComponent['droneType'], string> = {
  EXTERNAL_COMBAT:  'C',
  EXTERNAL_DEFENSE: 'D',
  INTERNAL_SUPPORT: 'R', // repair
  INTERNAL_COMBAT:  'A', // anti-personnel
  BOARDING:         'B',
};

/**
 * Drones as small machines (art/DroneArt) in their faction's colours, facing the other ship.
 * Until a picture has decoded, a diamond with the type letter stands in for it.
 */
export class DroneRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const entity of world.query([Drone, Position])) {
      const drone = world.get(entity, Drone);
      const pos   = world.get(entity, Position);
      if (drone === undefined || pos === undefined) continue;

      const angle = drone.ownerFaction === 'PLAYER' ? 0 : Math.PI;
      const mark: 1 | 2 = drone.droneId.endsWith('_2') ? 2 : 1;
      if (drawDrone(this.renderer, drone.droneType, drone.ownerFaction, pos.x, pos.y, angle, mark)) continue;

      const color = drone.ownerFaction === 'PLAYER' ? COLOR.accent : COLOR.enemy;
      const S = DRONE_SIZE;
      const pts = [
        { x: pos.x,     y: pos.y - S },
        { x: pos.x + S, y: pos.y     },
        { x: pos.x,     y: pos.y + S },
        { x: pos.x - S, y: pos.y     },
      ];
      this.renderer.drawPolygon(pts, color, true);
      this.renderer.drawPolygon(pts, COLOR.text, false, 1);
      this.renderer.drawText(DRONE_ICON[drone.droneType], pos.x, pos.y + 4, font('xs', 'bold'), COLOR.textOnAccent, 'center');
    }
  }
}
