import { Time } from '../../engine/Time';
import { TILE_SIZE } from '../constants';
import { WeaponFired } from '../events/WeaponFiredEvent';
import { FLAGSHIP_ID, flagshipPhaseConfig } from '../logic/FinalBattle';
import { roomAt } from '../logic/ShipRooms';
import { repowerShip } from '../logic/ShipPowerPlan';
import { Boarder } from '../components/BoarderComponent';
import { Crew } from '../components/CrewComponent';
import { Oxygen } from '../components/OxygenComponent';
import { Owner } from '../components/OwnerComponent';
import { Pathfinding, type PathfindingComponent } from '../components/PathfindingComponent';
import { Position, type PositionComponent } from '../components/PositionComponent';
import type { ProjectileComponent } from '../components/ProjectileComponent';
import { Room } from '../components/RoomComponent';
import { System } from '../components/SystemComponent';
import { Weapon, type WeaponComponent } from '../components/WeaponComponent';
import { Run } from '../resources/RunState';
import { crewFaction, ownedBy, findPlayerShip, findEnemyShip } from '../logic/ShipQueries';
import { findCrewPath } from '../logic/ShipPaths';
import type { IWorld } from '../../engine/IWorld';
import type { GridCoord } from '../data/GridCoord';
import type { MannedStation } from '../logic/StationManning';

/** Stations enemy crew fill, in this order (the systems crew can man, logic/StationManning). */
const MANNING_ORDER: readonly MannedStation[] = ['PILOTING', 'ENGINES', 'WEAPONS'];

/** Weight assigned to high-priority rooms (SHIELDS, WEAPONS, critical OXYGEN). */
const HIGH_PRIORITY_WEIGHT = 3;
/** Weight assigned to normal rooms. */
const NORMAL_PRIORITY_WEIGHT = 1;
/** O2 threshold below which the OXYGEN room is treated as high-priority. */
const O2_CRITICAL_THRESHOLD = 50;
/** HP fraction below which crew flee to the MEDBAY. */
const MEDBAY_FLEE_HP_FRACTION = 0.25;

/**
 * Deterministic FTL-style enemy AI.
 *
 * Each frame this system:
 *   1. Puts free reactor power back into systems (logic/ShipPowerPlan), then powers weapons
 *      from the WEAPONS system pool.
 *   2. Assigns weighted room targets to fully-charged weapons, preferring SHIELDS/WEAPONS.
 *   3. Spreads multi-shot weapon fire — never picks the same room twice in a row.
 *   4. Runs enemy crew AI: flee to MEDBAY if dying, man PILOTING/ENGINES, repair systems.
 */
export class EnemyAISystem {
  /** Tracks the last room entity targeted per weapon entity (for spread-fire rule). */
  private readonly lastTargetPerWeapon = new Map<number, number>();

  update(world: IWorld): void {
    const enemyShipEntity = findEnemyShip(world)?.entity ?? null;
    if (enemyShipEntity === null) return;

    const playerShipEntity = findPlayerShip(world)?.entity ?? null;
    if (playerShipEntity === null) return;

    // ── 1. Re-power systems (repaired, ion-freed or storm-returned bars), then weapons ──
    repowerShip(world, enemyShipEntity);
    this.powerEnemyWeapons(world, enemyShipEntity);

    // ── 2 & 3. Weighted targeting + spread-fire ─────────────────────────────
    this.assignWeaponTargets(world, enemyShipEntity, playerShipEntity);

    // ── 4. Enemy crew AI ────────────────────────────────────────────────────
    this.runCrewAI(world, enemyShipEntity);

    // ── 5. Rebel Flagship Phase 2 (Drone Surge) & Phase 3 (Power Surge) ─────
    this.runFlagshipSurge(world, enemyShipEntity, playerShipEntity);
  }

