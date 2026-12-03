import { afterEach, describe, expect, it, vi } from 'vitest';
import { Time } from '../../src/engine/Time.ts';
import { World } from '../../src/engine/World.ts';
import { Projectile } from '../../src/game/components/ProjectileComponent.ts';
import { RoomHit } from '../../src/game/events/RoomHitEvent.ts';
import { ShieldHit } from '../../src/game/events/ShieldHitEvent.ts';
import { ProjectileSystem } from '../../src/game/systems/ProjectileSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { PositionComponent } from '../../src/game/components/PositionComponent.ts';
import type { ProjectileComponent } from '../../src/game/components/ProjectileComponent.ts';
import type { RoomComponent } from '../../src/game/components/RoomComponent.ts';
import type { ShieldComponent } from '../../src/game/components/ShieldComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';

afterEach(() => vi.restoreAllMocks());

/** Enemy ship with one room at (500,100) and the given number of shield layers. */
function setup(shieldLayers: number): { world: World; ship: Entity; room: Entity } {
  const world = new World();
  const ship  = world.createEntity();
  const shipComp: ShipComponent = {
    _type: 'Ship', id: 'ENEMY', name: 'E', maxHull: 10, currentHull: 10, fuel: 0, scrap: 0, missiles: 0,
    droneParts: 0, cargoWeapons: [], evasion: 0, augments: [], ftlCharge: 0,
  };
  const faction: FactionComponent = { _type: 'Faction', id: 'ENEMY' };
  const shield: ShieldComponent = { _type: 'Shield', currentLayers: shieldLayers, maxLayers: shieldLayers };
  world.addComponent(ship, shipComp);
  world.addComponent(ship, faction);
  world.addComponent(ship, shield);

  const room = world.createEntity();
  const roomComp: RoomComponent = {
    _type: 'Room', roomId: 0, x: 0, y: 0, width: 2, height: 2, system: undefined,
    hasFire: false, fireHealth: 0, hasBreach: false, breachHealth: 0,
  };
  const pos: PositionComponent = { _type: 'Position', x: 500, y: 100 };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity: ship };
  world.addComponent(room, roomComp);
  world.addComponent(room, pos);
  world.addComponent(room, owner);
  return { world, ship, room };
}

/** A player shot that arrives this frame (it already sits on its target). */
function fire(world: World, room: Entity, weaponType: string, neverMisses = true): Entity {
  const e = world.createEntity();
  const proj: ProjectileComponent = {
    _type: 'Projectile', originX: 0, originY: 100, targetX: 535, targetY: 135, speed: 600, damage: 1,
    targetRoomEntity: room, isEnemyOrigin: false, accuracy: 0.5, neverMisses, weaponType,
    visualType: weaponType, ionDamage: 0, fireChance: 0, breachChance: 0, history: [],
    accuracyRolled: false, missMarker: null,
  };
  const pos: PositionComponent = { _type: 'Position', x: 535, y: 135 };
  world.addComponent(e, proj);
  world.addComponent(e, pos);
  return e;
}

describe('ProjectileSystem events', () => {
  it('a shot absorbed by shields emits ShieldHit and no RoomHit', () => {
    Time.tick(1016, 1000);
    const { world, ship, room } = setup(1);
    fire(world, room, 'LASER');
    new ProjectileSystem().update(world);
    world.flushEvents();
    expect(world.read(ShieldHit)).toEqual([
      { shipEntity: ship, x: 535, y: 135, weaponType: 'LASER', layersLeft: 0, fromPlayer: true },
    ]);
    expect(world.read(RoomHit)).toEqual([]);
  });

  it('a shot that gets through emits RoomHit and damages the hull', () => {
    Time.tick(1016, 1000);
    const { world, ship, room } = setup(0);
    fire(world, room, 'LASER');
    new ProjectileSystem().update(world);
    world.flushEvents();
    expect(world.read(RoomHit)).toEqual([
      { roomEntity: room, shipEntity: ship, x: 535, y: 135, weaponType: 'LASER', damage: 1, fromPlayer: true },
    ]);
    expect(world.read(ShieldHit)).toEqual([]);
  });

  it('missiles pass shields', () => {
    Time.tick(1016, 1000);
    const { world, room } = setup(2);
    fire(world, room, 'MISSILE');
    new ProjectileSystem().update(world);
    world.flushEvents();
    expect(world.read(RoomHit)).toHaveLength(1);
  });

  it('a missed shot gets a MISS marker over its target and flies on', () => {
    Time.tick(1016, 1000);
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // above hit chance 0.5
    const { world, room } = setup(0);
    const shot = fire(world, room, 'LASER', false);
    new ProjectileSystem().update(world);
    const proj = world.get(shot, Projectile);
    expect(proj?.missMarker).toEqual({ x: 535, y: 135 });
    expect(proj?.targetRoomEntity).toBeUndefined();
    world.flushEvents();
    expect(world.read(RoomHit)).toEqual([]);
  });
});
