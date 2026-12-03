import { describe, expect, it } from 'vitest';
import { eventKey } from '../../src/engine/EventKey';
import { World } from '../../src/engine/World';

interface PingEvent { readonly n: number }
interface PongEvent { readonly s: string }
const Ping = eventKey<PingEvent>('Ping');
const Pong = eventKey<PongEvent>('Pong');

describe('World events', () => {
  it('an emitted event is readable only after the frame flush', () => {
    const world = new World();
    world.emit(Ping, { n: 1 });
    expect(world.read(Ping)).toEqual([]);
    world.flushEvents();
    expect(world.read(Ping)).toEqual([{ n: 1 }]);
  });

  it('every reader sees the event for exactly one frame', () => {
    const world = new World();
    world.emit(Ping, { n: 1 });
    world.flushEvents();
    expect(world.read(Ping)).toHaveLength(1);
    expect(world.read(Ping)).toHaveLength(1); // a second reader in the same frame
    world.flushEvents();
    expect(world.read(Ping)).toEqual([]);
  });

  it('keeps emit order and separates event types', () => {
    const world = new World();
    world.emit(Ping, { n: 1 });
    world.emit(Pong, { s: 'a' });
    world.emit(Ping, { n: 2 });
    world.flushEvents();
    expect(world.read(Ping).map((e) => e.n)).toEqual([1, 2]);
    expect(world.read(Pong)).toEqual([{ s: 'a' }]);
  });

  it('events emitted while reading land in the next frame', () => {
    const world = new World();
    world.emit(Ping, { n: 1 });
    world.flushEvents();
    for (const e of world.read(Ping)) world.emit(Ping, { n: e.n + 1 });
    expect(world.read(Ping)).toEqual([{ n: 1 }]);
    world.flushEvents();
    expect(world.read(Ping)).toEqual([{ n: 2 }]);
  });
});
