import { System, type SystemComponent } from '../components/SystemComponent';
import { ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/**
 * Sub-systems (as in the original): they draw no reactor power. Their power is always their
 * undamaged, non-ionized bars (maxCapacity); Zoltans and ion storms do not affect them.
 */
export const SUBSYSTEM_TYPES: ReadonlySet<SystemComponent['type']> = new Set(['PILOTING', 'SENSORS', 'DOORS']);

/** True for PILOTING, SENSORS and DOORS. */
export function isSubsystem(type: SystemComponent['type']): boolean {
  return SUBSYSTEM_TYPES.has(type);
}

/**
 * Effective power of a ship's system (allocated power + Zoltan bonus); 0 if the ship has no
 * such system. Every system scales its effect with this value.
 */
export function systemPower(world: IWorld, shipEntity: Entity, type: SystemComponent['type']): number {
  for (const entity of ownedBy(world, shipEntity, [System])) {
    const sys = world.get(entity, System);
    if (sys?.type === type) return sys.currentPower + sys.zoltanBonus;
  }
  return 0;
}

/** Level of a ship's system (upgrades bought), or null if the ship has no such system. */
export function systemLevel(world: IWorld, shipEntity: Entity, type: SystemComponent['type']): number | null {
  for (const entity of ownedBy(world, shipEntity, [System])) {
    const sys = world.get(entity, System);
    if (sys?.type === type) return sys.level;
  }
  return null;
}
