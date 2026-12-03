import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { crewNamed, loadGameData, placeIn, roomOf, spawnTestShip } from './ShipFixture.ts';
import { Reactor } from '../../src/game/components/ReactorComponent.ts';
import { SystemPowerRequest } from '../../src/game/intents/SystemPowerRequest.ts';
import { applyIonStorm } from '../../src/game/logic/IonStorm.ts';
import { ION_LOCK_SECONDS, damageSystem, decayIon, ionizeSystem, repairSystem } from '../../src/game/logic/SystemDamage.ts';
import { upgradeSystem } from '../../src/game/logic/ShipUpgrades.ts';
import { systemPower } from '../../src/game/logic/SystemPower.ts';
import { PowerAllocationSystem } from '../../src/game/systems/PowerAllocationSystem.ts';
import { ZoltanPowerSystem } from '../../src/game/systems/ZoltanPowerSystem.ts';
import { EnemyAISystem } from '../../src/game/systems/EnemyAISystem.ts';
import type { ShipRef } from '../../src/game/logic/ShipQueries.ts';
import type { CrewComponent } from '../../src/game/components/CrewComponent.ts';
import { Crew } from '../../src/game/components/CrewComponent.ts';

beforeAll(loadGameData);

/** P1-20: sub-systems (PILOTING, SENSORS, DOORS) run on their intact bars, without reactor power. */
describe('sub-systems as in the original (P1-20)', () => {
  let world: World;
  let player: ShipRef;
  const reactor = () => {
    const r = world.get(player.entity, Reactor);
    if (r === undefined) throw new Error('no reactor');
    return r;
  };

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
  });

  it('PILOTING is powered at spawn without taking a reactor bar', () => {
    const piloting = roomOf(world, player, 'PILOTING');
    expect(piloting.sys.currentPower).toBe(piloting.sys.level);
    // The Kestrel's whole reactor goes to the panel systems: nothing is lost to PILOTING.
    const r = reactor();
    const panelPower = (['OXYGEN', 'SHIELDS', 'ENGINES', 'WEAPONS', 'MEDBAY', 'CLOAKING'] as const)
      .reduce((sum, type) => sum + roomOf(world, player, type).sys.currentPower, 0);
    expect(r.totalPower - r.currentPower).toBe(panelPower);
  });

  it('comes back after damage is repaired, and the reactor never changes', () => {
    const piloting = roomOf(world, player, 'PILOTING');
    const free = reactor().currentPower;
    damageSystem(world, piloting.entity, 1);
    expect(systemPower(world, player.entity, 'PILOTING')).toBe(0);
    expect(reactor().currentPower).toBe(free);
    repairSystem(world, piloting.entity, 1);
    expect(systemPower(world, player.entity, 'PILOTING')).toBe(1);
    expect(reactor().currentPower).toBe(free);
  });

  it('comes back when the ion lock wears off', () => {
    const piloting = roomOf(world, player, 'PILOTING');
    ionizeSystem(world, piloting.entity, 1);
    expect(piloting.sys.currentPower).toBe(0);
    decayIon(world, piloting.entity, ION_LOCK_SECONDS);
    expect(piloting.sys.currentPower).toBe(1);
  });

  it('an ion storm never takes power from PILOTING', () => {
    applyIonStorm(world, player.entity, true);
    expect(roomOf(world, player, 'PILOTING').sys.currentPower).toBe(1);
    applyIonStorm(world, player.entity, false);
    expect(roomOf(world, player, 'PILOTING').sys.currentPower).toBe(1);
  });

  it('an upgrade adds a powered bar', () => {
    player.ship.scrap = 999;
    const piloting = roomOf(world, player, 'PILOTING');
    expect(upgradeSystem(world, piloting.entity)).toBe(true);
    expect(piloting.sys).toMatchObject({ level: 2, maxCapacity: 2, currentPower: 2 });
  });

  it('power requests and Zoltans leave it alone', () => {
    const piloting = roomOf(world, player, 'PILOTING');
    const free = reactor().currentPower;
    world.emit(SystemPowerRequest, { systemEntity: piloting.entity, delta: -1 });
    world.flushEvents();
    new PowerAllocationSystem().update(world);
    expect(piloting.sys.currentPower).toBe(1);

    const ari = crewNamed(world, 'Ari');
    const crew = world.get(ari, Crew);
    if (crew === undefined) throw new Error('no crew');
    const zoltan: CrewComponent = { ...crew, race: 'ZOLTAN' };
    world.addComponent(ari, zoltan);
    placeIn(world, ari, piloting.entity);
    new ZoltanPowerSystem().update(world);
    expect(piloting.sys.zoltanBonus).toBe(0);
    expect(reactor().currentPower).toBe(free);
  });
});

/** P1-21: the enemy AI puts repaired, ion-freed and storm-returned bars back into use. */
describe('enemy re-powering (P1-21)', () => {
  let world: World;
  let enemy: ShipRef;
  beforeEach(() => {
    world = createTestWorld();
    spawnTestShip(world, 'kestrel_a', 'PLAYER');
    enemy = spawnTestShip(world, 'rebel_a', 'ENEMY');
  });

  it('a repaired system is powered again', () => {
    const shields = roomOf(world, enemy, 'SHIELDS');
    const before  = shields.sys.currentPower;
    expect(before).toBeGreaterThan(0);
    damageSystem(world, shields.entity, shields.sys.level);
    expect(shields.sys.currentPower).toBe(0);
    repairSystem(world, shields.entity, shields.sys.level);
    new EnemyAISystem().update(world);
    expect(shields.sys.currentPower).toBe(before);
  });

  it('an ionized system is powered again once the ion wears off', () => {
    const oxygen = roomOf(world, enemy, 'OXYGEN');
    ionizeSystem(world, oxygen.entity, 1);
    expect(oxygen.sys.currentPower).toBe(0);
    decayIon(world, oxygen.entity, ION_LOCK_SECONDS);
    new EnemyAISystem().update(world);
    expect(oxygen.sys.currentPower).toBe(1);
  });

  it('bars a storm returns go back to the systems; spare power fills by priority', () => {
    const reactor = world.get(enemy.entity, Reactor);
    if (reactor === undefined) throw new Error('no reactor');
    const powered = () => (['OXYGEN', 'SHIELDS', 'WEAPONS', 'ENGINES'] as const)
      .map((t) => roomOf(world, enemy, t).sys.currentPower);
    const before = powered();
    applyIonStorm(world, enemy.entity, true);
    new EnemyAISystem().update(world);
    applyIonStorm(world, enemy.entity, false);
    new EnemyAISystem().update(world);
    expect(powered()).toEqual(before);
  });
});
