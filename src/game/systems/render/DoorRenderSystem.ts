import { TILE_SIZE } from '../../constants';
import { ROOM } from '../../art/ArtPalette';
import { Door, type DoorComponent } from '../../components/DoorComponent';
import { Position } from '../../components/PositionComponent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Thickness of a door leaf and of its frame posts. */
const LEAF_THICK = 6;
const POST_THICK = 4;
/** The frame posts sit this far in from the tile corners; the leaf spans between them. */
const INSET = 8;
/** Length of each retracted half of an open door. */
const OPEN_STUB = 6;
/** Airlocks (doors to space) carry a red warning stripe. */
const AIRLOCK_STRIPE = '#c8352a';

/**
 * Doors on the wall line between two tiles (see DoorSystem): two dark frame posts, and between
 * them an amber leaf when closed or two short retracted halves when open.
 */
export class DoorRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const entity of world.query([Door, Position])) {
      const pos  = world.get(entity, Position);
      const door = world.get(entity, Door);
      if (pos === undefined || door === undefined) continue;
      this.drawDoor(pos.x, pos.y, door);
    }
  }

  /**
   * Draws in a local frame where the door runs along +u from (x, y): for a vertical door u is
   * down, for a horizontal one u is right.
   */
  private drawDoor(x: number, y: number, door: DoorComponent): void {
    const along = (u: number, len: number, thick: number, color: string): void => {
      if (door.isVertical) this.renderer.drawRect(x - thick / 2, y + u, thick, len, color, true);
      else                 this.renderer.drawRect(x + u, y - thick / 2, len, thick, color, true);
    };
    const airlock = door.roomA === 'SPACE' || door.roomB === 'SPACE';
    const span = TILE_SIZE - INSET * 2;

    // Frame posts at both ends.
    along(INSET - 3, 3, POST_THICK + 4, ROOM.wall);
    along(TILE_SIZE - INSET, 3, POST_THICK + 4, ROOM.wall);

    if (door.isOpen) {
      along(INSET, OPEN_STUB, LEAF_THICK + 2, ROOM.doorEdge);
      along(INSET + 1, OPEN_STUB - 2, LEAF_THICK, ROOM.door);
      along(TILE_SIZE - INSET - OPEN_STUB, OPEN_STUB, LEAF_THICK + 2, ROOM.doorEdge);
      along(TILE_SIZE - INSET - OPEN_STUB + 1, OPEN_STUB - 2, LEAF_THICK, ROOM.door);
      return;
    }
    along(INSET, span, LEAF_THICK + 2, ROOM.doorEdge);
    along(INSET + 1, span - 2, LEAF_THICK, ROOM.door);
    // Seam where the two halves meet.
    along(TILE_SIZE / 2 - 0.5, 1, LEAF_THICK, ROOM.doorEdge);
    if (airlock) {
      along(INSET + 4, span / 2 - 7, 2, AIRLOCK_STRIPE);
      along(TILE_SIZE / 2 + 3, span / 2 - 7, 2, AIRLOCK_STRIPE);
    }
  }
}
