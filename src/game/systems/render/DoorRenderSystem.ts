import { TILE_SIZE } from '../../constants';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { DoorComponent } from '../../components/DoorComponent';
import type { PositionComponent } from '../../components/PositionComponent';

const DOOR_THICK    = 8;
const DOOR_HALF     = Math.floor(DOOR_THICK / 2);
/** Length of each of the two retracted stubs of an open door (20 % of a tile). */
const DOOR_STUB_LEN = Math.round(TILE_SIZE * 0.2);
const DOOR_FILL     = '#8899A6';
const DOOR_BORDER   = '#4a5a6a';

/**
 * Doors: a closed door is a solid bar across the wall, an open door shows two short stubs.
 * Door positions sit on the wall line (see DoorSystem).
 */
export class DoorRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const entity of world.query(['Door', 'Position'])) {
      const pos  = world.getComponent<PositionComponent>(entity, 'Position');
      const door = world.getComponent<DoorComponent>(entity, 'Door');
      if (pos === undefined || door === undefined) continue;

      if (door.isVertical) {
        // Wall along x = pos.x, door spans pos.y → pos.y + TILE_SIZE.
        const x = pos.x - DOOR_HALF;
        if (!door.isOpen) {
          this.bar(x, pos.y, DOOR_THICK, TILE_SIZE);
        } else {
          this.bar(x, pos.y, DOOR_THICK, DOOR_STUB_LEN);
          this.bar(x, pos.y + TILE_SIZE - DOOR_STUB_LEN, DOOR_THICK, DOOR_STUB_LEN);
        }
      } else {
        // Wall along y = pos.y, door spans pos.x → pos.x + TILE_SIZE.
        const y = pos.y - DOOR_HALF;
        if (!door.isOpen) {
          this.bar(pos.x, y, TILE_SIZE, DOOR_THICK);
        } else {
          this.bar(pos.x, y, DOOR_STUB_LEN, DOOR_THICK);
          this.bar(pos.x + TILE_SIZE - DOOR_STUB_LEN, y, DOOR_STUB_LEN, DOOR_THICK);
        }
      }
    }
  }

  private bar(x: number, y: number, w: number, h: number): void {
    this.renderer.drawRect(x, y, w, h, DOOR_FILL, true);
    this.renderer.drawRect(x, y, w, h, DOOR_BORDER, false);
  }
}
