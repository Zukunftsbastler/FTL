import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { crewNamed, frame, loadGameData, placeIn, roomOf, setPower, spawnTestShip } from './ShipFixture.ts';
import { Reactor, type ReactorComponent } from '../../src/game/components/ReactorComponent.ts';
import { Room } from '../../src/game/components/RoomComponent.ts';
import { upgradeSystem } from '../../src/game/logic/ShipUpgrades.ts';
import { ION_LOCK_SECONDS, damageSystem, decayIon, ionizeSystem, repairSystem } from '../../src/game/logic/SystemDamage.ts';
import { OxygenSystem } from '../../src/game/systems/OxygenSystem.ts';
import { RepairSystem } from '../../src/game/systems/RepairSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';
import type { ShipRef } from '../../src/game/logic/ShipQueries.ts';

beforeAll(loadGameData);

describe('system damage as in the original (P1-17)', () => {
  let world: World;
  let player: ShipRef;
  let shields: { entity: Entity; sys: SystemComponent };
  let reactor: ReactorComponent;

  beforeEach(() => {
    world   = createTestWorld();
    player  = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    shields = roomOf(world, player, 'SHIELDS');
    setPower(shields.sys, 4);
    const r = world.get(player.entity, Reactor);
    if (r === undefined) throw new Error('no reactor');
    reactor = r;
  });

  it('each damage point breaks a bar; power above the capacity goes back to the reactor', () => {
    const free = reactor.currentPower;
    damageSystem(world, shields.entity, 1);
    expect(shields.sys.maxCapacity).toBe(3);
    expect(shields.sys.currentPower).toBe(3);
    expect(reactor.currentPower).toBe(free + 1);
    damageSystem(world, shields.entity, 9);
    expect(shields.sys.damageAmount).toBe(4); // capped at the number of bars
    expect(shields.sys.maxCapacity).toBe(0);
  });

  it('a bar comes back only when it is fully repaired', () => {
    damageSystem(world, shields.entity, 2);
    repairSystem(world, shields.entity, 0.5);
    expect(shields.sys.maxCapacity).toBe(2);
    repairSystem(world, shields.entity, 0.5);
    expect(shields.sys.maxCapacity).toBe(3);
    expect(shields.sys.currentPower).toBe(2); // repaired bars are not powered automatically
  });

  it('ion damage locks bars for 5 s each and a new hit restarts the timer', () => {
    ionizeSystem(world, shields.entity, 2);
    expect(shields.sys.maxCapacity).toBe(2);
    expect(shields.sys.currentPower).toBe(2);
    decayIon(world, shields.entity, ION_LOCK_SECONDS - 0.1);
    expect(shields.sys.ionDamage).toBe(2);
    ionizeSystem(world, shields.entity, 1);         // restart
    decayIon(world, shields.entity, ION_LOCK_SECONDS);
    expect(shields.sys.ionDamage).toBe(2);
    decayIon(world, shields.entity, 2 * ION_LOCK_SECONDS);
    expect(shields.sys.ionDamage).toBe(0);
    expect(shields.sys.ionTimer).toBe(0);
    expect(shields.sys.maxCapacity).toBe(4);
  });

  it('crew repair physical damage but not ion damage', () => {
    placeIn(world, crewNamed(world, 'Bex'), shields.entity);
    ionizeSystem(world, shields.entity, 1);
    frame(0.1);
    new RepairSystem().update(world);
    expect(shields.sys.ionDamage).toBe(1);

    damageSystem(world, shields.entity, 1);
    for (let i = 0; i < 20; i++) { frame(0.1); new RepairSystem().update(world); }
    expect(shields.sys.damageAmount).toBe(0);
    expect(shields.sys.maxCapacity).toBe(3); // the ion bar is still locked
  });

  it('fire breaks whole bars, one every 2 s', () => {
    const room = world.get(shields.entity, Room);
    if (room === undefined) throw new Error('no room');
    room.hasFire = true;
    room.fireHealth = 100;
    const oxygen = new OxygenSystem();
    for (let i = 0; i < 19; i++) { frame(0.1); oxygen.update(world); }
    expect(shields.sys.maxCapacity).toBe(4);
    for (let i = 0; i < 2; i++) { frame(0.1); oxygen.update(world); }
    expect(shields.sys.damageAmount).toBe(1);
    expect(shields.sys.maxCapacity).toBe(3);
  });

  it('an upgrade adds a working bar to a damaged system', () => {
    damageSystem(world, shields.entity, 1);
    player.ship.scrap = 1000;
    expect(upgradeSystem(world, shields.entity)).toBe(true);
    expect(shields.sys.level).toBe(5);
    expect(shields.sys.maxCapacity).toBe(4);
  });
});