  private runFlagshipSurge(world: IWorld, enemyShipEntity: number, playerShipEntity: number): void {
    const enemy = findEnemyShip(world);
    if (enemy === null || enemy.ship.id !== FLAGSHIP_ID) return;
    const run = world.resource(Run);
    const cfg = flagshipPhaseConfig(run.flagshipPhase);
    if (cfg.surgeInterval <= 0 || cfg.surgeShots <= 0) return;

    run.flagshipSurgeTimer -= Time.deltaTime;
    if (run.flagshipSurgeTimer > 0) return;
    run.flagshipSurgeTimer = cfg.surgeInterval;

    // Pick origin near enemy ship nose and fire a multi-shot laser burst at random player rooms.
    const enemyRooms = ownedBy(world, enemyShipEntity, [Room, Position]);
    const playerRooms = ownedBy(world, playerShipEntity, [Room, Position]);
    if (enemyRooms.length === 0 || playerRooms.length === 0) return;
    const srcPos = world.get(enemyRooms[0], Position)!;
    const ox = srcPos.x;
    const oy = srcPos.y + TILE_SIZE;

    for (let i = 0; i < cfg.surgeShots; i++) {
      const targetEntity = playerRooms[Math.floor(Math.random() * playerRooms.length)];
      const tr = world.get(targetEntity, Room)!;
      const tp = world.get(targetEntity, Position)!;
      const tx = tp.x + (tr.width * TILE_SIZE) / 2;
      const ty = tp.y + (tr.height * TILE_SIZE) / 2;
      const projE = world.createEntity();
      const proj: ProjectileComponent = {
        _type: 'Projectile', originX: ox, originY: oy + (i - cfg.surgeShots / 2) * 14,
        targetX: tx, targetY: ty, speed: 540, damage: 1,
        targetRoomEntity: targetEntity, isEnemyOrigin: true,
        accuracy: 0.9, neverMisses: false, weaponType: 'LASER', visualType: 'LASER',
        ionDamage: 0, fireChance: 0.1, breachChance: 0,
        history: [], accuracyRolled: false, missMarker: null,
      };
      const pos: PositionComponent = { _type: 'Position', x: proj.originX, y: proj.originY };
      world.addComponent(projE, proj);
      world.addComponent(projE, pos);
    }
    world.emit(WeaponFired, { weaponEntity: enemyShipEntity, shipEntity: enemyShipEntity, x: ox, y: oy, weaponType: 'LASER' });
  }

  // ── Weapon powering ───────────────────────────────────────────────────────

  /**
   * Explicitly sets `weapon.isPowered` for each enemy weapon in entity-ID order,
   * consuming from the enemy WEAPONS system power budget.
   *
   * Without this, weapons are powered AFTER EnemyAISystem runs (in CombatSystem),
   * so targeting checks for `isPowered` would always see false on the current frame.
   */
  private powerEnemyWeapons(world: IWorld, enemyShipEntity: number): void {
    const pool = this.getWeaponSystemPower(world, enemyShipEntity);
    let budget = pool;

    const weapons = this.getShipWeapons(world, enemyShipEntity);
    for (const [, weapon] of weapons) {
      if (budget >= weapon.powerRequired) {
        weapon.isPowered = true;
        budget -= weapon.powerRequired;
      } else {
        weapon.isPowered = false;
      }
    }
  }

  // ── Weighted targeting ────────────────────────────────────────────────────

  private assignWeaponTargets(
    world: IWorld,
    enemyShipEntity: number,
    playerShipEntity: number,
  ): void {
    const playerRooms = this.getShipRooms(world, playerShipEntity);
    if (playerRooms.length === 0) return;

    // Build weighted list of player rooms.
    const weighted = this.buildWeightedRooms(world, playerRooms);

    const weapons = this.getShipWeapons(world, enemyShipEntity);
    for (const [weaponEntity, weapon] of weapons) {
      // Only assign a target to powered, fully-charged weapons with no current target.
      if (!weapon.isPowered) continue;
      if (weapon.charge < weapon.maxCharge) continue;
      if (weapon.targetRoomEntity !== undefined) continue;

      // Pick a weighted-random room, avoiding the last room this weapon targeted.
      const lastTarget = this.lastTargetPerWeapon.get(weaponEntity);
      const chosen = this.pickWeightedRoom(weighted, lastTarget);

      weapon.targetRoomEntity = chosen;
      this.lastTargetPerWeapon.set(weaponEntity, chosen);
    }

    // Purge stale entries for weapons that no longer exist.
    for (const weaponEntity of this.lastTargetPerWeapon.keys()) {
      if (world.get(weaponEntity, Weapon) === undefined) {
        this.lastTargetPerWeapon.delete(weaponEntity);
      }
    }
  }

  /**
   * Returns a weighted array for the player's rooms.
   * SHIELDS and WEAPONS rooms receive HIGH weight.
   * OXYGEN room gets HIGH weight if the player's average O2 is below the critical threshold.
   * All other rooms get NORMAL weight.
   */
  private buildWeightedRooms(
    world: IWorld,
    playerRooms: number[],
  ): Array<{ entity: number; weight: number }> {
    // Check whether the player's average oxygen is critical.
    let totalO2 = 0;
    let o2Count = 0;
    for (const roomEntity of playerRooms) {
      const o2 = world.get(roomEntity, Oxygen);
      if (o2 !== undefined) { totalO2 += o2.level; o2Count++; }
    }
    const avgO2 = o2Count > 0 ? totalO2 / o2Count : 100;
    const o2Critical = avgO2 < O2_CRITICAL_THRESHOLD;

    const result: Array<{ entity: number; weight: number }> = [];

    for (const roomEntity of playerRooms) {
      const sys = world.get(roomEntity, System);
      let weight = NORMAL_PRIORITY_WEIGHT;

      if (sys !== undefined) {
        const t = sys.type;
        if (t === 'SHIELDS' || t === 'WEAPONS') {
          weight = HIGH_PRIORITY_WEIGHT;
        } else if (t === 'OXYGEN' && o2Critical) {
          weight = HIGH_PRIORITY_WEIGHT;
        }
      }

      result.push({ entity: roomEntity, weight });
    }

    return result;
  }

