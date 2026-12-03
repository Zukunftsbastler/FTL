import { Ship } from '../components/ShipComponent';
import { Weapon } from '../components/WeaponComponent';
import { ownedBy } from '../logic/ShipQueries';
import { stationSkill } from '../logic/StationManning';
import type { IWorld } from '../../engine/IWorld';

/** Weapon charge-rate multiplier for a manned WEAPONS station, by gunnery skill (0–2). */
const GUNNERY_CHARGE_MULT: readonly number[] = [1.10, 1.15, 1.20];

/**
 * Applies the WEAPONS manning bonus each frame, for every ship (player and enemy), as in the
 * original: a manned, powered WEAPONS station charges all of that ship's weapons faster.
 * Piloting and engine manning feed into evasion (EvasionSystem); who counts as manning a
 * station is decided by `stationSkill` (logic/StationManning).
 *
 * Stateless: multipliers are reset to 1 first, so later systems (augments, cloaking, hazards)
 * modify the value this system leaves.
 */
export class ManningSystem {
  update(world: IWorld): void {
    for (const entity of world.query([Weapon])) {
      const weapon = world.get(entity, Weapon);
      if (weapon !== undefined) weapon.chargeRateMultiplier = 1.0;
    }

    for (const shipEntity of world.query([Ship])) {
      const gunner = stationSkill(world, shipEntity, 'WEAPONS');
      if (gunner === null) continue;
      const mult = GUNNERY_CHARGE_MULT[gunner] ?? 1;
      for (const entity of ownedBy(world, shipEntity, [Weapon])) {
        const weapon = world.get(entity, Weapon);
        if (weapon !== undefined) weapon.chargeRateMultiplier *= mult;
      }
    }
  }
}
