import { Time } from '../../engine/Time';
import { Crew } from '../components/CrewComponent';
import { System } from '../components/SystemComponent';
import { Weapon } from '../components/WeaponComponent';
import { ownedBy, findPlayerShip } from '../logic/ShipQueries';
import type { IWorld } from '../../engine/IWorld';

/** Charge-rate boost per `automated_reloader` augment (stackable). */
const AUTO_RELOAD_BOOST = 0.10;

/** Passive heal rate (HP/s) from `engi_medbot_dispersal` while Medbay is powered. */
const MEDBOT_HEAL_RATE = 1.0;

/**
 * Applies passive augmentation effects every frame.
 *
 * Handled augments:
 *   - `automated_reloader`:  Increases player weapon charge rate by 10% per stack.
 *   - `engi_medbot_dispersal`: Heals ALL crew 1 HP/s while Medbay is powered.
 *
 * Effects handled elsewhere (not per-frame):
 *   - `weapon_pre_igniter`:  Full charge on combat start — applied in logic/EncounterSetup.ts.
 *   - `scrap_recovery_arm`:  10% more scrap — applied in logic/RewardApplier.ts.
 *   - `stealth_weapons`:     No cloak break on fire — checked in CombatSystem.
 *   - `zoltan_shield`:       Super-shield buffer — reserved for future SprintSystem.
 */
export class AugmentSystem {
  update(world: IWorld): void {
    const dt = Time.deltaTime;

    const player = findPlayerShip(world);
    if (player === null) return;
    const { entity: shipEntity, ship } = player;

    // ── automated_reloader: boost chargeRateMultiplier on owned weapons ─────
    const reloaderCount = ship.augments.filter((a) => a === 'automated_reloader').length;
    if (reloaderCount > 0) {
      const multiplier = 1.0 + reloaderCount * AUTO_RELOAD_BOOST;
      for (const wEntity of ownedBy(world, shipEntity, [Weapon])) {
        const weapon = world.get(wEntity, Weapon);
        if (weapon !== undefined) {
          // Only apply if no other system has further modified the multiplier downward.
          // We set the base so that chargeRateMultiplier reflects the augment stack.
          // Manning / cloaking systems further multiply on top.
          weapon.chargeRateMultiplier = Math.max(weapon.chargeRateMultiplier, multiplier);
        }
      }
    }

    // ── engi_medbot_dispersal: heal all crew while Medbay is powered ─────────
    if (ship.augments.includes('engi_medbot_dispersal')) {
      const medbayPowered = this.isMedbayPowered(world, shipEntity);
      if (medbayPowered) {
        for (const crewEntity of ownedBy(world, shipEntity, [Crew])) {
          const crew = world.get(crewEntity, Crew);
          if (crew !== undefined && crew.health < crew.maxHealth) {
            crew.health = Math.min(crew.maxHealth, crew.health + MEDBOT_HEAL_RATE * dt);
          }
        }
      }
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private isMedbayPowered(world: IWorld, shipEntity: number): boolean {
    for (const entity of ownedBy(world, shipEntity, [System])) {
      const sys = world.get(entity, System);
      if (sys?.type === 'MEDBAY') return sys.currentPower > 0;
    }
    return false;
  }
}
