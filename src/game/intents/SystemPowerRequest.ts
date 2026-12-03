import { eventKey } from '../../engine/EventKey';
import type { Entity } from '../../engine/Entity';

/** The player wants one power unit more (+1) or less (-1) in a system. */
export interface SystemPowerRequest {
  /** Room entity that carries the SystemComponent. */
  readonly systemEntity: Entity;
  readonly delta: 1 | -1;
}

/** Typed key: emitted by PowerPanelInputSystem, executed by PowerAllocationSystem. */
export const SystemPowerRequest = eventKey<SystemPowerRequest>('SystemPowerRequest');
