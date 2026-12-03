import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { REACTOR_MAX_POWER, SYSTEM_UPGRADE_COSTS } from '../../src/game/data/SystemUpgrades.ts';
import { reactorUpgradeCost, systemUpgradeCost, upgradeReactor, upgradeSystem } from '../../src/game/logic/ShipUpgrades.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { ReactorComponent } from '../../src/game/components/ReactorComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';

function spawnShip(world: World, faction: FactionComponent['id'], scrap: number): { entity: Entity; ship: ShipComponent; reactor: ReactorComponent } {
  const entity = world.createEntity();
  const ship: ShipComponent = {
    _type: 'Ship', id: 't', name: 't', maxHull: 30, currentHull: 30, fuel: 0, scrap, missiles: 0,
    droneParts: 0, cargoWeapons: [], evasion: 0, augments: [], ftlCharge: 0,
  };
  const fac: FactionComponent = { _type: 'Faction', id: faction };
  const reactor: ReactorComponent = { _type: 'Reactor', totalPower: 8, currentPower: 2, stormLocked: 0 };
  world.addComponent(entity, ship);
  world.addComponent(entity, fac);
  world.addComponent(entity, reactor);
  return { entity, ship, reactor };
}

function spawnSystem(world: World, shipEntity: Entity, type: SystemComponent['type'], level: number): { entity: Entity; sys: SystemComponent } {
  const entity = world.createEntity();
  const sys: SystemComponent = {
    _type: 'System', type, level, maxCapacity: level, currentPower: 0, roomId: 0, damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
  };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(entity, sys);
  world.addComponent(entity, owner);
  return { entity, sys };
}

describe('ship upgrades', () => {
  let world: World;
  let player: ReturnType<typeof spawnShip>;
  beforeEach(() => {
    world  = createTestWorld();
    player = spawnShip(world, 'PLAYER', 100);
  });

  it('a system level costs scrap and adds capacity, not power', () => {
    const { entity, sys } = spawnSystem(world, player.entity, 'SHIELDS', 2);
    expect(systemUpgradeCost(sys)).toBe(SYSTEM_UPGRADE_COSTS.SHIELDS[1]);
    expect(upgradeSystem(world, entity)).toBe(true);
    expect(sys).toMatchObject({ level: 3, maxCapacity: 3, currentPower: 0 });
    expect(player.ship.scrap).toBe(100 - SYSTEM_UPGRADE_COSTS.SHIELDS[1]);
  });

  it('a damaged system keeps its damage bars', () => {
    const { entity, sys } = spawnSystem(world, player.entity, 'ENGINES', 3);
    sys.damageAmount = 2;
    sys.maxCapacity  = 1;
    upgradeSystem(world, entity);
    expect(sys).toMatchObject({ level: 4, maxCapacity: 2 });
  });

  it('refuses at maximum level, without scrap and for enemy systems', () => {
    const o2 = spawnSystem(world, player.entity, 'OXYGEN', 3);
    expect(systemUpgradeCost(o2.sys)).toBeNull();
    expect(upgradeSystem(world, o2.entity)).toBe(false);

    const enemy = spawnShip(world, 'ENEMY', 999);
    const enemyShields = spawnSystem(world, enemy.entity, 'SHIELDS', 1);
    expect(upgradeSystem(world, enemyShields.entity)).toBe(false);

    player.ship.scrap = 10;
    const weapons = spawnSystem(world, player.entity, 'WEAPONS', 1);
    expect(upgradeSystem(world, weapons.entity)).toBe(false);
    expect(weapons.sys.level).toBe(1);
    expect(player.ship.scrap).toBe(10);
  });

  it('a reactor bar adds free power; prices rise every five bars; capped', () => {
    expect(reactorUpgradeCost(player.reactor)).toBe(30);
    expect(upgradeReactor(world)).toBe(true);
    expect(player.reactor).toMatchObject({ totalPower: 9, currentPower: 3 });
    expect(player.ship.scrap).toBe(70);
    player.reactor.totalPower = 10;
    expect(reactorUpgradeCost(player.reactor)).toBe(35);
    player.reactor.totalPower = REACTOR_MAX_POWER;
    expect(reactorUpgradeCost(player.reactor)).toBeNull();
    expect(upgradeReactor(world)).toBe(false);
  });

  it('every system type has a price list (max level 3 or 8)', () => {
    for (const costs of Object.values(SYSTEM_UPGRADE_COSTS)) {
      expect([2, 7]).toContain(costs.length);
      expect([...costs]).toEqual([...costs].sort((a, b) => a - b));
    }
  });
});
