import { componentKey } from '../../engine/ComponentKey';
import type { Component } from '../../engine/Component';

/**
 * Attached to a ship root entity when it has a CLOAKING system.
 * CloakingSystem manages activation, duration, and cooldown each frame.
 */
export interface CloakComponent extends Component {
  readonly _type: 'Cloak';
  /** True while the cloak is active (ship is invisible). */
  isActive: boolean;
  /** Seconds of cloak duration remaining (counts down while isActive). */
  durationTimer: number;
  /** Seconds remaining in cooldown after deactivation (must reach 0 to re-activate). */
  cooldownTimer: number;
  /** Duration of the current (or last) cloak in seconds; set from CLOAKING power on activation. */
  maxDuration: number;
  /** Cooldown length in seconds after deactivation. */
  readonly maxCooldown: number;
}

/** Typed key: `world.get(entity, Cloak)`. */
export const Cloak = componentKey<CloakComponent>('Cloak');
