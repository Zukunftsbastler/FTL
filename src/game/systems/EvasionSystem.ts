import { Ship } from '../components/ShipComponent';
import { stationSkill } from '../logic/StationManning';
import { systemPower } from '../logic/SystemPower';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** Evasion by effective ENGINES power, as in the original (index = power, 0–8). */
const ENGINE_EVASION: readonly number[] = [0, 0.05, 0.10, 0.15, 0.20, 0.25, 0.28, 0.31, 0.35];

/** Evasion added by a manned PILOTING or ENGINES station, by the crew member's skill (0–2). */
const MANNED_EVASION: readonly number[] = [0.05, 0.07, 0.10];

/**
 * Share of the evasion kept when PILOTING is powered but nobody flies the ship, by PILOTING
 * level: level 1 needs a pilot, level 2 (autopilot) keeps 50 %, level 3 keeps 80 %.
 */
const AUTOPILOT_FACTOR: readonly number[] = [0, 0, 0.5, 0.8];

/** Hard cap on evasion from engines and crew (cloaking adds on top with its own cap). */
const MAX_EVASION = 0.95;

/**
 * Recomputes every ship's evasion each frame, as in the original:
 *   - ENGINES power sets the base (ENGINE_EVASION); no engine power → no evasion;
 *   - PILOTING must be powered and manned, otherwise the ship does not dodge at all,
 *     unless its autopilot level keeps part of the evasion (AUTOPILOT_FACTOR);
 *     automated ships (no crew) fly themselves, without a pilot bonus;
 *   - a manned PILOTING and a manned ENGINES station each add a skill bonus.
 *
 * Must run before CloakingSystem, which adds its bonus on top.
 */
export class EvasionSystem {
  update(world: IWorld): void {
    for (const shipEntity of world.query([Ship])) {
      const ship = world.get(shipEntity, Ship);
      if (ship !== undefined) ship.evasion = calculateEvasion(world, shipEntity);
    }
  }
}

/** The evasion (0–MAX_EVASION) a ship has from engines, pilot and crew right now. */
export function calculateEvasion(world: IWorld, shipEntity: Entity): number {
  const enginePower = Math.min(ENGINE_EVASION.length - 1, systemPower(world, shipEntity, 'ENGINES'));
  if (enginePower <= 0) return 0;

  let evasion = ENGINE_EVASION[enginePower] ?? 0;
  const engineCrew = stationSkill(world, shipEntity, 'ENGINES');
  if (engineCrew !== null) evasion += MANNED_EVASION[engineCrew] ?? 0;

  // PILOTING is a sub-system: its power is its intact bars, which also set the autopilot level.
  const pilotingPower = systemPower(world, shipEntity, 'PILOTING');
  if (pilotingPower <= 0) return 0;

  let factor = 1;
  const pilot = stationSkill(world, shipEntity, 'PILOTING');
  if (pilot !== null) evasion += MANNED_EVASION[pilot] ?? 0;
  else if (world.get(shipEntity, Ship)?.automated !== true) {
    factor = AUTOPILOT_FACTOR[Math.min(pilotingPower, AUTOPILOT_FACTOR.length - 1)] ?? 0;
  }

  return Math.min(MAX_EVASION, evasion * factor);
}
