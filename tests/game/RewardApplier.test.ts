import { describe, it, expect, beforeEach } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { Run, createRunState } from '../../src/game/resources/RunState.ts';
import { applyCombatReward, applyEventReward } from '../../src/game/logic/RewardApplier.ts';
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
    _type: 'System', type, level: 1, maxCapacity: 2, currentPower: 0, roomId: 0,
    damageAmount: 0, zoltanBonus: 0,
  };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, sys);
  world.addComponent(e, owner);
  return sys;
}

const noMap = { revealAllNodes: () => {}, delayRebels: () => {}, advanceRebels: () => {} };

describe('applyEventReward', () => {
  let world: World;
  beforeEach(() => {
    world = new World();
    world.setResource(Run, createRunState());
  });

  it('adds resources, applying scrap_recovery_arm (+10 % per stack)', () => {
    const { ship } = spawnPlayerShip(world, ['scrap_recovery_arm', 'scrap_recovery_arm']);
    applyEventReward(world, { scrap: 10, fuel: 2, missiles: -1 }, noMap);
    expect(ship.scrap).toBe(10 + 12);
    expect(ship.fuel).toBe(7);
    expect(ship.missiles).toBe(2);
  });

  it('clamps hull repair to [0, maxHull]', () => {
    const { ship } = spawnPlayerShip(world);
    applyEventReward(world, { hullRepair: 50 }, noMap);
    expect(ship.currentHull).toBe(30);
    applyEventReward(world, { hullRepair: -100 }, noMap);
    expect(ship.currentHull).toBe(0);
  });

  it('puts a weapon into cargo and remembers the first loot for the tutorial', () => {
    const { ship } = spawnPlayerShip(world);
    applyEventReward(world, { weaponId: 'laser_1' }, noMap);
    applyEventReward(world, { weaponId: 'laser_2' }, noMap);
    expect(ship.cargoWeapons).toEqual(['laser_1', 'laser_2']);
    expect(world.resource(Run).tutorialFirstLootWeaponId).toBe('laser_1');
  });

  it('damages the named player system', () => {
    const { entity } = spawnPlayerShip(world);
    const shields = spawnSystem(world, entity, 'SHIELDS');
    const engines = spawnSystem(world, entity, 'ENGINES');
    applyEventReward(world, { systemDamage: { SHIELDS: 2 } }, noMap);
    expect(shields.damageAmount).toBe(2);
    expect(engines.damageAmount).toBe(0);
  });

  it('forwards map effects', () => {
    spawnPlayerShip(world);
    const calls: string[] = [];
    applyEventReward(world, { revealMap: true, delayRebels: 2, fleetAdvancement: 1 }, {
      revealAllNodes: () => calls.push('reveal'),
      delayRebels:    (n) => calls.push(`delay ${n}`),
      advanceRebels:  (n) => calls.push(`advance ${n}`),
    });
    expect(calls).toEqual(['reveal', 'delay 2', 'advance 1']);
  });
});

describe('applyCombatReward', () => {
  it('adds all resources and the dropped weapon', () => {
    const world = new World();
    world.setResource(Run, createRunState());
    const { ship } = spawnPlayerShip(world);
    applyCombatReward(world, { scrap: 20, fuel: 1, missiles: 2, droneParts: 3, weaponId: 'ion_1' });
    expect(ship).toMatchObject({ scrap: 30, fuel: 6, missiles: 5, droneParts: 4, cargoWeapons: ['ion_1'] });
    expect(world.resource(Run).tutorialFirstLootWeaponId).toBe('ion_1');
  });
});
