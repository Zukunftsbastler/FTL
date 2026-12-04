import { AssetLoader } from '../../utils/AssetLoader';
import { Time } from '../../engine/Time';
import { TILE_SIZE } from '../constants';
import { calculateWeaponCharge } from '../logic/WeaponMath';
import { Cloak } from '../components/CloakComponent';
import { Faction } from '../components/FactionComponent';
import { Owner } from '../components/OwnerComponent';
import { Position, type PositionComponent } from '../components/PositionComponent';
import { Room, type RoomComponent } from '../components/RoomComponent';
import { Shield } from '../components/ShieldComponent';
import { Ship } from '../components/ShipComponent';
import { System } from '../components/SystemComponent';
import { Weapon, type WeaponComponent } from '../components/WeaponComponent';
import { BeamFired } from '../events/BeamFiredEvent';
import { ShieldHit } from '../events/ShieldHitEvent';
import { WeaponFired } from '../events/WeaponFiredEvent';
import { Settings } from '../resources/Settings';
import { hullSpecOf } from '../art/HullStyle';
import { shipHardpoints } from '../art/ShipHull';
import { systemPower } from '../logic/SystemPower';
import { ownedBy, findShip } from '../logic/ShipQueries';
import { damageSystem } from '../logic/SystemDamage';
import { volleyStartPoints, type Point } from '../logic/VolleyMath';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { ProjectileComponent } from '../components/ProjectileComponent';
import type { WeaponTemplate } from '../data/WeaponTemplate';

/** Cap dt to prevent a single huge frame from firing weapons that weren't actually charged. */
const MAX_DT = 0.1;

/** Projectile travel speed in pixels per second. */
const PROJECTILE_SPEED = 600;

/**
 * Manages weapon charging and firing for both player and enemy ships.
 * Damage is deferred — firing spawns a ProjectileComponent entity that travels
 * to the target.  ProjectileSystem handles shield interception and damage on arrival.
 *
 * Per-frame flow for each ship (PLAYER then ENEMY):
 *   1. Find ship entity and its WEAPONS system power budget.
 *   2. Power each weapon in entity-ID order until budget is exhausted.
 *   3. Charge powered weapons; fire fully-charged weapons that have a target.
 *   4. Firing spawns a Projectile entity (no instant damage).
 *      For enemy weapons, the target is cleared after firing so EnemyAISystem
 *      can pick a new room for the next shot.
 */
export class CombatSystem {
  update(world: IWorld): void {
    const dt = Math.min(Time.deltaTime, MAX_DT);

    for (const faction of (['PLAYER', 'ENEMY'] as const)) {
      const shipEntity = findShip(world, faction)?.entity ?? null;
      if (shipEntity === null) continue;
      this.processShip(world, dt, shipEntity, faction === 'ENEMY');
    }
  }

  // ── Per-ship processing ───────────────────────────────────────────────────

