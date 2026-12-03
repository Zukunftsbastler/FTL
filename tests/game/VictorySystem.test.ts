import { describe, it, expect, beforeEach } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { VictorySystem } from '../../src/game/systems/VictorySystem.ts';
import { TILE_SIZE } from '../../src/game/constants.ts';
import { Owner } from '../../src/game/components/OwnerComponent';
import { Position } from '../../src/game/components/PositionComponent';
import { Boarder } from '../../src/game/components/BoarderComponent';
import { Ship } from '../../src/game/components/ShipComponent';
import { Crew } from '../../src/game/components/CrewComponent';
import { Projectile } from '../../src/game/components/ProjectileComponent';
import { Explosion } from '../../src/game/components/ExplosionComponent';
import { Run, createRunState } from '../../src/game/resources/RunState';
import type { Entity } from '../../src/engine/Entity.ts';
import type { BoarderComponent } from '../../src/game/components/BoarderComponent.ts';
import type { CrewComponent } from '../../src/game/components/CrewComponent.ts';
import type { ExplosionComponent } from '../../src/game/components/ExplosionComponent.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { PositionComponent } from '../../src/game/components/PositionComponent.ts';
import type { ProjectileComponent } from '../../src/game/components/ProjectileComponent.ts';
import type { RoomComponent } from '../../src/game/components/RoomComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';

// ── Fixture helpers ───────────────────────────────────────────────────────────

function spawnShip(world: World, faction: 'PLAYER' | 'ENEMY', hull = 10): Entity {
  const e = world.createEntity();
  const ship: ShipComponent = {
    _type: 'Ship', id: faction.toLowerCase(), name: faction, maxHull: hull, currentHull: hull,
    fuel: 0, scrap: 0, missiles: 0, droneParts: 0, cargoWeapons: [], evasion: 0, augments: [],
    ftlCharge: 0,
  };
  const fac: FactionComponent = { _type: 'Faction', id: faction };
  world.addComponent(e, ship);
  world.addComponent(e, fac);
  return e;
}

function spawnRoom(world: World, shipEntity: Entity, px: number, py: number): Entity {
  const e = world.createEntity();
  const room: RoomComponent = {
    _type: 'Room', roomId: 0, x: 0, y: 0, width: 2, height: 1, system: undefined,
    hasFire: false, fireHealth: 0, hasBreach: false, breachHealth: 0,
  };
  const pos: PositionComponent = { _type: 'Position', x: px, y: py };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, room);
  world.addComponent(e, pos);
  world.addComponent(e, owner);
  return e;
}

