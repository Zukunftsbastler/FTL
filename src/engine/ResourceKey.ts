/**
 * Typed handle for a resource: a single, world-wide piece of state that belongs to no entity
 * (the current run, settings, …). `world.resource(Run)` returns `RunState` without a cast.
 * Names must be unique across the game.
 *
 * Each resource file exports its key next to the interface:
 *   export const Run = resourceKey<RunState>('Run');
 */
export interface ResourceKey<T> {
  readonly name: string;
  /** Phantom field, never set at runtime: carries T for type inference. */
  readonly __resource?: T;
}

/** Creates the key for a resource type. Call once per resource, in its own file. */
export function resourceKey<T>(name: string): ResourceKey<T> {
  return { name };
}
