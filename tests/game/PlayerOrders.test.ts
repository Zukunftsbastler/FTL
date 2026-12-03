import { describe, expect, it } from 'vitest';
import { Weapon } from '../../src/game/components/WeaponComponent.ts';
import { WeaponPowerRequest } from '../../src/game/intents/WeaponPowerRequest.ts';
import { WeaponTargetRequest } from '../../src/game/intents/WeaponTargetRequest.ts';
import { SystemPowerRequest } from '../../src/game/intents/SystemPowerRequest.ts';
import { playerPanelSystems } from '../../src/game/logic/PowerPanel.ts';
import { PowerAllocationSystem } from '../../src/game/systems/PowerAllocationSystem.ts';
import { WeaponCommandSystem } from '../../src/game/systems/WeaponCommandSystem.ts';
import { createTestWorld } from './TestWorld.ts';
import type { World } from '../../src/engine/World.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { ReactorComponent } from '../../src/game/components/ReactorComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';
import type { SystemType } from '../../src/game/data/SystemType.ts';
import type { WeaponComponent } from '../../src/game/components/WeaponComponent.ts';

interface Fixture { world: World; ship: Entity; reactor: ReactorComponent }

function playerShip(reactorFree: number): Fixture {
  const world = createTestWorld();
  const ship  = world.createEntity();
  const shipComp: ShipComponent = {
    _type: 'Ship', id: 'PLAYER', name: 'P', maxHull: 30, currentHull: 30, fuel: 0, scrap: 0, missiles: 0,
    droneParts: 0, cargoWeapons: [], evasion: 0, augments: [], ftlCharge: 0,
  };
  const faction: FactionComponent = { _type: 'Faction', id: 'PLAYER' };
  const reactor: ReactorComponent = { _type: 'Reactor', totalPower: 8, currentPower: reactorFree, stormLocked: 0 };
  world.addComponent(ship, shipComp);
  world.addComponent(ship, faction);
  world.addComponent(ship, reactor);
  return { world, ship, reactor };
}

function addSystem(f: Fixture, type: SystemType, power: number, capacity = 3): SystemComponent {
  const e = f.world.createEntity();
  const sys: SystemComponent = {
    _type: 'System', type, level: capacity, maxCapacity: capacity, currentPower: power, roomId: e,
    damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
  };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity: f.ship };
  f.world.addComponent(e, sys);
  f.world.addComponent(e, owner);
  return sys;
}

function addWeapon(f: Fixture, powerRequired: number, on = false): Entity {
  const e = f.world.createEntity();
  const weapon: WeaponComponent = {
    _type: 'Weapon', templateId: 'w', charge: 0, maxCharge: 1, powerRequired, userPowered: on,
    isPowered: on, targetRoomEntity: undefined, chargeRateMultiplier: 1,
  };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity: f.ship };
  f.world.addComponent(e, weapon);
  f.world.addComponent(e, owner);
  return e;
}

/** Emit, advance one frame, run the system: what a click does one frame later. */
function step(world: World, run: () => void): void {
  world.flushEvents();
  run();
}

describe('PowerAllocationSystem', () => {
  it('moves one unit from the reactor into the system and back', () => {
    const f   = playerShip(2);
    const sys = addSystem(f, 'SHIELDS', 0);
    const [column] = playerPanelSystems(f.world);
    const allocation = new PowerAllocationSystem();

    f.world.emit(SystemPowerRequest, { systemEntity: column.entity, delta: 1 });
    step(f.world, () => allocation.update(f.world));
    expect([sys.currentPower, f.reactor.currentPower]).toEqual([1, 1]);

    f.world.emit(SystemPowerRequest, { systemEntity: column.entity, delta: -1 });
    step(f.world, () => allocation.update(f.world));
    expect([sys.currentPower, f.reactor.currentPower]).toEqual([0, 2]);
  });

  it('ignores a request the reactor cannot pay for', () => {
    const f   = playerShip(0);
    const sys = addSystem(f, 'ENGINES', 0);
    f.world.emit(SystemPowerRequest, { systemEntity: playerPanelSystems(f.world)[0].entity, delta: 1 });
    step(f.world, () => new PowerAllocationSystem().update(f.world));
    expect(sys.currentPower).toBe(0);
  });
});

describe('playerPanelSystems', () => {
  it('lists power-consuming systems in panel order, without sub-systems', () => {
    const f = playerShip(0);
    addSystem(f, 'WEAPONS', 0);
    addSystem(f, 'PILOTING', 0);
    addSystem(f, 'OXYGEN', 0);
    expect(playerPanelSystems(f.world).map(({ system }) => system.type)).toEqual(['OXYGEN', 'WEAPONS']);
  });
});

describe('WeaponCommandSystem', () => {
  it('switches a weapon on only if the WEAPONS system has enough free power', () => {
    const f = playerShip(0);
    addSystem(f, 'WEAPONS', 3);
    addWeapon(f, 2, true);          // already uses 2 of 3
    const cheap = addWeapon(f, 1);
    const big   = addWeapon(f, 2);
    f.world.emit(WeaponPowerRequest, { weaponEntity: big, on: true });
    f.world.emit(WeaponPowerRequest, { weaponEntity: cheap, on: true });
    step(f.world, () => new WeaponCommandSystem().update(f.world));
    expect(f.world.get(big,   Weapon)).toMatchObject({ userPowered: false });
    expect(f.world.get(cheap, Weapon)).toMatchObject({ userPowered: true });
  });

  it('switches weapons off and aims them', () => {
    const f = playerShip(0);
    addSystem(f, 'WEAPONS', 2);
    const w = addWeapon(f, 1, true);
    f.world.emit(WeaponPowerRequest, { weaponEntity: w, on: false });
    f.world.emit(WeaponTargetRequest, { weaponEntity: w, roomEntity: 42 });
    step(f.world, () => new WeaponCommandSystem().update(f.world));
    expect(f.world.get(w, Weapon)).toMatchObject({ userPowered: false, targetRoomEntity: 42 });
  });
});