  /**
   * Weighted random selection. If `excludeEntity` is provided (spread-fire rule)
   * and the candidate list has more than one distinct entity, the excluded room
   * is removed before the roll.
   */
  private pickWeightedRoom(
    weighted: Array<{ entity: number; weight: number }>,
    excludeEntity: number | undefined,
  ): number {
    // Filter out the last-targeted room when there are other options.
    let pool = weighted;
    if (excludeEntity !== undefined && weighted.length > 1) {
      const filtered = weighted.filter((e) => e.entity !== excludeEntity);
      if (filtered.length > 0) pool = filtered;
    }

    const totalWeight = pool.reduce((s, e) => s + e.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const entry of pool) {
      roll -= entry.weight;
      if (roll <= 0) return entry.entity;
    }
    return pool[pool.length - 1].entity;
  }

  // ── Crew AI ───────────────────────────────────────────────────────────────

  /**
   * Runs four-priority AI for each enemy crew member:
   *   P1 (Self-Preservation) — HP < 25% → walk to MEDBAY (if powered).
   *   P2 (Intruders)         — player boarders aboard → everyone else goes to fight them.
   *   P3 (Repair)            — one crew member walks to the most damaged room nobody is in.
   *   P4 (Manning)           — stay at a station, else walk to the first unmanned one
   *                            (MANNING_ORDER: PILOTING, ENGINES, WEAPONS).
   */
  private runCrewAI(world: IWorld, enemyShipEntity: number): void {
    const medbayRoom   = this.findSystemRoom(world, enemyShipEntity, 'MEDBAY');
    // Stations in the order the crew fills them.
    const stationRooms = MANNING_ORDER
      .map((type) => this.findSystemRoom(world, enemyShipEntity, type))
      .filter((room): room is number => room !== null);
    const repairTarget = this.findMostDamagedRoom(world, enemyShipEntity);
    const intruderRoom = this.findIntruderRoom(world, enemyShipEntity);

    // Determine which rooms are currently manned.
    const mannedRooms = this.getMannedRooms(world, enemyShipEntity);

    for (const crewEntity of ownedBy(world, enemyShipEntity, [Crew, Pathfinding, Position])) {
      // Player boarders stand on this ship but do not take orders from its AI.
      if (world.get(crewEntity, Boarder) !== undefined) continue;

      const crew        = world.get(crewEntity, Crew);
      const pathfinding = world.get(crewEntity, Pathfinding);
      const pos         = world.get(crewEntity, Position);
      if (crew === undefined || pathfinding === undefined || pos === undefined) continue;

      // Skip crew that are already moving (have a non-empty path).
      if (pathfinding.path.length > 0) continue;

      // ── Priority 1: Self-Preservation ─────────────────────────────────────
      const hpFraction = crew.health / crew.maxHealth;
      if (hpFraction < MEDBAY_FLEE_HP_FRACTION && medbayRoom !== null) {
        if (this.isSystemPowered(world, enemyShipEntity, 'MEDBAY')) {
          this.sendCrewTo(world, enemyShipEntity, pathfinding, pos, medbayRoom);
          continue;
        }
      }

      // ── Priority 2: Intruders ─────────────────────────────────────────────
      // As in the original, the crew leave their stations to fight boarders.
      const here = roomAt(world, enemyShipEntity, pos.x, pos.y);
      if (intruderRoom !== null) {
        if (here !== intruderRoom) this.sendCrewTo(world, enemyShipEntity, pathfinding, pos, intruderRoom);
        continue;
      }

      // ── Priority 3: Repair ────────────────────────────────────────────────
      // One crew member goes to the most damaged room if nobody is in it yet.
      if (repairTarget !== null && !mannedRooms.has(repairTarget)) {
        this.sendCrewTo(world, enemyShipEntity, pathfinding, pos, repairTarget);
        mannedRooms.add(repairTarget);
        continue;
      }
      if (here !== null && here === repairTarget) continue; // keep repairing

      // ── Priority 4: Manning ───────────────────────────────────────────────
      // Crew already at a station keep manning it; the others fill the first free one.
      if (here !== null && stationRooms.includes(here)) continue;
      const freeStation = stationRooms.find((room) => !mannedRooms.has(room));
      if (freeStation !== undefined) {
        this.sendCrewTo(world, enemyShipEntity, pathfinding, pos, freeStation);
        mannedRooms.add(freeStation); // claim this slot so other crew don't also rush there
      }
    }
  }

