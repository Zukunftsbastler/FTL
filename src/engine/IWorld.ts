import type { Component } from './Component';
import type { ComponentKey } from './ComponentKey';
import type { Entity } from './Entity';
import type { EventKey } from './EventKey';
import type { ResourceKey } from './ResourceKey';

/** Any component key (used where the component's shape does not matter). */
export type AnyComponentKey = ComponentKey<Component>;

/** Central ECS registry. Systems receive a World instance in their update() method. */
export interface IWorld {
  /** Creates and registers a new unique Entity ID. */
  createEntity(): Entity;

  /** Destroys an entity and removes all of its associated components. */
  destroyEntity(entity: Entity): void;

  /** Attaches a component to an entity. Overwrites any existing component of the same type. */
  addComponent(entity: Entity, component: Component): void;

  /** Removes the component of the given type from an entity. No-op if not present. */
  removeComponent(entity: Entity, key: AnyComponentKey): void;

  /** Returns the entity's component of the key's type, or undefined if not present. */
  get<T extends Component>(entity: Entity, key: ComponentKey<T>): T | undefined;

  /** True if the entity owns a component of the key's type. */
  has(entity: Entity, key: AnyComponentKey): boolean;

  /**
   * Every entity that owns ALL of the given component types, in creation order.
   * The result is a snapshot: destroying entities while iterating it is safe.
   */
  query(keys: readonly AnyComponentKey[]): Entity[];

  /**
   * Queues an event. Every system can read it during the NEXT frame (after the frame loop
   * calls `flushEvents`), exactly once, whatever the order of systems. Events replace
   * direct references between systems: the emitter does not know who listens.
   */
  emit<T>(key: EventKey<T>, event: T): void;

  /** Events of the key's type emitted during the previous frame, in emit order. */
  read<T>(key: EventKey<T>): readonly T[];

  /** Stores (or replaces) the world-wide resource of the key's type. */
  setResource<T>(key: ResourceKey<T>, value: T): void;

  /**
   * The resource of the key's type. Throws if it was never set: a missing resource is a
   * setup error (main.ts or the test forgot it), not a state systems should handle.
   */
  resource<T>(key: ResourceKey<T>): T;
}
