import { eventKey } from '../../engine/EventKey';
import type { Entity } from '../../engine/Entity';

/** A projectile got past the shields and hit a room. */
export interface RoomHitEvent {
  readonly roomEntity: Entity;
  /** Ship that owns the room. */
  readonly shipEntity: Entity;
  /** Impact point in canvas pixels. */
  readonly x: number;
  readonly y: number;
  /** 'LASER', 'MISSILE', 'ION', … */
  readonly weaponType: string;
  /** Hull damage of the shot (0 for ion). */
  readonly damage: number;
  /** True for shots of the player's ship or drones. */
  readonly fromPlayer: boolean;
}

/** Typed key: `world.read(RoomHit)`. */
export const RoomHit = eventKey<RoomHitEvent>('RoomHit');
