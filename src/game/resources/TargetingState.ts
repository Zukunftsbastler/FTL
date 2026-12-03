import { resourceKey } from '../../engine/ResourceKey';
import type { Entity } from '../../engine/Entity';

/** Weapon-bar UI state: the weapon waiting for a target click (null when idle). */
export interface TargetingState {
  selectedWeapon: Entity | null;
}

export function createTargetingState(): TargetingState {
  return { selectedWeapon: null };
}

/** Typed key: `world.resource(Targeting)`. */
export const Targeting = resourceKey<TargetingState>('Targeting');
