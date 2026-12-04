import { beforeAll, describe, it, expect, beforeEach } from 'vitest';
import { loadGameData } from './ShipFixture.ts';
import weaponsJson from '../../data/weapons.json';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import { applyCombatReward, applyEventReward } from '../../src/game/logic/RewardApplier.ts';
import { REBEL_ADVANCE } from '../../src/game/logic/StarMapNavigation.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';

function spawnPlayerShip(world: World, augments: string[] = []): { entity: Entity; ship: ShipComponent } {
  const entity = world.createEntity();
  const ship: ShipComponent = {
    _type: 'Ship', id: 'test', name: 'Test', maxHull: 30, currentHull: 20,
    fuel: 5, scrap: 10, missiles: 3, droneParts: 1, cargoWeapons: [], evasion: 0, augments,
    ftlCharge: 0,
  };
  const faction: FactionComponent = { _type: 'Faction', id: 'PLAYER' };
  world.addComponent(entity, ship);
  world.addComponent(entity, faction);
  return { entity, ship };
}

function spawnSystem(world: World, shipEntity: Entity, type: SystemComponent['type']): SystemComponent {
  const e = world.createEntity();
  const sys: SystemComponent = {
    _type: 'System', type, level: 2, maxCapacity: 2, currentPower: 0, roomId: 0,
    damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
  };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, sys);
  world.addComponent(e, owner);
  return sys;
}

beforeAll(loadGameData);

describe('applyEventReward', () => {
  let world: World;
  beforeEach(() => {
    world = createTestWorld();
  });

  it('adds resources, applying scrap_recovery_arm (+10 % per stack)', () => {
    const { ship } = spawnPlayerShip(world, ['scrap_recovery_arm', 'scrap_recovery_arm']);
    applyEventReward(world, { scrap: 10, fuel: 2, missiles: -1 });
    expect(ship.scrap).toBe(10 + 12);
    expect(ship.fuel).toBe(7);
    expect(ship.missiles).toBe(2);
  });

  it('clamps hull repair to [0, maxHull]', () => {
    const { ship } = spawnPlayerShip(world);
    applyEventReward(world, { hullRepair: 50 });
    expect(ship.currentHull).toBe(30);
    applyEventReward(world, { hullRepair: -100 });
    expect(ship.currentHull).toBe(0);
  });

  // P1-24: event data gave drone parts and random weapons that were never applied.
  it('adds drone parts and a random weapon from weapons.json', () => {
    const { ship } = spawnPlayerShip(world);
    applyEventReward(world, { droneParts: 2, randomWeapon: true });
    expect(ship.droneParts).toBe(3);
    expect(ship.cargoWeapons).toHaveLength(1);
    expect(weaponsJson.map((w) => w.id)).toContain(ship.cargoWeapons[0]);
  });

  it('puts a weapon into cargo and remembers the first loot for the tutorial', () => {
    const { ship } = spawnPlayerShip(world);
    applyEventReward(world, { weaponId: 'laser_1' });
    applyEventReward(world, { weaponId: 'laser_2' });
    expect(ship.cargoWeapons).toEqual(['laser_1', 'laser_2']);
    expect(world.resource(Run).tutorialFirstLootWeaponId).toBe('laser_1');
  });

  it('damages the named player system', () => {
    const { entity } = spawnPlayerShip(world);
    const shields = spawnSystem(world, entity, 'SHIELDS');
    const engines = spawnSystem(world, entity, 'ENGINES');
    applyEventReward(world, { systemDamage: { SHIELDS: 2 } });
    expect(shields.damageAmount).toBe(2);
    expect(shields.maxCapacity).toBe(0);
    expect(engines.damageAmount).toBe(0);
  });

  it('applies map effects to the star map', () => {
    spawnPlayerShip(world);
    const run = world.resource(Run);
    run.starMap = {
      sector: null, currentNodeId: 0, rebelFleetX: 100, edges: [[0, 1]],
      nodes: [
        { id: 0, x: 0,  y: 0, label: 'START', isExit: false, hazard: null, visibility: 'VISITED', nodeType: 'EVENT' },
        { id: 1, x: 50, y: 0, label: 'EXIT',  isExit: true,  hazard: null, visibility: 'HIDDEN',  nodeType: 'EVENT' },
      ],
    };
    applyEventReward(world, { revealMap: true, delayRebels: 1 });
    expect(run.starMap.nodes.map((n) => n.visibility)).toEqual(['VISITED', 'VISIBLE']);
    expect(run.starMap.rebelFleetX).toBe(100 - REBEL_ADVANCE);
    applyEventReward(world, { fleetAdvancement: 2 });
    expect(run.starMap.rebelFleetX).toBe(100 + REBEL_ADVANCE);
  });
});

describe('applyCombatReward', () => {
  it('adds all resources and the dropped weapon', () => {
    const world = createTestWorld();
    const { ship } = spawnPlayerShip(world);
    applyCombatReward(world, { scrap: 20, fuel: 1, missiles: 2, droneParts: 3, weaponId: 'ion_1' });
    expect(ship).toMatchObject({ scrap: 30, fuel: 6, missiles: 5, droneParts: 4, cargoWeapons: ['ion_1'] });
    expect(world.resource(Run).tutorialFirstLootWeaponId).toBe('ion_1');
  });
});
