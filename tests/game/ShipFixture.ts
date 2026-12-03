import { vi } from 'vitest';
import { AssetLoader } from '../../src/utils/AssetLoader.ts';
import { ShipFactory } from '../../src/game/world/ShipFactory.ts';
import { Time } from '../../src/engine/Time.ts';
import { TILE_SIZE } from '../../src/game/constants.ts';
import { Crew } from '../../src/game/components/CrewComponent.ts';
import { Owner } from '../../src/game/components/OwnerComponent.ts';
import { Pathfinding } from '../../src/game/components/PathfindingComponent.ts';
import { Position } from '../../src/game/components/PositionComponent.ts';
import { Room } from '../../src/game/components/RoomComponent.ts';
import { System, type SystemComponent } from '../../src/game/components/SystemComponent.ts';
import { findShip, ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { IWorld } from '../../src/engine/IWorld.ts';
import augments from '../../data/augments.json';
import crewStats from '../../data/crew_stats.json';
import drones from '../../data/drones.json';
import ships from '../../data/ships.json';
import weapons from '../../data/weapons.json';

/** JSON files from data/ that ship spawning and the systems under test read, by AssetLoader id. */
const GAME_DATA: Record<string, unknown> = { ships, weapons, crew_stats: crewStats, augments, drones };

/**
 * Loads the real data/*.json files into AssetLoader, without a browser. Call once per test
 * file (beforeAll); AssetLoader is a static cache.
 */
export async function loadGameData(): Promise<void> {
  for (const [id, json] of Object.entries(GAME_DATA)) {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => json }));
    await AssetLoader.loadJSON(id, `${id}.json`);
  }
  vi.unstubAllGlobals();
}

/** Pixel origins far enough apart that the two ships never overlap. */
const ORIGIN = { PLAYER: { x: 100, y: 200 }, ENEMY: { x: 900, y: 200 } } as const;

/**
 * Spawns a ship from data/ships.json (rooms, doors, crew, weapons, auto-powered systems) and
 * returns it. Needs `loadGameData()` first.
 */
export function spawnTestShip(world: IWorld, templateId: string, faction: 'PLAYER' | 'ENEMY'): ShipRef {
  ShipFactory.spawnShip(world, templateId, ORIGIN[faction].x, ORIGIN[faction].y, faction);
  const ship = findShip(world, faction);
  if (ship === null) throw new Error(`spawnTestShip: '${templateId}' did not spawn`);
  return ship;
}

/** One simulated frame of `dt` seconds for systems that read `Time.deltaTime` (capped at 0.1 s). */
export function frame(dt = 0.1): void { Time.tick(1000 + dt * 1000, 1000); }

/** The room entity and system of the given type on `ship`; throws if the ship has none. */
export function roomOf(world: IWorld, ship: ShipRef, type: SystemComponent['type']): { entity: Entity; sys: SystemComponent } {
  for (const entity of ownedBy(world, ship.entity, [Room, System])) {
    const sys = world.get(entity, System);
    if (sys?.type === type) return { entity, sys };
  }
  throw new Error(`no ${type} room`);
}

/** Gives a system `power` bars of level, capacity and power (bypassing the reactor). */
export function setPower(sys: SystemComponent, power: number): void {
  sys.level = Math.max(sys.level, power);
  sys.maxCapacity = sys.level;
  sys.currentPower = power;
}

/** The crew entity with that name (from the template's startingCrew); throws if absent. */
export function crewNamed(world: IWorld, name: string): Entity {
  for (const entity of world.query([Crew])) {
    if (world.get(entity, Crew)?.name === name) return entity;
  }
  throw new Error(`no crew ${name}`);
}

/** Pixel centre of the room's first tile. */
export function tileCentre(world: IWorld, roomEntity: Entity): { x: number; y: number } {
  const pos = world.get(roomEntity, Position);
  if (pos === undefined) throw new Error('room without position');
  return { x: pos.x + TILE_SIZE / 2, y: pos.y + TILE_SIZE / 2 };
}

/** Puts a crew member on the first tile of `roomEntity`, aboard that room's ship, standing still. */
export function placeIn(world: IWorld, crew: Entity, roomEntity: Entity): void {
  const pos       = world.get(crew, Position);
  const owner     = world.get(crew, Owner);
  const roomOwner = world.get(roomEntity, Owner);
  if (pos === undefined || owner === undefined || roomOwner === undefined) {
    throw new Error('placeIn: missing components');
  }
  const tile = tileCentre(world, roomEntity);
  pos.x = tile.x;
  pos.y = tile.y;
  owner.shipEntity = roomOwner.shipEntity;
  const path = world.get(crew, Pathfinding);
  if (path !== undefined) path.path = [];
}
