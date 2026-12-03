import { TILE_SIZE } from '../constants';
import { Door } from '../components/DoorComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { ownedBy } from './ShipQueries';
import { Pathfinder, type PathDoor, type PathRoom } from '../../utils/Pathfinder';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { GridCoord } from '../data/GridCoord';

/** Pixel position of a ship's grid tile (0, 0), derived from any of its rooms; null if it has none. */
export function shipOrigin(world: IWorld, shipEntity: Entity): { x: number; y: number } | null {
  for (const entity of ownedBy(world, shipEntity, [Room, Position])) {
    const pos  = world.get(entity, Position);
    const room = world.get(entity, Room);
    if (pos !== undefined && room !== undefined) {
      return { x: pos.x - room.x * TILE_SIZE, y: pos.y - room.y * TILE_SIZE };
    }
  }
  return null;
}

/** The grid tile under a pixel position, relative to a ship origin. */
export function tileAt(origin: { x: number; y: number }, px: number, py: number): GridCoord {
  return { x: Math.floor((px - origin.x) / TILE_SIZE), y: Math.floor((py - origin.y) / TILE_SIZE) };
}

/** A* over the ship as it is now (its Room and Door components). Null if it has no rooms. */
export function shipPathfinder(world: IWorld, shipEntity: Entity): Pathfinder | null {
  const origin = shipOrigin(world, shipEntity);
  if (origin === null) return null;

  const rooms: PathRoom[] = [];
  for (const entity of ownedBy(world, shipEntity, [Room])) {
    const room = world.get(entity, Room);
    if (room !== undefined) rooms.push(room);
  }
  const doors: PathDoor[] = [];
  for (const entity of ownedBy(world, shipEntity, [Door, Position])) {
    const door = world.get(entity, Door);
    const pos  = world.get(entity, Position);
    if (door === undefined || pos === undefined) continue;
    doors.push({
      x: Math.round((pos.x - origin.x) / TILE_SIZE),
      y: Math.round((pos.y - origin.y) / TILE_SIZE),
      vertical: door.isVertical,
      roomA: door.roomA,
      roomB: door.roomB,
    });
  }
  return new Pathfinder(rooms, doors);
}

/**
 * Tile-by-tile path for a crew member standing at pixel `from` on `shipEntity` to grid tile
 * `to` on the same ship; [] if already there, null if `to` is not reachable.
 */
export function findCrewPath(
  world: IWorld,
  shipEntity: Entity,
  from: { x: number; y: number },
  to: GridCoord,
): GridCoord[] | null {
  const origin     = shipOrigin(world, shipEntity);
  const pathfinder = shipPathfinder(world, shipEntity);
  if (origin === null || pathfinder === null) return null;
  const start = tileAt(origin, from.x, from.y);
  return pathfinder.findPath(start.x, start.y, to.x, to.y);
}
