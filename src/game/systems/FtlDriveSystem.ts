import { Time } from '../../engine/Time';
import { TILE_SIZE } from '../constants';
import { Crew } from '../components/CrewComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { System } from '../components/SystemComponent';
import { ownedBy, findPlayerShip } from '../logic/ShipQueries';
import type { IWorld } from '../../engine/IWorld';

/**
 * FTL charge times (seconds) indexed by engine power level, as in the original game.
 * Index 0 = no engine power → no charging. 1 power = 68 s … 8 power = 23 s.
 */
const FTL_CHARGE_TIMES: readonly number[] = [0, 68, 53, 44, 37, 32, 28, 25, 23];

/** Charge rate multiplier applied when the ENGINES room is manned (+10%). */
const FTL_ENGINES_MANNING_BONUS = 1.1;

/**
 * Charges the player's FTL drive during combat (`ShipComponent.ftlCharge`, 0–1):
 *   1. Only charges if a crew member is in the PILOTING room, or PILOTING level ≥ 2 (autopilot).
 *   2. Charge time depends on ENGINES power (FTL_CHARGE_TIMES).
 *   3. +10% charge rate if the ENGINES room is manned.
 * The escape button is FtlButton (ui/); CombatScene executes the jump.
 */
export class FtlDriveSystem {
  update(world: IWorld): void {
    this.charge(world, Time.deltaTime);
  }

  /**
   * Advances the player ship's ftlCharge using the authentic FTL charge table.
   * Returns the updated charge (0.0–1.0).
   */
  private charge(world: IWorld, dt: number): number {
    const player = findPlayerShip(world);
    if (player === null) return 0;
    const { entity: playerShipEntity, ship: playerShip } = player;

    // Gather system data and room bounds for ENGINES and PILOTING.
    let enginePower   = 0;
    let pilotingLevel = 0;
    let engineBounds:  { x: number; y: number; w: number; h: number } | null = null;
    let pilotingBounds: { x: number; y: number; w: number; h: number } | null = null;

    for (const entity of ownedBy(world, playerShipEntity, [System, Position, Room])) {
      const sys  = world.get(entity, System);
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
      if (sys === undefined || pos === undefined || room === undefined) continue;

      if (sys.type === 'ENGINES') {
        enginePower  = sys.currentPower;
        engineBounds = { x: pos.x, y: pos.y, w: room.width * TILE_SIZE, h: room.height * TILE_SIZE };
      }
      if (sys.type === 'PILOTING') {
        pilotingLevel  = sys.level;
        pilotingBounds = { x: pos.x, y: pos.y, w: room.width * TILE_SIZE, h: room.height * TILE_SIZE };
      }
    }

    // Piloting check: crew in PILOTING room OR autopilot (system level >= 2).
    const pilotManned = pilotingBounds !== null &&
      this.isRoomManned(world, playerShipEntity, pilotingBounds);
    if (!pilotManned && pilotingLevel < 2) {
      return playerShip.ftlCharge; // Can't charge without pilot or autopilot.
    }

    // Engine power check: 0 power → no charging.
    const power = Math.max(0, Math.min(8, enginePower));
    if (power === 0) return playerShip.ftlCharge;

    const chargeTime = FTL_CHARGE_TIMES[power];
    let chargeRate = 1.0 / chargeTime;

    // +10% charge rate bonus if ENGINES room is manned.
    if (engineBounds !== null && this.isRoomManned(world, playerShipEntity, engineBounds)) {
      chargeRate *= FTL_ENGINES_MANNING_BONUS;
    }

    playerShip.ftlCharge = Math.min(1.0, playerShip.ftlCharge + chargeRate * dt);
    return playerShip.ftlCharge;
  }

  /** Returns true if at least one crew member of the given ship is inside `bounds`. */
  private isRoomManned(
    world: IWorld,
    shipEntity: number,
    bounds: { x: number; y: number; w: number; h: number },
  ): boolean {
    for (const entity of ownedBy(world, shipEntity, [Crew, Position])) {
      const pos = world.get(entity, Position);
      if (pos === undefined) continue;
      if (
        pos.x >= bounds.x && pos.x < bounds.x + bounds.w &&
        pos.y >= bounds.y && pos.y < bounds.y + bounds.h
      ) {
        return true;
      }
    }
    return false;
  }

}

/** True when the player's FTL drive is fully charged and an escape jump is possible. */
export function canFtlEscape(world: IWorld): boolean {
  return (findPlayerShip(world)?.ship.ftlCharge ?? 0) >= 1;
}
