import { eventKey } from '../../engine/EventKey';

/** A beam weapon fired: the line from the weapon to the end of the beam, in canvas pixels. */
export interface BeamFiredEvent {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  /** True for the player's ship. */
  readonly fromPlayer: boolean;
}

/** Typed key: `world.read(BeamFired)`. */
export const BeamFired = eventKey<BeamFiredEvent>('BeamFired');
