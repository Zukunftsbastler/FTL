import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Time } from '../../src/engine/Time.ts';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { InputStub } from './InputStub.ts';
import { loadGameData, spawnTestShip } from './ShipFixture.ts';
import { TILE_SIZE } from '../../src/game/constants.ts';
import { Cloak } from '../../src/game/components/CloakComponent.ts';
import { Crew, type CrewComponent } from '../../src/game/components/CrewComponent.ts';
import { Drone } from '../../src/game/components/DroneComponent.ts';
import { Oxygen } from '../../src/game/components/OxygenComponent.ts';
import { Owner, type OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import { Position, type PositionComponent } from '../../src/game/components/PositionComponent.ts';
import { Room, type RoomComponent } from '../../src/game/components/RoomComponent.ts';
import { Selectable, type SelectableComponent } from '../../src/game/components/SelectableComponent.ts';
import { System, type SystemComponent } from '../../src/game/components/SystemComponent.ts';
import { Teleporter, type TeleporterComponent } from '../../src/game/components/TeleporterComponent.ts';
import { ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import { CloakingSystem } from '../../src/game/systems/CloakingSystem.ts';
import { DroneControlSystem } from '../../src/game/systems/DroneControlSystem.ts';
import { OxygenSystem } from '../../src/game/systems/OxygenSystem.ts';
import { RepairSystem } from '../../src/game/systems/RepairSystem.ts';
import { TeleportSystem } from '../../src/game/systems/TeleportSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';

beforeAll(loadGameData);

/** One frame of `dt` seconds (Time caps dt at 0.1 s). */
function frame(dt = 0.1): void { Time.tick(1000 + dt * 1000, 1000); }

function roomOf(world: World, ship: ShipRef, type: SystemComponent['type']): { entity: Entity; sys: SystemComponent } {
  for (const entity of ownedBy(world, ship.entity, [Room, System])) {
    const sys = world.get(entity, System);
    if (sys?.type === type) return { entity, sys };
  }
  throw new Error(`no ${type} room`);
}

/** Gives a system `power` bars of level and power (bypassing the reactor). */
function setPower(sys: SystemComponent, power: number): void {
  sys.level = Math.max(sys.level, power);
  sys.maxCapacity = sys.level;
  sys.currentPower = power;
}

/** Centre of the room's first tile. */
function tileCentre(world: World, roomEntity: Entity): { x: number; y: number } {
  const pos = world.get(roomEntity, Position);
  if (pos === undefined) throw new Error('room without position');
  return { x: pos.x + TILE_SIZE / 2, y: pos.y + TILE_SIZE / 2 };
}

describe('system power scales the effect (P1-14)', () => {
  let world: World;
  let player: ShipRef;
  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
  });

  it('OXYGEN refills faster with more power', () => {
    const o2   = roomOf(world, player, 'OXYGEN');
    const room = world.get(o2.entity, Oxygen);
    if (room === undefined) throw new Error('no oxygen');
    const gainAt = (power: number): number => {
      setPower(o2.sys, power);
      for (const e of ownedBy(world, player.entity, [Oxygen])) { const o = world.get(e, Oxygen); if (o) o.level = 50; }
      frame();
      new OxygenSystem().update(world);
      return room.level - 50;
    };
    const one = gainAt(1);
    expect(one).toBeGreaterThan(0);
    expect(gainAt(2)).toBeCloseTo(2 * one, 5);
  });

  it('MEDBAY heals faster with more power', () => {
    const medbay = roomOf(world, player, 'MEDBAY');
    const crewEntity = ownedBy(world, player.entity, [Crew])[0];
    const crew = world.get(crewEntity, Crew);
    const pos  = world.get(crewEntity, Position);
    if (crew === undefined || pos === undefined) throw new Error('no crew');
    Object.assign(pos, tileCentre(world, medbay.entity));
    const healAt = (power: number): number => {
      setPower(medbay.sys, power);
      crew.health = 10;
      frame();
      new RepairSystem().update(world);
      return crew.health - 10;
    };
    const one = healAt(1);
    expect(one).toBeGreaterThan(0);
    expect(healAt(3)).toBeCloseTo(3 * one, 5);
  });

  it('CLOAKING lasts 5 s per power bar', () => {
    const cloakRoom = roomOf(world, player, 'CLOAKING');
    const input = new InputStub().press('KeyC');
    const cloak = world.get(player.entity, Cloak);
    if (cloak === undefined) throw new Error('no cloak');

    setPower(cloakRoom.sys, 2);
    frame();
    new CloakingSystem(input).update(world);
    expect(cloak.isActive).toBe(true);
    expect(cloak.durationTimer).toBe(10);
  });
});

