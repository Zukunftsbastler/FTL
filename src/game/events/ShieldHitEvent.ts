import { eventKey } from '../../engine/EventKey';
import type { Entity } from '../../engine/Entity';

/** A projectile was absorbed by a ship's shield and took down one layer. */
export interface ShieldHitEvent {
  readonly shipEntity: Entity;
  /** Impact point in canvas pixels. */
  readonly x: number;
  readonly y: number;
  /** 'LASER', 'ION', … (missiles never hit shields). */
  readonly weaponType: string;
  /** Whole shield layers left after this hit. */
  readonly layersLeft: number;
  /** True for shots of the player's ship or drones. */
  readonly fromPlayer: boolean;
}

/** Typed key: `world.read(ShieldHit)`. */
export const ShieldHit = eventKey<ShieldHitEvent>('ShieldHit');
