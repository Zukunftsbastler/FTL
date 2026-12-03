import { eventKey } from '../../engine/EventKey';
import type { Entity } from '../../engine/Entity';

/** The player aimed a weapon at an enemy room. */
export interface WeaponTargetRequest {
  readonly weaponEntity: Entity;
  readonly roomEntity: Entity;
}

/** Typed key: emitted by TargetingSystem, executed by WeaponCommandSystem. */
export const WeaponTargetRequest = eventKey<WeaponTargetRequest>('WeaponTargetRequest');