  /**
   * Sends a crew member along an A* path (through doors, logic/ShipPaths) to the centre tile of
   * `targetRoomEntity` on their ship. No-op if they are already there or it is unreachable.
   */
  private sendCrewTo(
    world: IWorld,
    shipEntity: number,
    pathfinding: PathfindingComponent,
    crewPos: PositionComponent,
    targetRoomEntity: number,
  ): void {
    const tRoom = world.get(targetRoomEntity, Room);
    if (tRoom === undefined) return;
    const target: GridCoord = {
      x: tRoom.x + Math.floor(tRoom.width  / 2),
      y: tRoom.y + Math.floor(tRoom.height / 2),
    };
    const path = findCrewPath(world, shipEntity, crewPos, target);
    if (path === null || path.length === 0) return;
    pathfinding.targetX = target.x;
    pathfinding.targetY = target.y;
    pathfinding.path    = path;
  }

  // ── Room queries ──────────────────────────────────────────────────────────

  /** A room of the ship where player boarders stand, or null if there are none. */
  private findIntruderRoom(world: IWorld, shipEntity: number): number | null {
    for (const crewEntity of ownedBy(world, shipEntity, [Crew, Position])) {
      if (crewFaction(world, crewEntity) !== 'PLAYER') continue;
      const pos = world.get(crewEntity, Position);
      const room = pos === undefined ? null : roomAt(world, shipEntity, pos.x, pos.y);
      if (room !== null) return room;
    }
    return null;
  }

  private findSystemRoom(
    world: IWorld,
    shipEntity: number,
    systemType: string,
  ): number | null {
    for (const roomEntity of ownedBy(world, shipEntity, [Room, System])) {
      const sys = world.get(roomEntity, System);
      if (sys?.type === systemType) return roomEntity;
    }
    return null;
  }

  private isSystemPowered(world: IWorld, shipEntity: number, systemType: string): boolean {
    for (const entity of ownedBy(world, shipEntity, [System])) {
      const sys = world.get(entity, System);
      if (sys?.type === systemType) return sys.currentPower > 0;
    }
    return false;
  }

  /**
   * Returns the room entity with the highest `damageAmount` among all system rooms
   * on the given ship. Returns null if all systems are pristine.
   */
  private findMostDamagedRoom(world: IWorld, shipEntity: number): number | null {
    let worstEntity: number | null = null;
    let worstDamage = 0;

    for (const roomEntity of ownedBy(world, shipEntity, [Room, System])) {
      const sys = world.get(roomEntity, System);
      if (sys === undefined) continue;
      if (sys.damageAmount > worstDamage) {
        worstDamage = sys.damageAmount;
        worstEntity = roomEntity;
      }
    }

    return worstEntity;
  }

  /**
   * Returns a Set of room entities currently occupied by at least one crew member
   * of the given ship.
   */
  private getMannedRooms(world: IWorld, shipEntity: number): Set<number> {
    const manned = new Set<number>();
    for (const crewEntity of ownedBy(world, shipEntity, [Crew, Position])) {
      if (world.get(crewEntity, Boarder) !== undefined) continue; // boarders do not man
      const crewPos = world.get(crewEntity, Position);
      if (crewPos === undefined) continue;
      const room = roomAt(world, shipEntity, crewPos.x, crewPos.y);
      if (room !== null) manned.add(room);
    }
    return manned;
  }

  // ── Ship / weapon helpers ─────────────────────────────────────────────────

  private getShipRooms(world: IWorld, shipEntity: number): number[] {
    const result: number[] = [];
    for (const entity of world.query([Room, Owner])) {
      const ownerComp = world.get(entity, Owner);
      if (ownerComp?.shipEntity === shipEntity) result.push(entity);
    }
    return result;
  }

  private getShipWeapons(world: IWorld, shipEntity: number): Array<[number, WeaponComponent]> {
    const result: Array<[number, WeaponComponent]> = [];
    for (const entity of ownedBy(world, shipEntity, [Weapon])) {
      const weapon = world.get(entity, Weapon);
      if (weapon !== undefined) result.push([entity, weapon]);
    }
    result.sort(([a], [b]) => a - b);
    return result;
  }

  /** Returns effective WEAPONS system power (currentPower + zoltanBonus) for a ship. */
  private getWeaponSystemPower(world: IWorld, shipEntity: number): number {
    for (const entity of ownedBy(world, shipEntity, [System])) {
      const sys = world.get(entity, System);
      if (sys?.type === 'WEAPONS') return sys.currentPower + sys.zoltanBonus;
    }
    return 0;
  }
}
