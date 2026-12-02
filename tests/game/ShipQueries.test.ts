import { describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { Crew } from '../../src/game/components/CrewComponent.ts';
import { Room } from '../../src/game/components/RoomComponent.ts';
import { findEnemyShip, findPlayerShip, findShip, ownedBy } from '../../src/game/logic/ShipQueries.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { RoomComponent } from '../../src/game/components/RoomComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';

function spawnShip(world: World, id: FactionComponent['id']): Entity {
  const entity = world.createEntity();
  const ship: ShipComponent = {
    _type: 'Ship', id: id.toLowerCase(), name: id, maxHull: 30, currentHull: 30,
    fuel: 5, scrap: 0, missiles: 0, droneParts: 0, cargoWeapons: [], evasion: 0, augments: [],
    ftlCharge: 0,
  };
  const faction: FactionComponent = { _type: 'Faction', id };
  world.addComponent(entity, ship);
  world.addComponent(entity, faction);
  return entity;
}

function spawnRoom(world: World, shipEntity: Entity): Entity {
  const e = world.createEntity();
  const room: RoomComponent = { _type: 'Room', roomId: 0, x: 0, y: 0, width: 1, height: 1, system: undefined,
    hasFire: false, fireHealth: 0, hasBreach: false, breachHealth: 0 };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, room);
  world.addComponent(e, owner);
  return e;
}

describe('ShipQueries', () => {
  it('finds each ship by faction, null when absent', () => {
    const world = new World();
    expect(findPlayerShip(world)).toBeNull();
    const enemy  = spawnShip(world, 'ENEMY');
    const player = spawnShip(world, 'PLAYER');
    expect(findPlayerShip(world)?.entity).toBe(player);
    expect(findEnemyShip(world)?.entity).toBe(enemy);
    expect(findShip(world, 'ENEMY')?.ship.name).toBe('ENEMY');
  });

  it('ownedBy returns only entities of that ship with all listed components', () => {
    const world  = new World();
    const player = spawnShip(world, 'PLAYER');
    const enemy  = spawnShip(world, 'ENEMY');
    const mine   = spawnRoom(world, player);
    spawnRoom(world, enemy);
    expect(ownedBy(world, player, [Room])).toEqual([mine]);
    expect(ownedBy(world, player, [Room, Crew])).toEqual([]);
  });
});
