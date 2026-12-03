/**
 * Typed handle for one kind of event. `world.read(ShieldHit)` returns `ShieldHitEvent[]`
 * without a cast. Names must be unique across the game.
 *
 * Each event file exports its key next to the interface:
 *   export const ShieldHit = eventKey<ShieldHitEvent>('ShieldHit');
 */
export interface EventKey<T> {
  readonly name: string;
  /** Phantom field, never set at runtime: carries T for type inference. */
  readonly __event?: T;
}

/** Creates the key for an event type. Call once per event, in its own file. */
export function eventKey<T>(name: string): EventKey<T> {
  return { name };
}
