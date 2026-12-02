import { Owner } from '../components/OwnerComponent';
import { Ship } from '../components/ShipComponent';
import { System } from '../components/SystemComponent';
import type { IWorld } from '../../engine/IWorld';

/** Evasion added per ENGINES power unit. */
const ENGINES_EVASION_PER_POWER = 0.05;

/** Hard cap on evasion from all sources combined. */
const MAX_EVASION = 0.95;

/**
 * Resets ship evasion to 0 each frame, then adds ENGINES power-based evasion
 * for every ship (player and enemy).
 *
 * Must run BEFORE ManningSystem so crew bonuses are layered on top of the
 * power baseline without double-resetting.
 */
export class EvasionSystem {
  update(world: IWorld): void {
    // ── 1. Reset evasion for all ships ────────────────────────────────────────
    for (const shipEntity of world.query([Ship])) {
      const ship = world.get(shipEntity, Ship);
      if (ship !== undefined) ship.evasion = 0;
    }

    // ── 2. Add ENGINES power-based bonus for each ship ────────────────────────
    for (const roomEntity of world.query([System, Owner])) {
      const sys = world.get(roomEntity, System);
      if (sys?.type !== 'ENGINES') continue;

      const owner = world.get(roomEntity, Owner);
      if (owner === undefined) continue;

      const ship = world.get(owner.shipEntity, Ship);
      if (ship !== undefined) {
        // Include Zoltan bonus power in effective ENGINES power.
        const effectivePower = sys.currentPower + sys.zoltanBonus;
        ship.evasion = Math.min(
          MAX_EVASION,
          ship.evasion + effectivePower * ENGINES_EVASION_PER_POWER,
        );
      }
    }
  }
}
