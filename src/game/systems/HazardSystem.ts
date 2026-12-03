import { Time } from '../../engine/Time';
import { TILE_SIZE } from '../constants';
import { Faction } from '../components/FactionComponent';
import { Owner } from '../components/OwnerComponent';
import { Position, type PositionComponent } from '../components/PositionComponent';
import { Room, type RoomComponent } from '../components/RoomComponent';
import { findEnemyShip, findPlayerShip, ownedBy } from '../logic/ShipQueries';
import { FIRE_HEALTH_INITIAL } from './OxygenSystem';
import type { Entity } from '../../engine/Entity';
import { Weapon } from '../components/WeaponComponent';
import { currentNodeHazard } from '../logic/StarMapNavigation';
import { Run } from '../resources/RunState';
import type { IWorld } from '../../engine/IWorld';
import type { ProjectileComponent } from '../components/ProjectileComponent';

/** Seconds between asteroid strikes. */
const ASTEROID_INTERVAL_MIN = 3.0;
const ASTEROID_INTERVAL_MAX = 7.0;

/** Seconds between solar flares. */
const SOLAR_FLARE_INTERVAL_MIN = 20.0;
const SOLAR_FLARE_INTERVAL_MAX = 30.0;

/** Rooms a solar flare sets on fire, per ship (random in this range). */
const SOLAR_FLARE_FIRES_MIN = 1;
const SOLAR_FLARE_FIRES_MAX = 2;

/** Charge-rate penalty fraction in an ION_STORM (weapons charge 50% slower). */
const ION_STORM_CHARGE_PENALTY = 0.5;

/** Travel speed of asteroid projectiles (px/s). */
const ASTEROID_SPEED = 450;

/**
 * Applies environmental combat hazards of the current beacon (`RunState.starMap`).
 * As in the original, asteroids and flares hit both ships.
 *
 * ASTEROIDS:   Every 3–7 s an asteroid (1 damage, stopped by shields, can be dodged) flies at a
 *              random room of a random ship.
 * SOLAR_FLARE: Every 20–30 s the star sets 1–2 random rooms on each ship on fire.
 * ION_STORM:   Penalises all player weapon charge rates by 50% (the original halves the
 *              reactor instead, see P1-18).
 * NEBULA:      No effect yet.
 *
 * Call update() only while in COMBAT state.
 */
export class HazardSystem {
  private asteroidTimer: number = 0;
  private solarTimer:    number = 0;

  constructor() {
    this.asteroidTimer = this.nextAsteroidInterval();
    this.solarTimer    = this.nextSolarInterval();
  }

  update(world: IWorld): void {
    const dt      = Time.deltaTime;
    const hazard  = currentNodeHazard(world.resource(Run));

    if (hazard === null) return;

    switch (hazard) {
      case 'ASTEROIDS':   this.tickAsteroids(world, dt);   break;
      case 'SOLAR_FLARE': this.tickSolarFlare(world, dt);  break;
      case 'ION_STORM':   this.tickIonStorm(world);        break;
      // NEBULA: passive — no per-frame effect beyond the render flag.
    }
  }

  // ── Hazard implementations ────────────────────────────────────────────────

  private tickAsteroids(world: IWorld, dt: number): void {
    this.asteroidTimer -= dt;
    if (this.asteroidTimer > 0) return;

    this.asteroidTimer = this.nextAsteroidInterval();

    // Pick a random room of a random ship as the target.
    const ships = [findPlayerShip(world), findEnemyShip(world)].filter((s) => s !== null);
    if (ships.length === 0) return;
    const ship  = ships[Math.floor(Math.random() * ships.length)];
    const rooms = this.collectRooms(world, ship.entity);
    if (rooms.length === 0) return;
    const target = rooms[Math.floor(Math.random() * rooms.length)];

    // Spawn the asteroid from the top of the screen.
    const originX = Math.random() * 400 + target.cx - 200;
    const originY = -30;

    const projEntity = world.createEntity();
    const projComp: ProjectileComponent = {
      _type:            'Projectile',
      originX,
      originY,
      targetX:          target.cx,
      targetY:          target.cy,
      speed:            ASTEROID_SPEED,
      damage:           1,
      targetRoomEntity: target.entity,
      isEnemyOrigin:    true, // not the player's shot: no gunnery XP
      accuracy:         1.0,
      neverMisses:      false,
      weaponType:       'LASER',
      visualType:       'LASER',
      ionDamage:        0,
      fireChance:       0,
      breachChance:     0,
      history:          [],
      accuracyRolled:   false,
      missMarker:       null,
    };
    const posComp: PositionComponent = {
      _type: 'Position',
      x: originX,
      y: originY,
    };
    world.addComponent(projEntity, projComp);
    world.addComponent(projEntity, posComp);
  }

  private tickSolarFlare(world: IWorld, dt: number): void {
    this.solarTimer -= dt;
    if (this.solarTimer > 0) return;

    this.solarTimer = this.nextSolarInterval();

    for (const ship of [findPlayerShip(world), findEnemyShip(world)]) {
      if (ship === null) continue;
      const fires = SOLAR_FLARE_FIRES_MIN +
        Math.floor(Math.random() * (SOLAR_FLARE_FIRES_MAX - SOLAR_FLARE_FIRES_MIN + 1));
      for (let i = 0; i < fires; i++) {
        const candidates = ownedBy(world, ship.entity, [Room])
          .map((e) => world.get(e, Room))
          .filter((room): room is RoomComponent => room !== undefined && !room.hasFire);
        if (candidates.length === 0) break;
        const room = candidates[Math.floor(Math.random() * candidates.length)];
        room.hasFire    = true;
        room.fireHealth = FIRE_HEALTH_INITIAL;
      }
    }
  }

  private tickIonStorm(world: IWorld): void {
    // Penalise all player weapon charge rates to simulate reduced power capacity.
    for (const entity of world.query([Weapon, Owner])) {
      const ownerComp = world.get(entity, Owner);
      if (ownerComp === undefined) continue;

      // Only penalise if this weapon belongs to the player ship.
      if (!this.isPlayerShip(world, ownerComp.shipEntity)) continue;

      const weapon = world.get(entity, Weapon);
      if (weapon !== undefined) {
        weapon.chargeRateMultiplier = Math.min(
          weapon.chargeRateMultiplier,
          ION_STORM_CHARGE_PENALTY,
        );
      }
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** Rooms of one ship with their pixel centres (asteroid targets). */
  private collectRooms(
    world: IWorld,
    shipEntity: Entity,
  ): Array<{ entity: Entity; cx: number; cy: number }> {
    const result: Array<{ entity: Entity; cx: number; cy: number }> = [];
    for (const entity of ownedBy(world, shipEntity, [Room, Position])) {
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
      if (pos === undefined || room === undefined) continue;
      result.push({
        entity,
        cx: pos.x + (room.width  * TILE_SIZE) / 2,
        cy: pos.y + (room.height * TILE_SIZE) / 2,
      });
    }
    return result;
  }

  private isPlayerShip(world: IWorld, shipEntity: number): boolean {
    const faction = world.get(shipEntity, Faction);
    return faction?.id === 'PLAYER';
  }

  private nextAsteroidInterval(): number {
    return ASTEROID_INTERVAL_MIN + Math.random() * (ASTEROID_INTERVAL_MAX - ASTEROID_INTERVAL_MIN);
  }

  private nextSolarInterval(): number {
    return SOLAR_FLARE_INTERVAL_MIN +
      Math.random() * (SOLAR_FLARE_INTERVAL_MAX - SOLAR_FLARE_INTERVAL_MIN);
  }
}
