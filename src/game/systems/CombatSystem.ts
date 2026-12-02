import { AssetLoader } from '../../utils/AssetLoader';
import { Time } from '../../engine/Time';
import { TILE_SIZE } from '../constants';
import { calculateWeaponCharge } from '../logic/WeaponMath';
import { Cloak } from '../components/CloakComponent';
import { Owner } from '../components/OwnerComponent';
import { Position, type PositionComponent } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { Shield } from '../components/ShieldComponent';
import { Ship } from '../components/ShipComponent';
import { System } from '../components/SystemComponent';
import { Weapon, type WeaponComponent } from '../components/WeaponComponent';
import { Reactor } from '../components/ReactorComponent';
import { ownedBy, findShip } from '../logic/ShipQueries';
import { volleyStartPoints, type Point } from '../logic/VolleyMath';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { ProjectileComponent } from '../components/ProjectileComponent';
import type { WeaponTemplate } from '../data/WeaponTemplate';

/**
 * A beam weapon line drawn for a brief duration after firing.
 * RenderSystem reads these each frame to draw the beam visual.
 */
export interface BeamDisplay {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  /** Seconds remaining before the beam visual is removed. */
  timer: number;
}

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
  /** Beam visuals rendered for a short duration after a beam fires. */
  private readonly beamDisplays: BeamDisplay[] = [];

  /** Returns the current beam display list (read-only view for RenderSystem). */
  getBeamDisplays(): ReadonlyArray<BeamDisplay> { return this.beamDisplays; }

  update(world: IWorld): void {
    const dt = Math.min(Time.deltaTime, MAX_DT);

    // Tick down and remove expired beam displays.
    for (let i = this.beamDisplays.length - 1; i >= 0; i--) {
      this.beamDisplays[i].timer -= dt;
      if (this.beamDisplays[i].timer <= 0) this.beamDisplays.splice(i, 1);
    }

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
    const pool = this.getWeaponSystemPower(world, shipEntity);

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
    for (const [, weapon] of allWeapons) {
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
          this.fireBeam(world, weapon, shipEntity, isEnemy, tpl);
        } else {
          this.fireWeapon(world, weapon, shipEntity, isEnemy, tpl);
        }
      }
    }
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
    weapon: WeaponComponent,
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

    // Origin: centre of the ship's WEAPONS room.
    const { ox, oy } = this.getOrigin(world, shipEntity);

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

    // Clear target for enemy weapons so AI picks a fresh room next shot.
    if (isEnemy) {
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
      visualType:       tpl?.type         ?? 'LASER',
      ionDamage:        tpl?.damage.ion   ?? 0,
      fireChance:       tpl?.fireChance   ?? 0,
      breachChance:     tpl?.breachChance ?? 0,
      history:          [],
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
    weapon: WeaponComponent,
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
        const sys = world.get(roomEntity, System);
        if (sys !== undefined && sys.maxCapacity > 0) {
          sys.maxCapacity  = Math.max(0, sys.maxCapacity  - effectiveDamage);
          sys.damageAmount = sys.damageAmount + effectiveDamage;
          if (sys.currentPower > sys.maxCapacity) {
            const lostPower = sys.currentPower - sys.maxCapacity;
            sys.currentPower = sys.maxCapacity;
            const reactor = world.get(targetShipEntity, Reactor);
            if (reactor !== undefined) reactor.currentPower += lostPower;
          }
        }

        // Apply hull damage (once per room hit, not per shield).
        if (targetShip !== undefined && targetShip.currentHull > 0) {
          targetShip.currentHull = Math.max(0, targetShip.currentHull - effectiveDamage);
        }
      }
    }

    // Build beam display line for RenderSystem.
    const { ox, oy } = this.getOrigin(world, shipEntity);
    const beamColor  = isEnemy ? '#ff6600' : '#00ff88';
    const endX = tPos.x + (tRoom.width * TILE_SIZE) / 2;
    this.beamDisplays.push({ x1: ox, y1: oy, x2: endX, y2: beamY, color: beamColor, timer: 0.45 });

    // Clear target for enemy so AI picks a fresh room next shot.
    if (isEnemy) weapon.targetRoomEntity = undefined;
  }

  /**
   * Returns the pixel centre of the ship's WEAPONS system room,
   * falling back to the first owned room if no WEAPONS room is found.
   */
  private getOrigin(world: IWorld, shipEntity: Entity): { ox: number; oy: number } {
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

  /**
   * Returns effective power for the WEAPONS system (currentPower + zoltanBonus).
   */
  private getWeaponSystemPower(world: IWorld, shipEntity: Entity): number {
    for (const entity of ownedBy(world, shipEntity, [System])) {
      const sys = world.get(entity, System);
      if (sys?.type === 'WEAPONS') return sys.currentPower + sys.zoltanBonus;
    }
    return 0;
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
