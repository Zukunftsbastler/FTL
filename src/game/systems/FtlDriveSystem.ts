import { Time } from '../../engine/Time';
import { findPlayerShip } from '../logic/ShipQueries';
import { stationSkill } from '../logic/StationManning';
import { systemLevel, systemPower } from '../logic/SystemPower';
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
 *   1. Only charges while PILOTING is powered and manned, or at PILOTING level ≥ 2 (autopilot).
 *   2. Charge time depends on ENGINES power (FTL_CHARGE_TIMES).
 *   3. +10% charge rate if the ENGINES station is manned (logic/StationManning).
 * The escape button is FtlButton (ui/); CombatScene executes the jump.
 */
export class FtlDriveSystem {
  update(world: IWorld): void {
    this.charge(world, Time.deltaTime);
  }

  /**
   * Advances the player ship's ftlCharge using the original charge table.
   * Returns the updated charge (0.0–1.0).
   */
  private charge(world: IWorld, dt: number): number {
    const player = findPlayerShip(world);
    if (player === null) return 0;
    const { entity: shipEntity, ship } = player;

    // PILOTING must be powered and manned, or flown by the autopilot (level 2+).
    if (systemPower(world, shipEntity, 'PILOTING') <= 0) return ship.ftlCharge;
    const piloted = stationSkill(world, shipEntity, 'PILOTING') !== null;
    if (!piloted && (systemLevel(world, shipEntity, 'PILOTING') ?? 0) < 2) return ship.ftlCharge;

    const power = Math.min(FTL_CHARGE_TIMES.length - 1, systemPower(world, shipEntity, 'ENGINES'));
    if (power <= 0) return ship.ftlCharge;

    let chargeRate = 1.0 / (FTL_CHARGE_TIMES[power] ?? 1);
    if (stationSkill(world, shipEntity, 'ENGINES') !== null) chargeRate *= FTL_ENGINES_MANNING_BONUS;

    ship.ftlCharge = Math.min(1.0, ship.ftlCharge + chargeRate * dt);
    return ship.ftlCharge;
  }
}

/** True when the player's FTL drive is fully charged and an escape jump is possible. */
export function canFtlEscape(world: IWorld): boolean {
  return (findPlayerShip(world)?.ship.ftlCharge ?? 0) >= 1;
}