  private processShip(
    world: IWorld,
    dt: number,
    shipEntity: Entity,
    isEnemy: boolean,
  ): void {
    const allWeapons = this.getShipWeapons(world, shipEntity);
    const pool = systemPower(world, shipEntity, 'WEAPONS');

    if (isEnemy) {
      // ── Enemy: auto-power in entity-ID order ────────────────────────────────
      let powerBudget = pool;
      for (const [, weapon] of allWeapons) {
        if (powerBudget >= weapon.powerRequired) {
          weapon.isPowered = true;
          powerBudget -= weapon.powerRequired;
        } else {
          weapon.isPowered = false;
        }
      }
    } else {
      // ── Player: respect userPowered; auto-disable rightmost if pool exceeded ─
      let totalCost = 0;
      for (const [, weapon] of allWeapons) {
        if (weapon.userPowered) totalCost += weapon.powerRequired;
      }
      // Disable from right (highest entity-id = end of sorted array) until within budget.
      for (let i = allWeapons.length - 1; i >= 0 && totalCost > pool; i--) {
        const [, weapon] = allWeapons[i];
        if (weapon.userPowered) {
          weapon.userPowered = false;
          totalCost -= weapon.powerRequired;
        }
      }
      // isPowered mirrors userPowered for player weapons.
      for (const [, weapon] of allWeapons) {
        weapon.isPowered = weapon.userPowered;
      }
    }

    // ── Charge and fire ─────────────────────────────────────────────────────
    allWeapons.forEach(([weaponEntity, weapon], slotIndex) => {
      weapon.charge = calculateWeaponCharge(
        weapon.charge,
        weapon.maxCharge,
        weapon.isPowered,
        dt,
        weapon.chargeRateMultiplier,
      );

      if (weapon.charge >= weapon.maxCharge && weapon.targetRoomEntity !== undefined) {
        const tpl = this.getWeaponTemplate(weapon.templateId);
        if (tpl?.type === 'BEAM') {
          this.fireBeam(world, weaponEntity, weapon, slotIndex, shipEntity, isEnemy, tpl);
        } else {
          this.fireWeapon(world, weaponEntity, weapon, slotIndex, shipEntity, isEnemy, tpl);
        }
      }
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Resets charge and spawns the volley: `tpl.projectiles` traveling Projectile entities.
   * For enemy weapons, clears targetRoomEntity after firing so EnemyAISystem
   * can assign a new target for the next shot.
   *
   * If the player ship is cloaked when firing, the cloak is immediately terminated.
   */
  private fireWeapon(
    world: IWorld,
    weaponEntity: Entity,
    weapon: WeaponComponent,
    slotIndex: number,
    shipEntity: Entity,
    isEnemy: boolean,
    tpl: WeaponTemplate | undefined,
  ): void {
    weapon.charge = 0;
    if (weapon.targetRoomEntity === undefined) return;

    // Missile ammo check: consume 1 missile per shot; block if none remain.
    const missileCost = tpl?.missileCost ?? 0;
    if (missileCost > 0) {
      const ship = world.get(shipEntity, Ship);
      if (ship === undefined || ship.missiles < missileCost) {
        // No ammo — abort fire without clearing the target so the player can replenish.
        return;
      }
      ship.missiles -= missileCost;
    }

    // Firing while cloaked terminates the cloak (unless stealth_weapons augment).
    if (!isEnemy) {
      const cloak = world.get(shipEntity, Cloak);
      if (cloak?.isActive === true && !this.hasAugment(world, shipEntity, 'stealth_weapons')) {
        cloak.isActive      = false;
        cloak.durationTimer = 0;
        cloak.cooldownTimer = cloak.maxCooldown;
      }
    }

    // Origin: muzzle tip of this weapon's mounted hardpoint (or WEAPONS room centre fallback).
    const { ox, oy } = this.getOrigin(world, shipEntity, slotIndex);

    // Target: centre of the target room.
    const tPos  = world.get(weapon.targetRoomEntity, Position);
    const tRoom = world.get(weapon.targetRoomEntity, Room);
    if (tPos === undefined || tRoom === undefined) return;
    const tx = tPos.x + (tRoom.width  * TILE_SIZE) / 2;
    const ty = tPos.y + (tRoom.height * TILE_SIZE) / 2;

    // One projectile per shot; a volley's shots fly in a row and hit one after another.
    const starts = volleyStartPoints({ x: ox, y: oy }, { x: tx, y: ty }, tpl?.projectiles ?? 1);
    for (const start of starts) {
      this.spawnProjectile(world, weapon, isEnemy, tpl, start, tx, ty);
    }
    world.emit(WeaponFired, {
      weaponEntity, shipEntity, x: ox, y: oy, weaponType: tpl?.type ?? 'LASER',
    });

    // Clear target for enemy weapons (so AI picks fresh) or player weapons when Autofire is OFF.
    if (isEnemy || !this.isAutofire(world)) {
      weapon.targetRoomEntity = undefined;
    }
  }

  private spawnProjectile(
    world: IWorld,
    weapon: WeaponComponent,
    isEnemy: boolean,
    tpl: WeaponTemplate | undefined,
    start: Point,
    tx: number,
    ty: number,
  ): void {
    const projEntity = world.createEntity();
    const projComp: ProjectileComponent = {
      _type:            'Projectile',
      originX:          start.x,
      originY:          start.y,
      targetX:          tx,
      targetY:          ty,
      speed:            PROJECTILE_SPEED,
      damage:           tpl?.damage.hull ?? 1,
      targetRoomEntity: weapon.targetRoomEntity,
      isEnemyOrigin:    isEnemy,
      accuracy:         tpl?.accuracy     ?? 1.0,
      neverMisses:      tpl?.neverMisses  ?? false,
      weaponType:       tpl?.type         ?? 'LASER',
      visualType:       weapon.templateId.startsWith('flak') ? 'FLAK' : (tpl?.type ?? 'LASER'),
      ionDamage:        tpl?.damage.ion   ?? 0,
      fireChance:       tpl?.fireChance   ?? 0,
      breachChance:     tpl?.breachChance ?? 0,
      history:          [],
      accuracyRolled:   false,
      missMarker:       null,
    };
    const posComp: PositionComponent = { _type: 'Position', x: start.x, y: start.y };

    world.addComponent(projEntity, projComp);
    world.addComponent(projEntity, posComp);
  }

  /**
   * Fires a beam weapon: instantly damages all enemy rooms whose centre-Y
   * falls within the target room's vertical span.
   *
   * Shield mitigation: each active shield layer reduces the beam's hull damage
   * by 1 (down to 0).  Shield layers are NOT consumed by beams.
   */
  private fireBeam(
    world: IWorld,
    weaponEntity: Entity,
    weapon: WeaponComponent,
    slotIndex: number,
    shipEntity: Entity,
    isEnemy: boolean,
    tpl: WeaponTemplate,
  ): void {
    weapon.charge = 0;
    if (weapon.targetRoomEntity === undefined) return;

    // Firing while cloaked terminates the cloak (unless stealth_weapons augment).
    if (!isEnemy) {
      const cloak = world.get(shipEntity, Cloak);
      if (cloak?.isActive === true && !this.hasAugment(world, shipEntity, 'stealth_weapons')) {
        cloak.isActive      = false;
        cloak.durationTimer = 0;
        cloak.cooldownTimer = cloak.maxCooldown;
      }
    }

    // Find target ship entity.
    const targetOwner = world.get(weapon.targetRoomEntity, Owner);
    if (targetOwner === undefined) return;
    const targetShipEntity = targetOwner.shipEntity;

    // Get active shield layers on the target (beams reduce damage per layer, do NOT consume layers).
    const shield = world.get(targetShipEntity, Shield);
    if (shield !== undefined && (shield.superShield ?? 0) > 0) {
      // Super-Shield blocks beams completely and takes 2x room damage.
      const superDmg = Math.max(1, tpl.damage.hull * 2);
      shield.superShield = Math.max(0, (shield.superShield ?? 0) - superDmg);
      const { ox, oy } = this.getOrigin(world, shipEntity, slotIndex);
      const targetPos = world.get(weapon.targetRoomEntity, Position);
      const tx = (targetPos?.x ?? ox) + TILE_SIZE / 2;
      const ty = (targetPos?.y ?? oy) + TILE_SIZE / 2;
      world.emit(WeaponFired, { weaponEntity, shipEntity, x: ox, y: oy, weaponType: 'BEAM' });
      world.emit(BeamFired, { x1: ox, y1: oy, x2: tx, y2: ty, fromPlayer: !isEnemy });
      world.emit(ShieldHit, { shipEntity: targetShipEntity, x: tx, y: ty, weaponType: 'BEAM', layersLeft: Math.floor(shield.currentLayers), fromPlayer: !isEnemy });
      if (isEnemy) weapon.targetRoomEntity = undefined;
      return;
    }
    const activeLayers = shield !== undefined ? Math.floor(shield.currentLayers) : 0;
    const effectiveDamage = Math.max(0, tpl.damage.hull - activeLayers);

    // Determine the beam's Y sweep from the target room centre.
    const tPos  = world.get(weapon.targetRoomEntity, Position);
    const tRoom = world.get(weapon.targetRoomEntity, Room);
    if (tPos === undefined || tRoom === undefined) return;
    const beamY = tPos.y + (tRoom.height * TILE_SIZE) / 2;

    // Instant multi-room damage: hit every target-ship room whose vertical span contains beamY.
    if (effectiveDamage > 0) {
      const targetShip = world.get(targetShipEntity, Ship);
      for (const roomEntity of ownedBy(world, targetShipEntity, [Room, Position])) {
        const pos  = world.get(roomEntity, Position);
        const room = world.get(roomEntity, Room);
        if (pos === undefined || room === undefined) continue;

        const roomTop    = pos.y;
        const roomBottom = pos.y + room.height * TILE_SIZE;
        if (beamY < roomTop || beamY > roomBottom) continue;

        // Apply system damage.
        damageSystem(world, roomEntity, effectiveDamage);

        // Apply hull damage (once per room hit, not per shield).
        if (targetShip !== undefined && targetShip.currentHull > 0) {
          targetShip.currentHull = Math.max(0, targetShip.currentHull - effectiveDamage);
        }
      }
    }

    // The beam line is drawn by CombatFxRenderSystem.
    const { ox, oy } = this.getOrigin(world, shipEntity, slotIndex);
    const endX = tPos.x + (tRoom.width * TILE_SIZE) / 2;
    world.emit(BeamFired, { x1: ox, y1: oy, x2: endX, y2: beamY, fromPlayer: !isEnemy });
    world.emit(WeaponFired, { weaponEntity, shipEntity, x: ox, y: oy, weaponType: 'BEAM' });

    // Clear target for enemy so AI picks a fresh room next shot, or player when Autofire is OFF.
    if (isEnemy || !this.isAutofire(world)) weapon.targetRoomEntity = undefined;
  }

  /** Defaults to true in minimal unit-test worlds that did not register Settings. */
  private isAutofire(world: IWorld): boolean {
    try { return world.resource(Settings).autofire; } catch { return true; }
  }

  /**
   * Returns the muzzle pixel position of hardpoint `slotIndex` on the ship's hull,
   * falling back to the WEAPONS room centre if the ship has no rooms/faction.
   */
  private getOrigin(world: IWorld, shipEntity: Entity, slotIndex: number): { ox: number; oy: number } {
    const ship    = world.get(shipEntity, Ship);
    const faction = world.get(shipEntity, Faction);
    if (ship !== undefined && faction !== undefined) {
      const rooms: RoomComponent[] = [];
      let originX = Infinity, originY = Infinity;
      for (const e of ownedBy(world, shipEntity, [Room, Position])) {
        const room = world.get(e, Room);
        const pos  = world.get(e, Position);
        if (room === undefined || pos === undefined) continue;
        rooms.push(room);
        originX = Math.min(originX, pos.x - room.x * TILE_SIZE);
        originY = Math.min(originY, pos.y - room.y * TILE_SIZE);
      }
      if (rooms.length > 0) {
        const hp = shipHardpoints(rooms, hullSpecOf(ship.id, faction.id), originX, originY)[slotIndex];
        if (hp !== undefined) return { ox: hp.muzzleX, oy: hp.muzzleY };
      }
    }
    for (const entity of ownedBy(world, shipEntity, [Room, System, Position])) {
      const sys = world.get(entity, System);
      if (sys?.type !== 'WEAPONS') continue;
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
      if (pos !== undefined && room !== undefined) {
        return {
          ox: pos.x + (room.width  * TILE_SIZE) / 2,
          oy: pos.y + (room.height * TILE_SIZE) / 2,
        };
      }
    }
    // Fallback: first room owned by this ship.
    for (const entity of ownedBy(world, shipEntity, [Room, Position])) {
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
      if (pos !== undefined && room !== undefined) {
        return {
          ox: pos.x + (room.width  * TILE_SIZE) / 2,
          oy: pos.y + (room.height * TILE_SIZE) / 2,
        };
      }
    }
    return { ox: 0, oy: 0 };
  }

  /** Returns the WeaponTemplate for the given id, or undefined if not loaded. */
  private getWeaponTemplate(templateId: string): WeaponTemplate | undefined {
    const templates = AssetLoader.getJSON<WeaponTemplate[]>('weapons');
    return templates?.find((t) => t.id === templateId);
  }

  /** Returns true if the given ship has the named augment installed. */
  private hasAugment(world: IWorld, shipEntity: Entity, augmentId: string): boolean {
    const ship = world.get(shipEntity, Ship);
    return ship?.augments.includes(augmentId) ?? false;
  }

  /** Returns [entity, WeaponComponent] pairs for a given ship, sorted by entity ID. */
  private getShipWeapons(world: IWorld, shipEntity: Entity): Array<[Entity, WeaponComponent]> {
    const result: Array<[Entity, WeaponComponent]> = [];
    for (const entity of ownedBy(world, shipEntity, [Weapon])) {
      const weapon = world.get(entity, Weapon);
      if (weapon !== undefined) result.push([entity, weapon]);
    }
    result.sort(([a], [b]) => a - b);
    return result;
  }
}
