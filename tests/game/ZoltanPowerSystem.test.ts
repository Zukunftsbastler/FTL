import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { crewNamed, loadGameData, placeIn, roomOf, setPower, spawnTestShip } from './ShipFixture.ts';
import { Crew, type CrewComponent } from '../../src/game/components/CrewComponent.ts';
import { Reactor } from '../../src/game/components/ReactorComponent.ts';
import { allocatePower } from '../../src/game/logic/PowerMath.ts';
import { ZoltanPowerSystem } from '../../src/game/systems/ZoltanPowerSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { BoarderComponent } from '../../src/game/components/BoarderComponent.ts';
import type { ShipRef } from '../../src/game/logic/ShipQueries.ts';

beforeAll(loadGameData);

/** Turns a crew member into a Zoltan. */
function makeZoltan(world: World, entity: Entity): void {
  const crew = world.get(entity, Crew);
  if (crew === undefined) throw new Error('not crew');
  const zoltan: CrewComponent = { ...crew, race: 'ZOLTAN' };
  world.addComponent(entity, zoltan);
}

describe('ZoltanPowerSystem', () => {
  let world: World;
  let player: ShipRef;
  let zoltan: Entity;

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    zoltan = crewNamed(world, 'Bex');
    makeZoltan(world, zoltan);
  });

  it('adds one bar to the system of the room the Zoltan stands in, and only while there', () => {
    const shields = roomOf(world, player, 'SHIELDS');
    setPower(shields.sys, 2);
    shields.sys.currentPower = 1;
    placeIn(world, zoltan, shields.entity);
    new ZoltanPowerSystem().update(world);
    expect(shields.sys.zoltanBonus).toBe(1);

    placeIn(world, zoltan, roomOf(world, player, 'MEDBAY').entity);
    new ZoltanPowerSystem().update(world);
    expect(shields.sys.zoltanBonus).toBe(0);
  });

  it('in a fully powered system the Zoltan bar frees a reactor bar', () => {
    const shields = roomOf(world, player, 'SHIELDS');
    const reactor = world.get(player.entity, Reactor);
    if (reactor === undefined) throw new Error('no reactor');
    setPower(shields.sys, 2);
    const freeBefore = reactor.currentPower;
    placeIn(world, zoltan, shields.entity);
    new ZoltanPowerSystem().update(world);
    new ZoltanPowerSystem().update(world); // stable from frame to frame
    expect(shields.sys.currentPower + shields.sys.zoltanBonus).toBe(2);
    expect(shields.sys.zoltanBonus).toBe(1);
    expect(reactor.currentPower).toBe(freeBefore + 1);
  });

  it('reactor power cannot be added on top of a Zoltan bar beyond capacity', () => {
    const shields = roomOf(world, player, 'SHIELDS');
    setPower(shields.sys, 2);
    shields.sys.currentPower = 1;
    placeIn(world, zoltan, shields.entity);
    new ZoltanPowerSystem().update(world);
    expect(allocatePower({ totalPower: 8, currentPower: 5 }, shields.sys)).toBe(false);
  });

  it('a Zoltan boarding the enemy ship powers nothing there', () => {
    const enemy = spawnTestShip(world, 'rebel_a', 'ENEMY');
    const enemyShields = roomOf(world, enemy, 'SHIELDS');
    setPower(enemyShields.sys, 2);
    enemyShields.sys.currentPower = 1;
    placeIn(world, zoltan, enemyShields.entity);
    const boarder: BoarderComponent = { _type: 'Boarder', homeShip: player.entity };
    world.addComponent(zoltan, boarder);
    new ZoltanPowerSystem().update(world);
    expect(enemyShields.sys.zoltanBonus).toBe(0);
  });
});
