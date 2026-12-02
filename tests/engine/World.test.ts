import { describe, expect, it } from 'vitest';
import { componentKey } from '../../src/engine/ComponentKey';
import { World } from '../../src/engine/World';

interface HealthComponent { readonly _type: 'Health'; hp: number }
interface TagComponent    { readonly _type: 'Tag' }
const Health = componentKey<HealthComponent>('Health');
const Tag    = componentKey<TagComponent>('Tag');

describe('World', () => {
  it('get returns the typed component, undefined when missing', () => {
    const world = new World();
    const e = world.createEntity();
    const health: HealthComponent = { _type: 'Health', hp: 5 };
    world.addComponent(e, health);
    expect(world.get(e, Health)?.hp).toBe(5);
    expect(world.get(e, Tag)).toBeUndefined();
    expect(world.has(e, Health)).toBe(true);
    expect(world.has(e, Tag)).toBe(false);
  });

  it('query returns entities that own every listed component, in creation order', () => {
    const world = new World();
    const a = world.createEntity();
    const b = world.createEntity();
    const c = world.createEntity();
    world.addComponent(c, { _type: 'Tag' });
    world.addComponent(a, { _type: 'Tag' });
    const hp = (): HealthComponent => ({ _type: 'Health', hp: 1 });
    world.addComponent(a, hp());
    world.addComponent(c, hp());
    world.addComponent(b, hp());
    expect(world.query([Health])).toEqual([a, b, c]);
    expect(world.query([Tag, Health])).toEqual([a, c]);
  });

  it('removeComponent and destroyEntity update query results', () => {
    const world = new World();
    const a = world.createEntity();
    const b = world.createEntity();
    world.addComponent(a, { _type: 'Tag' });
    world.addComponent(b, { _type: 'Tag' });
    world.removeComponent(a, Tag);
    expect(world.query([Tag])).toEqual([b]);
    world.destroyEntity(b);
    expect(world.query([Tag])).toEqual([]);
    expect(world.get(b, Tag)).toBeUndefined();
  });

  it('adding a component to a destroyed entity throws', () => {
    const world = new World();
    const e = world.createEntity();
    world.destroyEntity(e);
    expect(() => world.addComponent(e, { _type: 'Tag' })).toThrow();
  });

  it('query is a snapshot: destroying entities while iterating is safe', () => {
    const world = new World();
    for (let i = 0; i < 3; i++) world.addComponent(world.createEntity(), { _type: 'Tag' });
    let visited = 0;
    for (const e of world.query([Tag])) { world.destroyEntity(e); visited++; }
    expect(visited).toBe(3);
    expect(world.query([Tag])).toEqual([]);
  });
});
