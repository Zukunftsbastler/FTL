import { roomAt } from '../logic/ShipRooms';
import { isSubsystem } from '../logic/SystemPower';
import { deallocatePower } from '../logic/PowerMath';
import { Boarder } from '../components/BoarderComponent';
import { Crew } from '../components/CrewComponent';
import { Reactor } from '../components/ReactorComponent';
import { Owner } from '../components/OwnerComponent';
import { Position } from '../components/PositionComponent';
import { System } from '../components/SystemComponent';
import type { IWorld } from '../../engine/IWorld';

/**
 * Manages the Zoltan passive power ability.
 *
 * Each frame:
 *   1. Reset zoltanBonus to 0 on every system across all ships.
 *   2. For each Zoltan crew member, locate the room they currently occupy.
 *   3. If that room hosts a system, add +1 to system.zoltanBonus. As in the original:
 *      - only on their own ship (boarders power nothing), and not in sub-systems;
 *      - the bonus never exceeds the system's undamaged capacity; when the system is already
 *        full, the Zoltan bar replaces a reactor bar, which goes back to the reactor.
 *
 * Must run BEFORE ShieldSystem, EvasionSystem, and CombatSystem so those systems
 * see the up-to-date zoltanBonus in their effective-power calculations.
 */
export class ZoltanPowerSystem {
  update(world: IWorld): void {
    // ── 1. Reset zoltanBonus on all systems ───────────────────────────────────
    for (const entity of world.query([System])) {
      const sys = world.get(entity, System);
      if (sys !== undefined) sys.zoltanBonus = 0;
    }

    // ── 2. Apply +1 zoltanBonus for each Zoltan in a system room ─────────────
    for (const entity of world.query([Crew, Position, Owner])) {
      const crew = world.get(entity, Crew);
      if (crew?.race !== 'ZOLTAN') continue;

      if (world.has(entity, Boarder)) continue;
      const pos = world.get(entity, Position);
      if (pos === undefined) continue;

      const ownerComp = world.get(entity, Owner);
      if (ownerComp === undefined) continue;

      // Find the room this Zoltan occupies (on their own ship).
      const roomEntity = roomAt(world, ownerComp.shipEntity, pos.x, pos.y);
      const sys = roomEntity === null ? undefined : world.get(roomEntity, System);
      if (sys !== undefined && !isSubsystem(sys.type)) {
        if (sys.currentPower + sys.zoltanBonus >= sys.maxCapacity) {
          // Full: hand one reactor bar back so the Zoltan bar can take its place.
          const reactor = world.get(ownerComp.shipEntity, Reactor);
          if (reactor === undefined || !deallocatePower(reactor, sys)) continue;
        }
        sys.zoltanBonus += 1;
      }
    }
  }
}
