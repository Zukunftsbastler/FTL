import { eventKey } from '../../engine/EventKey';
import type { Entity } from '../../engine/Entity';
import type { WeaponType } from '../data/WeaponType';

/** Published by CombatSystem whenever a weapon discharges, for mount recoil & muzzle flash. */
export interface WeaponFiredEvent {
  readonly weaponEntity: Entity;
  readonly shipEntity: Entity;
  readonly x: number;
  readonly y: number;
  readonly weaponType: WeaponType;
}

export const WeaponFired = eventKey<WeaponFiredEvent>('WeaponFired');
