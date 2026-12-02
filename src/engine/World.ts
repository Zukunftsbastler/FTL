import type { Component } from './Component';
import type { ComponentKey } from './ComponentKey';
import type { Entity } from './Entity';
import type { AnyComponentKey, IWorld } from './IWorld';

const NO_ENTITIES: ReadonlySet<Entity> = new Set();

/** Concrete ECS world. Manages entity lifecycle and component storage. */
export class World implements IWorld {
  private nextEntityId: number = 0;
  /** Outer key: Entity ID. Inner key: component _type string. */
  private readonly store: Map<Entity, Map<string, Component>> = new Map();
  /** Index: component _type → entities that own it. Lets query() scan only the rarest type. */
  private readonly byType: Map<string, Set<Entity>> = new Map();

  createEntity(): Entity {
    const id = this.nextEntityId++;
    this.store.set(id, new Map());
    return id;
  }

  destroyEntity(entity: Entity): void {
    const row = this.store.get(entity);
    if (row === undefined) return;
    for (const type of row.keys()) this.byType.get(type)?.delete(entity);
    this.store.delete(entity);
  }

  addComponent(entity: Entity, component: Component): void {
    const row = this.store.get(entity);
    if (row === undefined) {
      throw new Error(`World.addComponent: entity ${entity} does not exist.`);
    }
    row.set(component._type, component);
    let set = this.byType.get(component._type);
    if (set === undefined) {
      set = new Set();
      this.byType.set(component._type, set);
    }
    set.add(entity);
  }

  removeComponent(entity: Entity, key: AnyComponentKey): void {
    this.store.get(entity)?.delete(key.type);
    this.byType.get(key.type)?.delete(entity);
  }

  get<T extends Component>(entity: Entity, key: ComponentKey<T>): T | undefined {
    const component = this.store.get(entity)?.get(key.type);
    // The store is keyed by _type and the key's type equals T['_type'], so the narrowing is
    // sound; this is the one place the ECS needs it.
    return component as T | undefined;
  }

  has(entity: Entity, key: AnyComponentKey): boolean {
    return this.store.get(entity)?.has(key.type) ?? false;
  }

  query(keys: readonly AnyComponentKey[]): Entity[] {
    if (keys.length === 0) return [...this.store.keys()];

    // Scan the smallest index set and check the others.
    let smallest: ReadonlySet<Entity> | undefined;
    for (const key of keys) {
      const set = this.byType.get(key.type) ?? NO_ENTITIES;
      if (smallest === undefined || set.size < smallest.size) smallest = set;
    }
    const result: Entity[] = [];
    for (const entity of smallest ?? NO_ENTITIES) {
      const row = this.store.get(entity);
      if (row !== undefined && keys.every((key) => row.has(key.type))) result.push(entity);
    }
    // Index sets keep insertion order of the component, not of the entity: sort so results
    // are deterministic (creation order) regardless of when components were added.
    return result.sort((a, b) => a - b);
  }
}
