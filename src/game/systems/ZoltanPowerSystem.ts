import { isSubsystem } from '../logic/SystemPower';
import { TILE_SIZE } from '../constants';
import { deallocatePower } from '../logic/PowerMath';
import { Boarder } from '../components/BoarderComponent';
import { Crew } from '../components/CrewComponent';
import { Reactor } from '../components/ReactorComponent';
import { Owner } from '../components/OwnerComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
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

    // ── 2. Build room data snapshot (pixel bounds → SystemComponent) ──────────
    const rooms = this.collectRoomData(world);

    // ── 3. Apply +1 zoltanBonus for each Zoltan in a system room ─────────────
    for (const entity of world.query([Crew, Position, Owner])) {
      const crew = world.get(entity, Crew);
      if (crew?.race !== 'ZOLTAN') continue;

      if (world.has(entity, Boarder)) continue;
      const pos = world.get(entity, Position);
      if (pos === undefined) continue;

      const ownerComp = world.get(entity, Owner);
      if (ownerComp === undefined) continue;

      // Find the room this Zoltan occupies (on their own ship).
      const room = this.getRoomAt(pos.x, pos.y, ownerComp.shipEntity, rooms);
      if (room?.system !== undefined && !isSubsystem(room.system.type)) {
        const sys = room.system;
        if (sys.currentPower + sys.zoltanBonus >= sys.maxCapacity) {
          // Full: hand one reactor bar back so the Zoltan bar can take its place.
          const reactor = world.get(ownerComp.shipEntity, Reactor);
          if (reactor === undefined || !deallocatePower(reactor, sys)) continue;
        }
        sys.zoltanBonus += 1;
      }
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private collectRoomData(world: IWorld): Array<{
    shipEntity: number;
    left: number;
    top: number;
    right: number;
    bottom: number;
    system: SystemComponent | undefined;
  }> {
    const result: Array<{
      shipEntity: number;
      left: number;
      top: number;
      right: number;
      bottom: number;
      system: SystemComponent | undefined;
    }> = [];

    for (const entity of world.query([Room, Position, Owner])) {
      const pos     = world.get(entity, Position);
      const room    = world.get(entity, Room);
      const ownerComp = world.get(entity, Owner);
      if (pos === undefined || room === undefined || ownerComp === undefined) continue;

      result.push({
        shipEntity: ownerComp.shipEntity,
        left:   pos.x,
        top:    pos.y,
        right:  pos.x + room.width  * TILE_SIZE,
        bottom: pos.y + room.height * TILE_SIZE,
        system: world.get(entity, System),
      });
    }
    return result;
  }

  private getRoomAt(
    x: number,
    y: number,
    shipEntity: number,
    rooms: ReturnType<ZoltanPowerSystem['collectRoomData']>,
  ): { system: SystemComponent | undefined } | null {
    for (const room of rooms) {
      if (room.shipEntity !== shipEntity) continue;
      if (x >= room.left && x < room.right && y >= room.top && y < room.bottom) {
        return room;
      }
    }
    return null;
  }
}
