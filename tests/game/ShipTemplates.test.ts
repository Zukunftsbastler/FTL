import { isSubsystem } from '../../src/game/logic/SystemPower.ts';
import { STORE_SYSTEM_TYPES } from '../../src/game/world/StoreGenerator.ts';
import { describe, expect, it } from 'vitest';
import shipsJson from '../../data/ships.json';
import { unreachableRooms } from './ShipConnectivity.ts';
import type { ShipTemplate } from '../../src/game/data/ShipTemplate.ts';

const ships: ShipTemplate[] = shipsJson as ShipTemplate[];

describe('data/ships.json', () => {
  // As in the original: every crewed ship has life support (only automated ships do without).
  it.each(ships.filter((s) => s.startingCrew.length > 0).map((s) => [s.id, s] as const))(
    '%s (crewed) has an OXYGEN room and system',
    (_id, ship) => {
      expect(ship.rooms.some((r) => r.system === 'OXYGEN')).toBe(true);
      expect(ship.systems.some((s) => s.type === 'OXYGEN')).toBe(true);
    },
  );

  // As in the original: every ship has a cockpit; crewed ships start with someone to man it.
  it.each(ships.map((s) => [s.id, s] as const))('%s has a PILOTING room and system', (_id, ship) => {
    expect(ship.rooms.some((r) => r.system === 'PILOTING')).toBe(true);
    expect(ship.systems.some((s) => s.type === 'PILOTING')).toBe(true);
    expect(ship.startingCrew.length > 0 || ship.automated === true).toBe(true);
  });

  it.each(ships.map((s) => [s.id, s] as const))('%s: every room is reachable through doors', (_id, ship) => {
    expect(unreachableRooms(ship)).toEqual([]);
  });

  it.each(ships.map((s) => [s.id, s] as const))('%s matches the ShipTemplate schema', (_id, ship) => {
    expect(Array.isArray(ship.rooms)).toBe(true);
    expect(Array.isArray(ship.doors)).toBe(true);
    expect(Array.isArray(ship.systems)).toBe(true);
    expect(typeof ship.startingReactorPower).toBe('number');
    expect(typeof ship.maxHull).toBe('number');
    for (const sys of ship.systems) expect(ship.rooms.some((r) => r.system === sys.type)).toBe(true);
  });

  // P1-23: as in the original, a player ship has a room for every system the store sells.
  it.each(ships.filter((s) => s.playable).map((s) => [s.id, s] as const))(
    '%s (playable) has a room for every system the store sells',
    (_id, ship) => {
      for (const type of STORE_SYSTEM_TYPES) expect(ship.rooms.some((r) => r.system === type), type).toBe(true);
    },
  );

  it.each(ships.map((s) => [s.id, s] as const))('%s: at most one room per system', (_id, ship) => {
    const slots = ship.rooms.flatMap((r) => r.system ?? []);
    expect(new Set(slots).size).toBe(slots.length);
  });

  it.each(ships.filter((s) => s.startingCrew.length > 0 && !s.playable).map((s) => [s.id, s] as const))(
    '%s (crewed enemy): reactor powers all its systems',
    (_id, ship) => {
      // Sub-systems (PILOTING …) need no reactor power.
      const needed = ship.systems.filter((s) => !isSubsystem(s.type)).reduce((sum, s) => sum + s.level, 0);
      expect(ship.startingReactorPower).toBeGreaterThanOrEqual(needed);
    },
  );
});