describe('teleporter recharge and drone power (P1-14)', () => {
  /** Player ship with one room of `type` and one selected crew member in it; an enemy with one room. */
  function setup(type: SystemComponent['type'], power: number): { world: World; player: Entity; sys: SystemComponent; crew: Entity } {
    const world = createTestWorld();
    const ship = (faction: 'PLAYER' | 'ENEMY', x: number): Entity => {
      const e = world.createEntity();
      const shipComp: ShipComponent = { _type: 'Ship', id: faction, name: faction, maxHull: 10, currentHull: 10, fuel: 0,
        scrap: 0, missiles: 0, droneParts: 5, cargoWeapons: [], evasion: 0, augments: [], ftlCharge: 0 };
      const factionComp: FactionComponent = { _type: 'Faction', id: faction };
      world.addComponent(e, shipComp);
      world.addComponent(e, factionComp);
      const room = world.createEntity();
      const roomComp: RoomComponent = { _type: 'Room', roomId: 0, x: 0, y: 0, width: 2, height: 2, system: undefined,
        hasFire: false, fireHealth: 0, hasBreach: false, breachHealth: 0 };
      const roomPos: PositionComponent = { _type: 'Position', x, y: 100 };
      const roomOwner: OwnerComponent = { _type: 'Owner', shipEntity: e };
      world.addComponent(room, roomComp);
      world.addComponent(room, roomPos);
      world.addComponent(room, roomOwner);
      if (faction === 'PLAYER') {
        const sysComp: SystemComponent = { _type: 'System', type, level: power, maxCapacity: power, currentPower: power,
          roomId: 0, damageAmount: 0, zoltanBonus: 0 };
        world.addComponent(room, sysComp);
      }
      return e;
    };
    const player = ship('PLAYER', 100);
    ship('ENEMY', 800);
    const crew = world.createEntity();
    const crewComp: CrewComponent = { _type: 'Crew', name: 'c', race: 'HUMAN', crewClass: 'PILOT', health: 100, maxHealth: 100,
      skills: { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
      xp: { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 } };
    const crewPos: PositionComponent = { _type: 'Position', x: 110, y: 110 };
    const crewOwner: OwnerComponent = { _type: 'Owner', shipEntity: player };
    const selectable: SelectableComponent = { _type: 'Selectable', isSelected: true };
    world.addComponent(crew, crewComp);
    world.addComponent(crew, crewPos);
    world.addComponent(crew, crewOwner);
    world.addComponent(crew, selectable);
    const sys = ownedBy(world, player, [System]).flatMap((e) => world.get(e, System) ?? [])[0];
    return { world, player, sys, crew };
  }

  it('the teleporter recharges 20 s at power 1 and 9 s at power 3, and blocks while recharging', () => {
    for (const [power, expected] of [[1, 20], [3, 9]] as const) {
      const { world, player, crew } = setup('TELEPORTER', power);
      const input = new InputStub().press('KeyT');
      frame();
      new TeleportSystem(input).update(world);
      expect(world.get(crew, Owner)?.shipEntity).not.toBe(player);
      expect(world.get(player, Teleporter)?.recharge).toBe(expected);
    }

    const { world, player, crew } = setup('TELEPORTER', 1);
    const teleport = new TeleportSystem(new InputStub().press('KeyT'));
    const charging: TeleporterComponent = { _type: 'Teleporter', recharge: 5 };
    world.addComponent(player, charging);
    frame();
    teleport.update(world);
    expect(world.get(crew, Owner)?.shipEntity).toBe(player);
    expect(world.get(player, Teleporter)?.recharge).toBeCloseTo(4.9, 5);
    expect(world.get(crew, Selectable)?.isSelected).toBe(true);
  });

  it('drones share DRONE_CONTROL power: 1 bar runs the repair drone only, 3 bars run both', () => {
    const running = (world: World): string[] =>
      world.query([Drone]).map((e) => world.get(e, Drone)?.droneId ?? '').sort();

    const low = setup('DRONE_CONTROL', 1);
    const lowDrones = new DroneControlSystem(new InputStub().press('KeyD'));
    frame();
    lowDrones.update(low.world);
    lowDrones.update(low.world);
    expect(running(low.world)).toEqual(['sys_repair_drone']);

    const high = setup('DRONE_CONTROL', 3);
    const highDrones = new DroneControlSystem(new InputStub().press('KeyD'));
    highDrones.update(high.world);
    highDrones.update(high.world);
    expect(running(high.world)).toEqual(['combat_drone_1', 'sys_repair_drone']);
  });
});
