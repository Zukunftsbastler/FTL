import { roomAt } from '../logic/ShipRooms';
import { Time } from '../../engine/Time';
import { awardXP } from '../logic/CrewXP';
import { repairSystem } from '../logic/SystemDamage';
import { getRaceStats } from '../logic/CrewStats';
import { Boarder } from '../components/BoarderComponent';
import { Crew } from '../components/CrewComponent';
import { Owner } from '../components/OwnerComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { System } from '../components/SystemComponent';
import type { IWorld } from '../../engine/IWorld';

/** Physical damage repaired per second at skill level 0 (also used for fire/breach). */
const BASE_REPAIR_RATE = 1.0;

/** HP regained per second in the Medbay, per power bar. */
const HEAL_RATE_PER_POWER = 5.0;

/**
 * Handles crew-driven system repair and Medbay healing.
 *
 * Each frame, for every crew member on the player ship:
 *   1. Determines which room they currently occupy.
 *   2. If that room contains a damaged system (damageAmount > 0), repair it.
 *      Rate = BASE_REPAIR_RATE × (1 + repair_skill × 0.5) × race_multiplier.
 *   3. If that room is a powered MEDBAY, heal the crew member (faster with more power).
 */
export class RepairSystem {
  /**
   * Tracks fractional repair progress per crew entity.
   * When the accumulator crosses a whole number (+1.0), that many repair XP points are awarded.
   */
  private readonly repairProgress = new Map<number, number>();

  update(world: IWorld): void {
    const dt = Time.deltaTime;

    const crewEntities = world.query([Crew, Position, Owner]);
    for (const entity of crewEntities) {
      const crew      = world.get(entity, Crew);
      const pos       = world.get(entity, Position);
      const ownerComp = world.get(entity, Owner);
      if (crew === undefined || pos === undefined || ownerComp === undefined) continue;
      // Boarders do not repair or extinguish the ship they are attacking.
      if (world.get(entity, Boarder) !== undefined) continue;

      const roomEntity = roomAt(world, ownerComp.shipEntity, pos.x, pos.y);
      const roomComp   = roomEntity === null ? undefined : world.get(roomEntity, Room);
      if (roomEntity === null || roomComp === undefined) continue;
      const room = { entity: roomEntity, roomComp, system: world.get(roomEntity, System) };

      const raceMultiplier = getRaceStats(crew.race).repairSpeed;
      const repairRate     = BASE_REPAIR_RATE * (1 + crew.skills.repair * 0.5) * raceMultiplier;
      let didRepair = false;

      // ── Priority 1: Extinguish fire ──────────────────────────────────────
      if (room.roomComp.hasFire) {
        room.roomComp.fireHealth = Math.max(0, room.roomComp.fireHealth - repairRate * dt);
        if (room.roomComp.fireHealth <= 0) {
          room.roomComp.hasFire = false;
        }
        didRepair = true;
      }
      // ── Priority 2: Seal hull breach ──────────────────────────────────────
      else if (room.roomComp.hasBreach) {
        room.roomComp.breachHealth = Math.max(0, room.roomComp.breachHealth - repairRate * dt);
        if (room.roomComp.breachHealth <= 0) {
          room.roomComp.hasBreach = false;
        }
        didRepair = true;
      }
      // ── Priority 3: Repair system damage ──────────────────────────────────
      else if (room.system !== undefined && room.system.damageAmount > 0) {
        const repaired = repairSystem(world, room.entity, repairRate * dt);

        // Accumulate repair progress; award +1 XP per full point of damage repaired.
        const prev    = this.repairProgress.get(entity) ?? 0;
        const next    = prev + repaired;
        const wholeXP = Math.floor(next);
        this.repairProgress.set(entity, next - wholeXP);
        if (wholeXP > 0) awardXP(crew, 'repair', wholeXP);
        didRepair = true;
      }

      if (!didRepair) {
        // Clear accumulator when crew is not repairing.
        this.repairProgress.delete(entity);
      }

      // ── Medbay healing (always active, independent of repair priority) ─────
      if (
        room.system !== undefined &&
        room.system.type === 'MEDBAY' &&
        crew.health < crew.maxHealth
      ) {
        const medbayPower = room.system.currentPower + room.system.zoltanBonus;
        crew.health = Math.min(crew.maxHealth, crew.health + HEAL_RATE_PER_POWER * medbayPower * dt);
      }
    }
  }
}
