import { AssetLoader } from '../../utils/AssetLoader';
import { FLAGSHIP_FINAL_PHASE, FLAGSHIP_ID } from '../logic/FinalBattle';
import { generateCombatReward } from '../logic/RewardGenerator';
import { Projectile } from '../components/ProjectileComponent';
import { Explosion } from '../components/ExplosionComponent';
import { Room } from '../components/RoomComponent';
import { TILE_SIZE } from '../constants';
import { Boarder } from '../components/BoarderComponent';
import { Crew } from '../components/CrewComponent';
import { Faction } from '../components/FactionComponent';
import { Owner } from '../components/OwnerComponent';
import { Pathfinding } from '../components/PathfindingComponent';
import { Position } from '../components/PositionComponent';
import { System } from '../components/SystemComponent';
import { ownedBy, findPlayerShip, findEnemyShip } from '../logic/ShipQueries';
import { Run } from '../resources/RunState';
import { Settings } from '../resources/Settings';
import type { Reward } from '../logic/RewardGenerator';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { WeaponTemplate } from '../data/WeaponTemplate';

/**
 * Handles end-of-combat conditions: Victory (enemy hull → 0) and Game Over (player hull → 0
 * or all player crew dead).
 *
 * Usage (see CombatScene, VictoryScene):
 *   • During COMBAT: call `checkCombatEnd(world)` each frame.
 *     It returns 'VICTORY', 'RUN_WON', 'GAME_OVER', or null.
 *   • After VICTORY: `getReward()` / `wasCrewKill()` feed VictoryScreen (ui/).
 *   • Call `reset()` when starting a new combat session.
 */
export class VictorySystem {
  private triggered      = false;
  private pendingReward: Reward | null = null;
  private victoryIsCrewKill = false;
  private flagshipPhaseCleared = false;
  /**
   * True once the enemy has been seen with at least one living crew member in this fight.
   * Dead crew entities are destroyed, so "no enemy crew left" only means a crew kill if
   * there was crew to begin with (automated ships start empty).
   */
  private enemyHadCrew = false;

  /** Returns the reward generated when the VICTORY condition was met. */
  getReward(): Reward | null { return this.pendingReward; }

  /** True if the last victory was a crew kill (+25 % scrap). */
  wasCrewKill(): boolean { return this.victoryIsCrewKill; }

  /** True if the current VICTORY overlay is a cleared Flagship phase (Phase 1 or 2). */
  wasFlagshipPhaseClear(): boolean { return this.flagshipPhaseCleared; }

  /** Clears trigger state. Call before each new combat encounter. */
  reset(): void {
    this.triggered            = false;
    this.pendingReward        = null;
    this.victoryIsCrewKill    = false;
    this.flagshipPhaseCleared = false;
    this.enemyHadCrew         = false;
  }

  // ── Combat-phase detection ────────────────────────────────────────────────

  /**
   * Checks if the combat should end this frame.
   * @returns 'VICTORY' if the enemy is destroyed or its crew is dead ('RUN_WON' if that enemy
   *          is the flagship of the final battle), 'GAME_OVER' if the player is defeated,
   *          null otherwise.
   */
  checkCombatEnd(world: IWorld): 'VICTORY' | 'RUN_WON' | 'GAME_OVER' | null {
    if (this.triggered) return null;

    if (this.isPlayerDefeated(world)) {
      this.triggered = true;
      return 'GAME_OVER';
    }

    // Crew Kill: all enemy crew are dead (requires at least one enemy crew to have existed).
    if (this.isEnemyCrewDead(world)) {
      this.triggered          = true;
      this.victoryIsCrewKill  = true;
      const run = world.resource(Run);
      run.stats.shipsDefeated += 1;
      run.stats.crewKills     += 1;
      const weaponIds = this.collectWeaponIds();
      this.pendingReward = generateCombatReward(
        run.sectorNumber, weaponIds, 'CREW_KILL', world.resource(Settings).difficulty,
      );
      return this.victoryOutcome(world);
    }

    // Hull Destruction: enemy hull reaches 0.
    if (!this.isEnemyAlive(world)) {
      this.triggered         = true;
      this.victoryIsCrewKill = false;
      const run = world.resource(Run);
      run.stats.shipsDefeated += 1;
      const weaponIds = this.collectWeaponIds();
      this.pendingReward = generateCombatReward(
        run.sectorNumber, weaponIds, 'HULL', world.resource(Settings).difficulty,
      );
      return this.victoryOutcome(world);
    }

    return null;
  }

  // ── Enemy cleanup ──────────────────────────────────────────────────────────

