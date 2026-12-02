import type { Component } from './Component';

/**
 * Typed handle for one component type. `world.get(entity, Room)` returns `RoomComponent`
 * without a cast, and a misspelt type name is a compile error (the name must equal the
 * component's literal `_type`).
 *
 * Each component file exports its key next to the interface:
 *   export const Room = componentKey<RoomComponent>('Room');
 */
export interface ComponentKey<T extends Component> {
  readonly type: T['_type'];
  /** Phantom field, never set at runtime: carries T for type inference. */
  readonly __component?: T;
}

/** Creates the key for a component type. Call once per component, in its own file. */
export function componentKey<T extends Component>(type: T['_type']): ComponentKey<T> {
  return { type };
}
