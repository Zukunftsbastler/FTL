import { componentKey } from '../../engine/ComponentKey';
import type { Component } from '../../engine/Component';
import type { Entity } from '../../engine/Entity';

/** Tracks the live state of a single equipped weapon. */
export interface WeaponComponent extends Component {
  readonly _type: 'Weapon';

  /** References the weapon's static data in weapons.json. */
  readonly templateId: string;

  /** Current charge level (0 … maxCharge). Advances when isPowered. */
  charge: number;

  /** Maximum charge = cooldown in seconds. Weapon fires when charge reaches this. */
  readonly maxCharge: number;

  /** Reactor power this weapon consumes (= WeaponTemplate.powerCost). */
  readonly powerRequired: number;

  /**
   * Set by the player via right-click on the weapon UI strip.
   * CombatSystem validates this against the WEAPONS system power pool each frame,
   * and may force-disable rightmost weapons if the pool is exceeded.
   */
  userPowered: boolean;

  /**
   * Computed each frame by CombatSystem from userPowered + power pool validation.
   * True → charge advances; false → charge frozen.
   */
  isPowered: boolean;

  /**
   * Entity ID of the enemy room this weapon is currently aimed at.
   * Undefined means no target is set.
   */
  targetRoomEntity: Entity | undefined;

  /**
   * Charge rate multiplier applied this frame by ManningSystem.
   * 1.0 = no buff; >1.0 = faster charging due to a gunner manning the WEAPONS room.
   * ManningSystem resets this to 1.0 at the start of each frame, then sets it higher
   * if a crew member with gunnery skill is in the WEAPONS room.
   */
  chargeRateMultiplier: number;
}

/** Typed key: `world.get(entity, Weapon)`. */
export const Weapon = componentKey<WeaponComponent>('Weapon');
