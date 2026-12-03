import { eventKey } from '../../engine/EventKey';
import type { Entity } from '../../engine/Entity';

/** The player wants a weapon switched on or off. */
export interface WeaponPowerRequest {
  readonly weaponEntity: Entity;
  readonly on: boolean;
}

/** Typed key: emitted by TargetingSystem, executed by WeaponCommandSystem. */
export const WeaponPowerRequest = eventKey<WeaponPowerRequest>('WeaponPowerRequest');
