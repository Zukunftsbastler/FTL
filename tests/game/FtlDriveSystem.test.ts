import { describe, expect, it } from 'vitest';
import { Time } from '../../src/engine/Time.ts';
import { FtlDriveSystem, canFtlEscape } from '../../src/game/systems/FtlDriveSystem.ts';
import { createTestWorld } from './TestWorld.ts';
import type { World } from '../../src/engine/World.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { PositionComponent } from '../../src/game/components/PositionComponent.ts';
import type { RoomComponent } from '../../src/game/components/RoomComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';
import { System, type SystemComponent } from '../../src/game/components/SystemComponent.ts';
import type { SystemType } from '../../src/game/data/SystemType.ts';

function setup(enginePower: number, pilotingLevel: number): { world: World; ship: ShipComponent } {
  const world = createTestWorld();
  const e = world.createEntity();
  const ship: ShipComponent = {
    _type: 'Ship', id: 'PLAYER', name: 'P', maxHull: 30, currentHull: 30, fuel: 0, scrap: 0, missiles: 0,
    droneParts: 0, cargoWeapons: [], evasion: 0, augments: [], ftlCharge: 0,
  };
  const faction: FactionComponent = { _type: 'Faction', id: 'PLAYER' };
  world.addComponent(e, ship);
  world.addComponent(e, faction);
  addRoom(world, e, 'ENGINES', enginePower, 1, 0);
  addRoom(world, e, 'PILOTING', pilotingLevel, pilotingLevel, 200); // sub-system: power = intact bars
  return { world, ship };
}

function addRoom(world: World, ship: Entity, type: SystemType, power: number, level: number, x: number): void {
  const e = world.createEntity();
  const room: RoomComponent = {
    _type: 'Room', roomId: e, x: 0, y: 0, width: 2, height: 1, system: type,
    hasFire: false, fireHealth: 0, hasBreach: false, breachHealth: 0,
  };
  const pos: PositionComponent = { _type: 'Position', x, y: 0 };
  const sys: SystemComponent = {
    _type: 'System', type, level, maxCapacity: Math.max(level, power), currentPower: power, roomId: e,
    damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
  };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity: ship };
  for (const c of [room, pos, sys, owner]) world.addComponent(e, c);
}

describe('FtlDriveSystem', () => {
  it('charges at the original rate for the engine power (1 power = 68 s)', () => {
    Time.tick(1100, 1000); // dt = 0.1 s (Time caps longer frames)
    const { world, ship } = setup(1, 2); // autopilot: no pilot needed
    new FtlDriveSystem().update(world);
    expect(ship.ftlCharge).toBeCloseTo(0.1 / 68, 6);
    expect(canFtlEscape(world)).toBe(false);
  });

  it('does not charge without a pilot (no autopilot), without engine power or with PILOTING unpowered', () => {
    Time.tick(1100, 1000);
    const noPilot = setup(2, 1);
    new FtlDriveSystem().update(noPilot.world);
    expect(noPilot.ship.ftlCharge).toBe(0);
    const noEngines = setup(0, 2);
    new FtlDriveSystem().update(noEngines.world);
    expect(noEngines.ship.ftlCharge).toBe(0);
    // An unpowered PILOTING system stops the drive, autopilot or not.
    const noPiloting = setup(2, 2);
    for (const e of noPiloting.world.query([System])) {
      const sys = noPiloting.world.get(e, System);
      if (sys?.type === 'PILOTING') sys.currentPower = 0;
    }
    new FtlDriveSystem().update(noPiloting.world);
    expect(noPiloting.ship.ftlCharge).toBe(0);
  });

  it('caps the charge at 1, which allows the escape', () => {
    Time.tick(1100, 1000);
    const { world, ship } = setup(8, 2);
    ship.ftlCharge = 0.999;
    new FtlDriveSystem().update(world);
    expect(ship.ftlCharge).toBe(1);
    expect(canFtlEscape(world)).toBe(true);
  });
});