function spawnCrew(world: World, onShip: Entity, homeShip?: Entity): Entity {
  const e = world.createEntity();
  const crew: CrewComponent = {
    _type: 'Crew', name: 'Test', race: 'HUMAN', crewClass: 'PILOT', health: 100, maxHealth: 100,
    skills: { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
    xp: { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
  };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity: onShip };
  const pos: PositionComponent = { _type: 'Position', x: 0, y: 0 };
  world.addComponent(e, crew);
  world.addComponent(e, owner);
  world.addComponent(e, pos);
  if (homeShip !== undefined) {
    const boarder: BoarderComponent = { _type: 'Boarder', homeShip };
    world.addComponent(e, boarder);
  }
  return e;
}

function spawnProjectile(world: World): Entity {
  const e = world.createEntity();
  const proj: ProjectileComponent = {
    _type: 'Projectile', originX: 0, originY: 0, targetX: 0, targetY: 0, speed: 1, damage: 1,
    targetRoomEntity: undefined, isEnemyOrigin: true, accuracy: 1, neverMisses: false,
    weaponType: 'LASER', visualType: 'LASER', ionDamage: 0, fireChance: 0, breachChance: 0,
    history: [], accuracyRolled: false, missMarker: null,
  };
  world.addComponent(e, proj);
  return e;
}

function spawnExplosion(world: World): Entity {
  const e = world.createEntity();
  const exp: ExplosionComponent = {
    _type: 'Explosion', age: 0, maxAge: 1, type: 'LASER', size: 10, frameCount: 1, columns: 1,
  };
  world.addComponent(e, exp);
  return e;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('VictorySystem — crew conditions', () => {
  let world: World;
  let victory: VictorySystem;
  let player: Entity;
  let enemy: Entity;

  beforeEach(() => {
    world   = new World();
    world.setResource(Run, createRunState());
    victory = new VictorySystem();
    player  = spawnShip(world, 'PLAYER');
    enemy   = spawnShip(world, 'ENEMY');
  });

  it('declares a crew-kill victory once the last enemy crew member is removed', () => {
    spawnCrew(world, player);
    const enemyCrew = spawnCrew(world, enemy);
    expect(victory.checkCombatEnd(world)).toBeNull();

    world.destroyEntity(enemyCrew); // dead crew is removed by CrewSystem / ProjectileSystem
    expect(victory.checkCombatEnd(world)).toBe('VICTORY');
  });

  it('does not declare a crew-kill victory against a ship that never had crew', () => {
    spawnCrew(world, player);
    expect(victory.checkCombatEnd(world)).toBeNull();
  });

  it('declares game over once the last player crew member is removed', () => {
    const own = spawnCrew(world, player);
    spawnCrew(world, enemy);
    expect(victory.checkCombatEnd(world)).toBeNull();

    world.destroyEntity(own);
    expect(victory.checkCombatEnd(world)).toBe('GAME_OVER');
  });

  it('counts a player boarder on the enemy ship as player crew, not enemy crew', () => {
    const onBoard = spawnCrew(world, player);
    spawnCrew(world, enemy, player);           // boarder: stands on enemy, belongs to player
    const enemyCrew = spawnCrew(world, enemy);

    world.destroyEntity(onBoard);              // nobody left at home, but the boarder lives
    expect(victory.checkCombatEnd(world)).toBeNull();

    world.destroyEntity(enemyCrew);            // boarder killed the last defender
    expect(victory.checkCombatEnd(world)).toBe('VICTORY');
  });
});

describe('VictorySystem.destroyEnemyShip', () => {
  let world: World;
  let victory: VictorySystem;
  let player: Entity;
  let enemy: Entity;

  beforeEach(() => {
    world   = new World();
    world.setResource(Run, createRunState());
    victory = new VictorySystem();
    player  = spawnShip(world, 'PLAYER');
    enemy   = spawnShip(world, 'ENEMY');
    spawnRoom(world, player, 100, 200);
    spawnRoom(world, enemy, 600, 200);
  });

  it('brings boarders home after a crew-kill victory', () => {
    spawnCrew(world, player);
    const boarder   = spawnCrew(world, enemy, player);
    const enemyCrew = spawnCrew(world, enemy);
    expect(victory.checkCombatEnd(world)).toBeNull(); // a frame with enemy crew alive
    world.destroyEntity(enemyCrew);
    expect(victory.checkCombatEnd(world)).toBe('VICTORY');

    victory.destroyEnemyShip(world);

    const owner = world.get(boarder, Owner);
    const pos   = world.get(boarder, Position);
    expect(owner?.shipEntity).toBe(player);
    expect(world.get(boarder, Boarder)).toBeUndefined();
    // Placed on the centre of a tile inside the player's room.
    expect(pos?.x).toBe(100 + TILE_SIZE / 2);
    expect(pos?.y).toBe(200 + TILE_SIZE / 2);
  });

  it('loses boarders with the ship when it is destroyed by hull damage (FTL rule)', () => {
    spawnCrew(world, player);
    const boarder = spawnCrew(world, enemy, player);
    spawnCrew(world, enemy);
    const ship = world.get(enemy, Ship);
    if (ship !== undefined) ship.currentHull = 0;
    expect(victory.checkCombatEnd(world)).toBe('VICTORY');

    victory.destroyEnemyShip(world);
    expect(world.get(boarder, Crew)).toBeUndefined();
  });

  it('removes projectiles and explosions still in flight', () => {
    const proj = spawnProjectile(world);
    const exp  = spawnExplosion(world);

    victory.destroyEnemyShip(world);

    expect(world.get(proj, Projectile)).toBeUndefined();
    expect(world.get(exp, Explosion)).toBeUndefined();
  });
});
