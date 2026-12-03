import { TILE_SIZE } from '../constants';
import { Boarder } from '../components/BoarderComponent';
import { Crew } from '../components/CrewComponent';
import { Pathfinding } from '../components/PathfindingComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { System } from '../components/SystemComponent';
import { ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { CrewSkills } from '../data/CrewTemplate';
import type { SystemType } from '../data/SystemType';

/** Systems that crew can man, and the skill that sets the size of the manning bonus. */
export const MANNED_STATIONS = {
  PILOTING: 'piloting',
  ENGINES:  'engineering',
  WEAPONS:  'gunnery',
} as const satisfies Partial<Record<SystemType, keyof CrewSkills>>;

export type MannedStation = keyof typeof MANNED_STATIONS;

/**
 * Skill level (0–2) of the crew member manning `station` on `shipEntity`, or null if the
 * station is not manned. As in the original:
 *   - a station is manned by crew of that ship standing idle in the system's room
 *     (crew on the way somewhere and boarders from the other ship do not man it);
 *   - an unpowered system cannot be manned;
 *   - one crew member mans a station; with several in the room the best skill counts.
 */
export function stationSkill(world: IWorld, shipEntity: Entity, station: MannedStation): number | null {
  const room = findStationRoom(world, shipEntity, station);
  if (room === null) return null;

  const skill = MANNED_STATIONS[station];
  let best: number | null = null;
  for (const entity of ownedBy(world, shipEntity, [Crew, Position])) {
    const crew = world.get(entity, Crew);
    const pos  = world.get(entity, Position);
    if (crew === undefined || pos === undefined || crew.health <= 0) continue;
    if (world.has(entity, Boarder)) continue;
    if ((world.get(entity, Pathfinding)?.path.length ?? 0) > 0) continue;
    if (pos.x < room.left || pos.x >= room.right || pos.y < room.top || pos.y >= room.bottom) continue;
    best = Math.max(best ?? 0, crew.skills[skill]);
  }
  return best;
}

/** Pixel bounds of the powered room holding `station`, or null if absent or unpowered. */
function findStationRoom(
  world: IWorld,
  shipEntity: Entity,
  station: MannedStation,
): { left: number; top: number; right: number; bottom: number } | null {
  for (const entity of ownedBy(world, shipEntity, [System, Room, Position])) {
    const sys  = world.get(entity, System);
    const room = world.get(entity, Room);
    const pos  = world.get(entity, Position);
    if (sys === undefined || room === undefined || pos === undefined || sys.type !== station) continue;
    if (sys.currentPower + sys.zoltanBonus <= 0) return null;
    return {
      left:   pos.x,
      top:    pos.y,
      right:  pos.x + room.width  * TILE_SIZE,
      bottom: pos.y + room.height * TILE_SIZE,
    };
  }
  return null;
}
