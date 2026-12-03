import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { frame, loadGameData, spawnTestShip } from './ShipFixture.ts';
import { Owner } from '../../src/game/components/OwnerComponent.ts';
import { Projectile } from '../../src/game/components/ProjectileComponent.ts';
import { Room } from '../../src/game/components/RoomComponent.ts';
import { Reactor } from '../../src/game/components/ReactorComponent.ts';
import { System } from '../../src/game/components/SystemComponent.ts';
import { ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import { HazardSystem } from '../../src/game/systems/HazardSystem.ts';
import type { HazardType } from '../../src/game/data/StarMap.ts';

beforeAll(loadGameData);
afterEach(() => { vi.restoreAllMocks(); });

describe('HazardSystem', () => {
  let world: World;
  let player: ShipRef;
  let enemy: ShipRef;
  const atBeacon = (hazard: HazardType | null): void => {
    world.resource(Run).starMap = {
      sector: null, edges: [], currentNodeId: 0, rebelFleetX: 0,
      nodes: [{ id: 0, x: 0, y: 0, label: 'B', isExit: false, hazard, visibility: 'VISITED', nodeType: 'COMBAT' }],
    };
  };
  const run = (hazards: HazardSystem, seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) { frame(0.1); hazards.update(world); }
  };
  const burningRooms = (ship: ShipRef): number =>
    ownedBy(world, ship.entity, [Room]).filter((e) => world.get(e, Room)?.hasFire === true).length;

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    enemy  = spawnTestShip(world, 'rebel_a', 'ENEMY');
  });

  it('asteroids fly at rooms of both ships', () => {
    atBeacon('ASTEROIDS');
    const targets = new Set<number>();
    const hazards = new HazardSystem();
    for (const roll of [0.1, 0.9]) { // first pick: player ship, then the enemy
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      run(hazards, 7.1);
    }
    for (const p of world.query([Projectile])) {
      const target = world.get(p, Projectile)?.targetRoomEntity;
      if (target !== undefined) targets.add(world.get(target, Owner)?.shipEntity ?? -1);
    }
    expect(targets).toEqual(new Set([player.entity, enemy.entity]));
  });

  it('a solar flare sets rooms on fire on both ships', () => {
    atBeacon('SOLAR_FLARE');
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const hazards = new HazardSystem();
    run(hazards, 20.1);
    expect(burningRooms(player)).toBe(1);
    expect(burningRooms(enemy)).toBe(1);
  });

  it('an ion storm halves both reactors, taking power from systems, and ends with the beacon', () => {
    atBeacon('ION_STORM');
    const reactor = world.get(player.entity, Reactor);
    if (reactor === undefined) throw new Error('no reactor');
    const allocated = (): number => reactor.totalPower - reactor.currentPower - reactor.stormLocked;
    reactor.totalPower = 8;
    reactor.currentPower = 1; // 7 bars in systems
    reactor.stormLocked = 0;
    const powerBefore = ownedBy(world, player.entity, [System])
      .reduce((sum, e) => sum + (world.get(e, System)?.currentPower ?? 0), 0);

    run(new HazardSystem(), 0.1);
    expect(reactor.stormLocked).toBe(4);
    expect(reactor.currentPower).toBe(0);
    expect(allocated()).toBe(4);
    const powerAfter = ownedBy(world, player.entity, [System])
      .reduce((sum, e) => sum + (world.get(e, System)?.currentPower ?? 0), 0);
    expect(powerAfter).toBe(powerBefore - 3);
    expect(world.get(enemy.entity, Reactor)?.stormLocked).toBeGreaterThan(0);

    atBeacon(null);
    run(new HazardSystem(), 0.1);
    expect(reactor.stormLocked).toBe(0);
    expect(reactor.currentPower).toBe(4);
  });

  it('a beacon without hazard does nothing', () => {
    atBeacon(null);
    run(new HazardSystem(), 40);
    expect(world.query([Projectile])).toHaveLength(0);
    expect(burningRooms(player) + burningRooms(enemy)).toBe(0);
  });
});
