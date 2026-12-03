import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { frame, loadGameData, roomOf, setPower, spawnTestShip } from './ShipFixture.ts';
import { Door } from '../../src/game/components/DoorComponent.ts';
import { Oxygen, type OxygenComponent } from '../../src/game/components/OxygenComponent.ts';
import { Room, type RoomComponent } from '../../src/game/components/RoomComponent.ts';
import { ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import { OxygenSystem, roomsTouch } from '../../src/game/systems/OxygenSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';

beforeAll(loadGameData);
afterEach(() => { vi.restoreAllMocks(); });

describe('OxygenSystem', () => {
  let world: World;
  let player: ShipRef;
  let oxygen: OxygenSystem;
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) { frame(0.1); oxygen.update(world); }
  };
  const roomEntity = (type: SystemComponent['type']): Entity => roomOf(world, player, type).entity;
  const o2 = (entity: Entity): OxygenComponent => {
    const c = world.get(entity, Oxygen);
    if (c === undefined) throw new Error('room without oxygen');
    return c;
  };
  const room = (entity: Entity): RoomComponent => {
    const c = world.get(entity, Room);
    if (c === undefined) throw new Error('not a room');
    return c;
  };
  const allRooms = (): Entity[] => ownedBy(world, player.entity, [Room, Oxygen]);

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    oxygen = new OxygenSystem();
    for (const door of ownedBy(world, player.entity, [Door])) {
      const d = world.get(door, Door);
      if (d !== undefined) d.isOpen = false;
    }
  });

  it('powered life support refills 8 % per bar per second; unpowered, air slowly goes stale', () => {
    const shields = roomEntity('SHIELDS');
    o2(shields).level = 50;
    setPower(roomOf(world, player, 'OXYGEN').sys, 1);
    run(1);
    expect(o2(shields).level).toBeCloseTo(58, 6);
    roomOf(world, player, 'OXYGEN').sys.currentPower = 0;
    run(1);
    expect(o2(shields).level).toBeCloseTo(56, 6);
  });

  it('a breach drains the room even with life support on', () => {
    const shields = roomEntity('SHIELDS');
    setPower(roomOf(world, player, 'OXYGEN').sys, 1);
    room(shields).hasBreach = true;
    run(1);
    expect(o2(shields).level).toBeLessThan(100);
  });

  it('an open door evens out two rooms', () => {
    const piloting = roomEntity('PILOTING');
    const shields  = roomEntity('SHIELDS');
    o2(piloting).level = 100;
    o2(shields).level  = 0;
    for (const door of ownedBy(world, player.entity, [Door])) {
      const d = world.get(door, Door);
      if (d !== undefined && d.roomA === room(piloting).roomId && d.roomB === room(shields).roomId) d.isOpen = true;
    }
    setPower(roomOf(world, player, 'OXYGEN').sys, 0);
    run(5);
    expect(Math.abs(o2(piloting).level - o2(shields).level)).toBeLessThan(5);
  });

  it('an open airlock vents the room to vacuum despite life support', () => {
    const piloting = roomEntity('PILOTING');
    setPower(roomOf(world, player, 'OXYGEN').sys, 2);
    for (const door of ownedBy(world, player.entity, [Door])) {
      const d = world.get(door, Door);
      if (d !== undefined && d.roomB === 'SPACE' && d.roomA === room(piloting).roomId) d.isOpen = true;
    }
    run(5);
    expect(o2(piloting).level).toBeLessThan(1);
  });

  it('fire eats the air and goes out in vacuum; it never damages the hull', () => {
    const medbay = roomEntity('MEDBAY');
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // no spreading
    setPower(roomOf(world, player, 'OXYGEN').sys, 0);
    room(medbay).hasFire = true;
    room(medbay).fireHealth = 100;
    const hull = player.ship.currentHull;
    run(12);
    expect(o2(medbay).level).toBe(0);
    expect(room(medbay).hasFire).toBe(false);
    expect(player.ship.currentHull).toBe(hull);
  });

  it('fire spreads only to rooms that share a wall', () => {
    const medbay = roomEntity('MEDBAY');
    vi.spyOn(Math, 'random').mockReturnValue(0); // always spread, to the first candidate
    room(medbay).hasFire = true;
    room(medbay).fireHealth = 100;
    run(0.1);
    const burning = allRooms().filter((e) => room(e).hasFire && e !== medbay);
    expect(burning).toEqual([roomEntity('WEAPONS')]);
    expect(roomsTouch(room(medbay), room(roomEntity('ENGINES')))).toBe(false); // corners only
    expect(roomsTouch(room(medbay), room(roomEntity('CLOAKING')))).toBe(true);
  });
});
