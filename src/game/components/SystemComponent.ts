import { componentKey } from '../../engine/ComponentKey';
import type { Component } from '../../engine/Component';
import type { SystemType } from '../data/SystemType';

/** Attached to a room entity that houses a ship system. */
export interface SystemComponent extends Component {
  readonly _type: 'System';
  /** Which ship system this room contains. */
  readonly type: SystemType;
  /**
   * Number of bars (set at spawn, +1 per upgrade). Unusable bars = level − maxCapacity.
   */
  level: number;
  /** Power this system can accept now: level − broken bars − ion-locked bars (logic/SystemDamage). */
  maxCapacity: number;
  /** Currently allocated power (0 … maxCapacity). */
  currentPower: number;
  /** Grid room ID — used to correlate with PathFinding / door logic. */
  readonly roomId: number;
  /**
   * Physical damage (0 = pristine, at most `level`). Every started point breaks one bar.
   * Change it only through logic/SystemDamage (damageSystem / repairSystem), which keeps
   * `maxCapacity` and the allocated power in step.
   */
  damageAmount: number;
  /** Bars locked by ion damage. They come back by themselves (IonSystem), not by repair. */
  ionDamage: number;
  /** Seconds until the next locked ion bar comes back (0 when not ionized). */
  ionTimer: number;
  /**
   * Free power contributed by Zoltan crew occupying this room.
   * Reset to 0 each frame by ZoltanPowerSystem, then rebuilt from crew positions.
   * Added on top of currentPower for effective-power calculations in shield/evasion/weapons.
   */
  zoltanBonus: number;
}

/** Typed key: `world.get(entity, System)`. */
export const System = componentKey<SystemComponent>('System');
