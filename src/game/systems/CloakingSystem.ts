import { Time } from '../../engine/Time';
import { Cloak } from '../components/CloakComponent';
import { Faction } from '../components/FactionComponent';
import { Owner } from '../components/OwnerComponent';
import { Ship } from '../components/ShipComponent';
import { Weapon } from '../components/WeaponComponent';
import { systemPower } from '../logic/SystemPower';
import type { IInput } from '../../engine/IInput';
import type { IWorld } from '../../engine/IWorld';

/** Seconds of cloak per power bar (5 / 10 / 15 s at levels 1–3). */
const CLOAK_SECONDS_PER_POWER = 5;

/** Evasion bonus granted while the cloak is active. */
const CLOAK_EVASION_BONUS = 0.60;

/** Absolute evasion cap (prevents guaranteed miss vs. any weapon). */
const EVASION_CAP = 1.0;

/**
 * Manages the player ship's cloaking device.
 *
 * Frame order requirements:
 *   EvasionSystem  → recomputes evasion from engines, pilot and crew
 *   ManningSystem  → resets weapon charge multipliers + gunner bonus
 *   CloakingSystem → adds cloak bonus and freezes enemy weapon charges  ← this system
 *
 * Key binding: 'C' to activate / deactivate.
 *
 * Behaviour:
 *   - Lasts 5 s per CLOAKING power bar.
 *   - While active: +0.60 evasion on the player ship, enemy weapon
 *     chargeRateMultiplier set to 0 (freezes charging).
 *   - Deactivates automatically when durationTimer runs out.
 *   - After deactivation the cooldownTimer must reach 0 before re-activation.
 *   - If the player fires a weapon while cloaked, CombatSystem terminates the cloak.
 */
export class CloakingSystem {
  constructor(private readonly input: IInput) {}

  update(world: IWorld): void {
    const dt = Math.min(Time.deltaTime, 0.1);

    for (const shipEntity of world.query([Ship, Faction, Cloak])) {
      const faction = world.get(shipEntity, Faction);
      if (faction?.id !== 'PLAYER') continue;

      const cloak = world.get(shipEntity, Cloak);
      const ship  = world.get(shipEntity, Ship);
      if (cloak === undefined || ship === undefined) continue;

      // ── Tick timers ──────────────────────────────────────────────────────────
      if (cloak.isActive) {
        cloak.durationTimer -= dt;
        if (cloak.durationTimer <= 0) {
          cloak.isActive      = false;
          cloak.durationTimer = 0;
          cloak.cooldownTimer = cloak.maxCooldown;
        }
      } else if (cloak.cooldownTimer > 0) {
        cloak.cooldownTimer -= dt;
        if (cloak.cooldownTimer < 0) cloak.cooldownTimer = 0;
      }

      // ── Key input: 'C' to toggle ─────────────────────────────────────────────
      if (this.input.isKeyJustPressed('KeyC')) {
        if (cloak.isActive) {
          // Manual deactivation.
          cloak.isActive      = false;
          cloak.durationTimer = 0;
          cloak.cooldownTimer = cloak.maxCooldown;
        } else {
          const power = systemPower(world, shipEntity, 'CLOAKING');
          if (cloak.cooldownTimer <= 0 && power > 0) {
            // Activate; the duration grows with power.
            cloak.isActive      = true;
            cloak.maxDuration   = CLOAK_SECONDS_PER_POWER * power;
            cloak.durationTimer = cloak.maxDuration;
          }
        }
      }

      // ── Apply effects while active ───────────────────────────────────────────
      if (cloak.isActive) {
        ship.evasion = Math.min(EVASION_CAP, ship.evasion + CLOAK_EVASION_BONUS);
        this.freezeEnemyWeapons(world);
      }
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private freezeEnemyWeapons(world: IWorld): void {
    for (const weaponEntity of world.query([Weapon, Owner])) {
      const owner = world.get(weaponEntity, Owner);
      if (owner === undefined) continue;
      const faction = world.get(owner.shipEntity, Faction);
      if (faction?.id !== 'ENEMY') continue;
      const weapon = world.get(weaponEntity, Weapon);
      if (weapon !== undefined) weapon.chargeRateMultiplier = 0;
    }
  }
}