  /**
   * Destroys all ECS entities belonging to the enemy ship.
   * Called when the player collects the reward, at the start of the next encounter and
   * when a new run starts.
   */
  destroyEnemyShip(world: IWorld): void {
    const enemyShipEntity = findEnemyShip(world)?.entity;

    // Shots and explosions still in flight belong to the fight that just ended.
    for (const entity of world.query([Projectile])) world.destroyEntity(entity);
    for (const entity of world.query([Explosion]))  world.destroyEntity(entity);

    if (enemyShipEntity === undefined) return;

    // After a crew kill the boarding party comes home. When the ship is destroyed by hull
    // damage (or left behind by an FTL escape) boarders are lost with it — as in FTL.
    if (this.victoryIsCrewKill) this.returnBoardersHome(world, enemyShipEntity);

    for (const entity of world.query([Owner])) {
      const owner = world.get(entity, Owner);
      if (owner?.shipEntity === enemyShipEntity) world.destroyEntity(entity);
    }
    world.destroyEntity(enemyShipEntity);
  }

  /** Moves every boarder standing on `fromShip` back onto a room tile of its home ship. */
  private returnBoardersHome(world: IWorld, fromShip: Entity): void {
    for (const entity of world.query([Crew, Owner, Boarder, Position])) {
      const owner   = world.get(entity, Owner);
      const boarder = world.get(entity, Boarder);
      const pos     = world.get(entity, Position);
      if (owner === undefined || boarder === undefined || pos === undefined) continue;
      if (owner.shipEntity !== fromShip) continue;

      const tile = this.findReturnTile(world, boarder.homeShip);
      if (tile === null) continue; // home ship gone — boarder is lost with the enemy ship

      owner.shipEntity = boarder.homeShip;
      pos.x = tile.x;
      pos.y = tile.y;
      const path = world.get(entity, Pathfinding);
      if (path !== undefined) path.path = [];
      world.removeComponent(entity, Boarder);
    }
  }

  /**
   * Pixel centre of the first tile of the home ship's TELEPORTER room, or of any room
   * if the ship has no teleporter. Null if the ship has no rooms.
   */
  private findReturnTile(world: IWorld, shipEntity: Entity): { x: number; y: number } | null {
    let fallback: { x: number; y: number } | null = null;
    for (const roomEntity of ownedBy(world, shipEntity, [Room, Position])) {
      const pos = world.get(roomEntity, Position);
      if (pos === undefined) continue;
      const tile = { x: pos.x + TILE_SIZE / 2, y: pos.y + TILE_SIZE / 2 };
      const sys  = world.get(roomEntity, System);
      if (sys?.type === 'TELEPORTER') return tile;
      fallback ??= tile;
    }
    return fallback;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** Beating Phase 3 of the flagship ends the run; Phase 1/2 give resupply and retreat. */
  private victoryOutcome(world: IWorld): 'VICTORY' | 'RUN_WON' {
    if (findEnemyShip(world)?.ship.id !== FLAGSHIP_ID) return 'VICTORY';
    const run = world.resource(Run);
    if (run.flagshipPhase >= FLAGSHIP_FINAL_PHASE) return 'RUN_WON';
    this.flagshipPhaseCleared = true;
    this.pendingReward = { scrap: 60, fuel: 3, missiles: 4, droneParts: 2 };
    return 'VICTORY';
  }

  private isEnemyAlive(world: IWorld): boolean {
    const enemy = findEnemyShip(world);
    return enemy !== null && enemy.ship.currentHull > 0;
  }

  private isPlayerDefeated(world: IWorld): boolean {
    // Condition 1: player hull ≤ 0.
    const player = findPlayerShip(world);
    if (player !== null && player.ship.currentHull <= 0) return true;

    // Condition 2: no living player crew left — aboard or boarding.
    // Dead crew entities are destroyed by CrewSystem / ProjectileSystem, so count the living.
    return this.countLivingCrew(world, 'PLAYER') === 0;
  }

  /**
   * Living crew members fighting for `faction`. Allegiance is the home ship for boarders
   * (BoarderComponent) and otherwise the ship the crew member stands on (OwnerComponent).
   */
  private countLivingCrew(world: IWorld, faction: 'PLAYER' | 'ENEMY'): number {
    let count = 0;
    for (const entity of world.query([Crew, Owner])) {
      const crew    = world.get(entity, Crew);
      const owner   = world.get(entity, Owner);
      if (crew === undefined || owner === undefined || crew.health <= 0) continue;
      const boarder = world.get(entity, Boarder);
      const side    = boarder?.homeShip ?? owner.shipEntity;
      if (this.getShipFaction(world, side) === faction) count++;
    }
    return count;
  }

  private getShipFaction(world: IWorld, shipEntity: number): string | undefined {
    const faction = world.get(shipEntity, Faction);
    return faction?.id;
  }

  /** Collects all weapon IDs from the loaded weapons.json for the loot drop pool. */
  private collectWeaponIds(): string[] {
    const templates = AssetLoader.getJSON<WeaponTemplate[]>('weapons');
    return templates?.map((t) => t.id) ?? [];
  }

  private isEnemyCrewDead(world: IWorld): boolean {
    const living = this.countLivingCrew(world, 'ENEMY');
    if (living > 0) this.enemyHadCrew = true;
    return this.enemyHadCrew && living === 0;
  }
}
