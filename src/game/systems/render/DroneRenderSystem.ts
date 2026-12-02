import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { DroneComponent } from '../../components/DroneComponent';
import type { PositionComponent } from '../../components/PositionComponent';

/** Half-size of the drone diamond, pixels. */
const DRONE_SIZE = 8;

const DRONE_ICON: Record<DroneComponent['droneType'], string> = {
  EXTERNAL_COMBAT:  'C',
  EXTERNAL_DEFENSE: 'D',
  INTERNAL_SUPPORT: 'R', // repair
  INTERNAL_COMBAT:  'A', // anti-personnel
  BOARDING:         'B',
};

/** Drones as diamonds: cyan for the player, orange for the enemy, type letter inside. */
export class DroneRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const entity of world.query(['Drone', 'Position'])) {
      const drone = world.getComponent<DroneComponent>(entity, 'Drone');
      const pos   = world.getComponent<PositionComponent>(entity, 'Position');
      if (drone === undefined || pos === undefined) continue;

      const color = drone.ownerFaction === 'PLAYER' ? '#00ffee' : '#ff8800';
      const S = DRONE_SIZE;
      const pts = [
        { x: pos.x,     y: pos.y - S },
        { x: pos.x + S, y: pos.y     },
        { x: pos.x,     y: pos.y + S },
        { x: pos.x - S, y: pos.y     },
      ];
      this.renderer.drawPolygon(pts, color, true);
      this.renderer.drawPolygon(pts, '#ffffff', false, 1);
      this.renderer.drawText(DRONE_ICON[drone.droneType], pos.x, pos.y + 4, '9px monospace', '#000000', 'center');
    }
  }
}
