import { describe, it, expect, beforeEach } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { ShipLayoutSystem } from '../../src/game/systems/ShipLayoutSystem.ts';
import { computeSafeZone, computeShipOrigin, shipFootprint } from '../../src/game/logic/CombatLayout.ts';
import { hullSpecOf } from '../../src/game/art/HullStyle.ts';
import { TILE_SIZE } from '../../src/game/constants.ts';
import { Position } from '../../src/game/components/PositionComponent';
import type { Entity } from '../../src/engine/Entity.ts';
import type { DoorComponent } from '../../src/game/components/DoorComponent.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { PositionComponent } from '../../src/game/components/PositionComponent.ts';
import type { ProjectileComponent } from '../../src/game/components/ProjectileComponent.ts';
import type { RoomComponent } from '../../src/game/components/RoomComponent.ts';

// ── Fixture helpers ───────────────────────────────────────────────────────────

function spawnShip(world: World, faction: 'PLAYER' | 'ENEMY'): Entity {
  const e = world.createEntity();
  const fac: FactionComponent = { _type: 'Faction', id: faction };
  world.addComponent(e, fac);
  // Only the presence of a Ship component matters to the layout system.
  world.addComponent(e, { _type: 'Ship' });
  return e;
}

function owned(world: World, e: Entity, shipEntity: Entity, x: number, y: number): void {
  const pos: PositionComponent = { _type: 'Position', x, y };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, pos);
  world.addComponent(e, owner);
}

/** Room at grid (gx,gy), size w×h, on a ship whose tile (0,0) sits at (ox,oy). */
function spawnRoom(
  world: World, ship: Entity, ox: number, oy: number,
  gx: number, gy: number, w: number, h: number,
): Entity {
  const e = world.createEntity();
  const room: RoomComponent = {
    _type: 'Room', roomId: 0, x: gx, y: gy, width: w, height: h, system: undefined,
    hasFire: false, fireHealth: 0, hasBreach: false, breachHealth: 0,
  };
  world.addComponent(e, room);
  owned(world, e, ship, ox + gx * TILE_SIZE, oy + gy * TILE_SIZE);
  return e;
}

function pos(world: World, e: Entity): PositionComponent {
  const p = world.get(e, Position);
  if (p === undefined) throw new Error('no position');
  return p;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('ShipLayoutSystem', () => {
  let world: World;
  let layout: ShipLayoutSystem;

  beforeEach(() => {
    world  = new World();
    layout = new ShipLayoutSystem();
  });

  it('centres each ship in its half of the safe zone', () => {
    const player = spawnShip(world, 'PLAYER');
    const enemy  = spawnShip(world, 'ENEMY');
    const pRoom  = spawnRoom(world, player, 0, 0, 0, 0, 4, 3);
    const eRoom  = spawnRoom(world, enemy, 0, 0, 1, 0, 2, 2); // grid 3×2, room starts at x=1

    layout.update(world, 1600, 900);

    const safe = computeSafeZone(1600, 900);
    // The ship has no blueprint id: the enemy gets the default (fighter) hull.
    const pOrigin = computeShipOrigin('PLAYER', shipFootprint([{ x: 0, y: 0, width: 4, height: 3 }], hullSpecOf('', 'PLAYER')), safe);
    const eOrigin = computeShipOrigin('ENEMY', shipFootprint([{ x: 1, y: 0, width: 2, height: 2 }], hullSpecOf('', 'ENEMY')), safe);
    expect(pos(world, pRoom)).toMatchObject({ x: pOrigin.x, y: pOrigin.y });
    expect(pos(world, eRoom)).toMatchObject({ x: eOrigin.x + TILE_SIZE, y: eOrigin.y });
  });

  it('moves rooms, doors and crew of a ship together on resize', () => {
    const ship = spawnShip(world, 'PLAYER');
    const room = spawnRoom(world, ship, 0, 0, 0, 0, 2, 2);
    const door = world.createEntity();
    const doorComp: DoorComponent = {
      _type: 'Door', roomA: 0, roomB: 1, isOpen: false, isVertical: true,
    };
    world.addComponent(door, doorComp);
    owned(world, door, ship, 2 * TILE_SIZE, 0);
    const crew = world.createEntity();
    world.addComponent(crew, { _type: 'Crew' });
    owned(world, crew, ship, TILE_SIZE / 2, TILE_SIZE / 2);

    layout.update(world, 1600, 900);
    const roomBefore = { ...pos(world, room) };
    const doorBefore = { ...pos(world, door) };
    const crewBefore = { ...pos(world, crew) };

    layout.update(world, 1200, 700);
    const dx = pos(world, room).x - roomBefore.x;
    const dy = pos(world, room).y - roomBefore.y;
    expect(dx).not.toBe(0);
    expect(dy).not.toBe(0);
    expect(pos(world, door)).toMatchObject({ x: doorBefore.x + dx, y: doorBefore.y + dy });
    expect(pos(world, crew)).toMatchObject({ x: crewBefore.x + dx, y: crewBefore.y + dy });
  });

  it('leaves drones alone (their systems recompute positions from the ships)', () => {
    const ship  = spawnShip(world, 'PLAYER');
    spawnRoom(world, ship, 0, 0, 0, 0, 2, 2);
    const drone = world.createEntity();
    world.addComponent(drone, { _type: 'Drone' });
    owned(world, drone, ship, 5, 5);

    layout.update(world, 1600, 900);
    expect(pos(world, drone)).toMatchObject({ x: 5, y: 5 });
  });

  it('shifts the aim point of projectiles headed for a moved ship', () => {
    const player = spawnShip(world, 'PLAYER');
    const enemy  = spawnShip(world, 'ENEMY');
    spawnRoom(world, player, 0, 0, 0, 0, 2, 2);
    const target = spawnRoom(world, enemy, 0, 0, 0, 0, 2, 2);
    layout.update(world, 1600, 900);

    const t = pos(world, target);
    const projEntity = world.createEntity();
    const proj: ProjectileComponent = {
      _type: 'Projectile', originX: 0, originY: 0, targetX: t.x + 10, targetY: t.y + 10,
      speed: 1, damage: 1, targetRoomEntity: target, isEnemyOrigin: false, accuracy: 1,
      neverMisses: false, weaponType: 'LASER', visualType: 'LASER', ionDamage: 0,
      fireChance: 0, breachChance: 0, history: [], accuracyRolled: false, missMarker: null,
    };
    world.addComponent(projEntity, proj);

    layout.update(world, 1200, 700);
    const moved = pos(world, target);
    expect(proj.targetX).toBe(moved.x + 10);
    expect(proj.targetY).toBe(moved.y + 10);
  });

  it('is a no-op when the canvas size is unchanged', () => {
    const ship = spawnShip(world, 'PLAYER');
    const room = spawnRoom(world, ship, 0, 0, 0, 0, 2, 2);
    layout.update(world, 1600, 900);
    const before = { ...pos(world, room) };
    layout.update(world, 1600, 900);
    expect(pos(world, room)).toEqual(before);
  });
});
