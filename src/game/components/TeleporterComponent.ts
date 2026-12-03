import { componentKey } from '../../engine/ComponentKey';
import type { Component } from '../../engine/Component';

/** On a ship root with a TELEPORTER system (added by TeleportSystem). */
export interface TeleporterComponent extends Component {
  readonly _type: 'Teleporter';
  /** Seconds until the teleporter can send crew again; 0 = ready. */
  recharge: number;
}

/** Typed key: `world.get(entity, Teleporter)`. */
export const Teleporter = componentKey<TeleporterComponent>('Teleporter');
