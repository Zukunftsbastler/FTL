import { TILE_SIZE } from '../../constants';
import { drawSvg } from '../../../engine/svg/DrawSvg';
import { ROOM } from '../../art/ArtPalette';
import { hullSpecOf } from '../../art/HullStyle';
import { buildShipArt, shipArtKey, type ShipArtResult } from '../../art/ShipArt';
import { Faction } from '../../components/FactionComponent';
import { Position } from '../../components/PositionComponent';
import { Room, type RoomComponent } from '../../components/RoomComponent';
import { Ship } from '../../components/ShipComponent';
import { ownedBy } from '../../logic/ShipQueries';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Ship pictures kept built; a run sees a handful of layouts. */
const MAX_CACHED_SHIPS = 24;

/**
 * Ship bodies with their room floors (art/ShipArt, one SVG picture per layout and hull style).
 * Rooms keep their grid positions; the picture is placed so its grid sits on them. While a
 * picture is still decoding, plain floors stand in for it.
 */
export class HullRenderSystem {
  private readonly renderer: IRenderer;
  private readonly arts = new Map<string, ShipArtResult>();

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const shipEntity of world.query([Ship, Faction])) {
      const ship    = world.get(shipEntity, Ship);
      const faction = world.get(shipEntity, Faction);
      if (ship === undefined || faction === undefined) continue;

      const rooms: Array<{ room: RoomComponent; x: number; y: number }> = [];
      let originX = Infinity, originY = Infinity;
      for (const e of ownedBy(world, shipEntity, [Room, Position])) {
        const room = world.get(e, Room);
        const pos  = world.get(e, Position);
        if (room === undefined || pos === undefined) continue;
        rooms.push({ room, x: pos.x, y: pos.y });
        originX = Math.min(originX, pos.x - room.x * TILE_SIZE);
        originY = Math.min(originY, pos.y - room.y * TILE_SIZE);
      }
      if (rooms.length === 0) continue;

      const layout = rooms.map((r) => r.room);
      const spec   = hullSpecOf(ship.id, faction.id);
      const key    = shipArtKey(layout, spec);
      const art    = this.art(key, () => buildShipArt(layout, spec));
      const drawn  = drawSvg(this.renderer, key, () => art, originX - art.originX, originY - art.originY);
      if (!drawn) {
        for (const r of rooms) {
          this.renderer.drawRect(r.x, r.y, r.room.width * TILE_SIZE, r.room.height * TILE_SIZE, ROOM.floor, true);
        }
      }
    }
  }

  private art(key: string, build: () => ShipArtResult): ShipArtResult {
    let art = this.arts.get(key);
    if (art === undefined) {
      if (this.arts.size >= MAX_CACHED_SHIPS) this.arts.clear();
      art = build();
      this.arts.set(key, art);
    }
    return art;
  }
}
