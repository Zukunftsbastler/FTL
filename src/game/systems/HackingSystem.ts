import { audioEngine } from '../../engine/audio/AudioEngine';
import { Time } from '../../engine/Time';
import { Faction } from '../components/FactionComponent';
import { Hacking } from '../components/HackingComponent';
import { Shield } from '../components/ShieldComponent';
import { Ship } from '../components/ShipComponent';
import { System } from '../components/SystemComponent';
import { Weapon } from '../components/WeaponComponent';
import { findEnemyShip, ownedBy } from '../logic/ShipQueries';
import { systemPower } from '../logic/SystemPower';
import type { IInput } from '../../engine/IInput';
import type { IWorld } from '../../engine/IWorld';
import type { SystemType } from '../data/SystemType';

const HACK_DURATION_BY_POWER = [0, 4.0, 7.0, 10.0] as const;
const HACK_PRIORITY: readonly SystemType[] = ['SHIELDS', 'WEAPONS', 'PILOTING', 'ENGINES'];

/**
 * Active Hacking system (FTL Advanced Edition):
 * Press 'H' during combat when HACKING is powered (1–3 bars) and you have ≥ 1 drone part.
 * Disrupts the enemy's highest-priority active system:
 *   - SHIELDS: drains shield layers rapidly (0.65 layers/s)
 *   - WEAPONS: freezes and drains enemy weapon charge
 *   - PILOTING / ENGINES: drops enemy evasion to 0%
 */
export class HackingSystem {
  constructor(private readonly input: IInput) {}

  update(world: IWorld): void {
    const dt = Math.min(Time.deltaTime, 0.1);
    const enemy = findEnemyShip(world);

    for (const shipEntity of world.query([Ship, Faction, Hacking])) {
      if (world.get(shipEntity, Faction)?.id !== 'PLAYER') continue;
      const ship = world.get(shipEntity, Ship);
      const hack = world.get(shipEntity, Hacking);
      if (ship === undefined || hack === undefined) continue;

      // Tick timers
      if (hack.isActive) {
        hack.durationTimer -= dt;
        if (hack.durationTimer <= 0 || enemy === null) {
          hack.isActive      = false;
          hack.durationTimer = 0;
          hack.targetSystem  = null;
          hack.cooldownTimer = hack.maxCooldown;
        }
      } else if (hack.cooldownTimer > 0) {
        hack.cooldownTimer = Math.max(0, hack.cooldownTimer - dt);
      }

      // Activation hotkey: 'H'
      if (this.input.isKeyJustPressed('KeyH') && !hack.isActive && hack.cooldownTimer <= 0 && enemy !== null) {
        const power = Math.min(3, systemPower(world, shipEntity, 'HACKING'));
        if (power > 0 && ship.droneParts > 0) {
          const target = this.pickEnemySystem(world, enemy.entity);
          if (target !== null) {
            ship.droneParts   -= 1;
            hack.isActive      = true;
            hack.targetSystem  = target;
            hack.maxDuration   = HACK_DURATION_BY_POWER[power] ?? 4.0;
            hack.durationTimer = hack.maxDuration;
            audioEngine.playSfx('ion');
          }
        }
      }

      // Apply active disruption to enemy ship
      if (hack.isActive && enemy !== null && hack.targetSystem !== null) {
        this.applyHackEffect(world, enemy.entity, hack.targetSystem, dt);
      }
    }
  }

  private pickEnemySystem(world: IWorld, enemyEntity: number): SystemType | null {
    const enemySystems = ownedBy(world, enemyEntity, [System])
      .map((e) => world.get(e, System))
      .filter((s) => s !== undefined && s.maxCapacity > 0);
    for (const prio of HACK_PRIORITY) {
      if (enemySystems.some((s) => s!.type === prio)) return prio;
    }
    return enemySystems[0]?.type ?? null;
  }

  private applyHackEffect(world: IWorld, enemyEntity: number, target: SystemType, dt: number): void {
    if (target === 'SHIELDS') {
      const shield = world.get(enemyEntity, Shield);
      if (shield !== undefined) {
        shield.currentLayers = Math.max(0, shield.currentLayers - 0.65 * dt);
      }
    } else if (target === 'WEAPONS') {
      for (const wE of ownedBy(world, enemyEntity, [Weapon])) {
        const w = world.get(wE, Weapon);
        if (w !== undefined) {
          w.chargeRateMultiplier = 0;
          w.charge = Math.max(0, w.charge - 1.5 * dt);
        }
      }
    } else if (target === 'PILOTING' || target === 'ENGINES') {
      const enemyShip = world.get(enemyEntity, Ship);
      if (enemyShip !== undefined) enemyShip.evasion = 0;
    }
  }
}
