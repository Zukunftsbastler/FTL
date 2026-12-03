import { TILE_SIZE } from '../constants';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** True if pixel (x, y) lies inside the room. */
export function roomContains(world: IWorld, roomEntity: Entity, x: number, y: number): boolean {
  const pos  = world.get(roomEntity, Position);
  const room = world.get(roomEntity, Room);
  return pos !== undefined && room !== undefined
    && x >= pos.x && x < pos.x + room.width * TILE_SIZE && y >= pos.y && y < pos.y + room.height * TILE_SIZE;
}

/** The room of a ship that contains pixel (x, y), or null if the point lies outside its rooms. */
export function roomAt(world: IWorld, shipEntity: Entity, x: number, y: number): Entity | null {
  return ownedBy(world, shipEntity, [Room, Position]).find((e) => roomContains(world, e, x, y)) ?? null;
}

/** The room of any ship that contains pixel (x, y) (ships never overlap), or null. */
export function roomAtPoint(world: IWorld, x: number, y: number): Entity | null {
  return world.query([Room, Position]).find((e) => roomContains(world, e, x, y)) ?? null;
}

/** Pixel centres of every tile of a room, row by row. */
export function roomTileCentres(world: IWorld, roomEntity: Entity): Array<{ x: number; y: number }> {
  const pos  = world.get(roomEntity, Position);
  const room = world.get(roomEntity, Room);
  if (pos === undefined || room === undefined) return [];
  const tiles: Array<{ x: number; y: number }> = [];
  for (let ty = 0; ty < room.height; ty++) {
    for (let tx = 0; tx < room.width; tx++) {
      tiles.push({ x: pos.x + (tx + 0.5) * TILE_SIZE, y: pos.y + (ty + 0.5) * TILE_SIZE });
    }
  }
  return tiles;
}
