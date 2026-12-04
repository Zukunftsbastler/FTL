import { componentKey } from '../../engine/ComponentKey';
import type { Component } from '../../engine/Component';
import type { SystemType } from '../data/SystemType';

/** Ship-level Hacking system state (active disruption pulse + cooldown). */
export interface HackingComponent extends Component {
  readonly _type: 'Hacking';
  isActive:      boolean;
  durationTimer: number;
  cooldownTimer: number;
  maxDuration:   number;
  maxCooldown:   number;
  targetSystem:  SystemType | null;
}

export const Hacking = componentKey<HackingComponent>('Hacking');
