import { describe, expect, it } from 'vitest';
import { resourceKey } from '../../src/engine/ResourceKey';
import { World } from '../../src/engine/World';

interface Counter { n: number }
const CounterRes = resourceKey<Counter>('Counter');

describe('World resources', () => {
  it('returns the stored resource by key', () => {
    const world = new World();
    world.setResource(CounterRes, { n: 1 });
    world.resource(CounterRes).n += 1;
    expect(world.resource(CounterRes).n).toBe(2);
  });

  it('setResource replaces the whole resource (a clean reset)', () => {
    const world = new World();
    world.setResource(CounterRes, { n: 5 });
    world.setResource(CounterRes, { n: 0 });
    expect(world.resource(CounterRes)).toEqual({ n: 0 });
  });

  it('throws for a resource that was never set', () => {
    expect(() => new World().resource(CounterRes)).toThrow(/Counter/);
  });
});
