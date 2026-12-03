import { TILE_SIZE } from '../constants';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** The room of a ship that contains pixel (x, y), or null if the point lies outside its rooms. */
export function roomAt(world: IWorld, shipEntity: Entity, x: number, y: number): Entity | null {
  for (const roomEntity of ownedBy(world, shipEntity, [Room, Position])) {
    const pos  = world.get(roomEntity, Position);
    const room = world.get(roomEntity, Room);
    if (pos === undefined || room === undefined) continue;
    if (x >= pos.x && x < pos.x + room.width * TILE_SIZE && y >= pos.y && y < pos.y + room.height * TILE_SIZE) {
      return roomEntity;
    }
  }
  return null;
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
