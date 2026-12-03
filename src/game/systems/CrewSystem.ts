import { roomAtPoint } from '../logic/ShipRooms';
import { Time } from '../../engine/Time';
import { getRaceStats } from '../logic/CrewStats';
import { Crew } from '../components/CrewComponent';
import { Oxygen } from '../components/OxygenComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import type { IWorld } from '../../engine/IWorld';

/** O2 level below which crew begin taking suffocation damage. */
const SUFFOCATION_THRESHOLD = 5;

/** Health lost per second while in a room below the suffocation threshold. */
const SUFFOCATION_RATE = 1;

/** Health lost per second while in a room that is on fire. */
const FIRE_DAMAGE_RATE = 1.5;

/**
 * Applies suffocation damage to crew members standing in low-oxygen rooms,
 * and destroys any crew whose health reaches zero.
 */
export class CrewSystem {
  update(world: IWorld): void {
    const dt = Time.deltaTime;

    const crewEntities = world.query([Crew, Position]);
    const toDestroy: number[] = [];

    for (const entity of crewEntities) {
      const crew = world.get(entity, Crew);
      const pos  = world.get(entity, Position);
      if (crew === undefined || pos === undefined) continue;

      const roomEntity = roomAtPoint(world, pos.x, pos.y);
      const roomComp   = roomEntity === null ? undefined : world.get(roomEntity, Room);
      const oxygen     = roomEntity === null ? undefined : world.get(roomEntity, Oxygen);
      if (roomComp === undefined || oxygen === undefined) continue;
      const room = { o2: oxygen.level, hasFire: roomComp.hasFire };

      // ── Suffocation (low O2) ──────────────────────────────────────────────
      if (room.o2 < SUFFOCATION_THRESHOLD) {
        // Racial suffocationMultiplier: 0.0 = immune (Lanius), 0.5 = reduced (Crystal).
        const suffMult = getRaceStats(crew.race).suffocationMultiplier;
        crew.health -= SUFFOCATION_RATE * suffMult * dt;
      }

      // ── Fire damage ───────────────────────────────────────────────────────
      // Racial fireDamageMultiplier: 0.0 = immune (Rockman).
      if (room.hasFire) {
        crew.health -= FIRE_DAMAGE_RATE * getRaceStats(crew.race).fireDamageMultiplier * dt;
      }

      if (crew.health <= 0) {
        toDestroy.push(entity);
      }
    }

    for (const entity of toDestroy) {
      world.destroyEntity(entity);
    }
  }
}
