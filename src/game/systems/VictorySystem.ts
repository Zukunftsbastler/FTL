import { AssetLoader } from '../../utils/AssetLoader';
import { GameStateData } from '../../engine/GameState';
import { generateCombatReward } from '../logic/RewardGenerator';
import type { Reward } from '../logic/RewardGenerator';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import { TILE_SIZE } from '../constants';
import type { BoarderComponent } from '../components/BoarderComponent';
import type { CrewComponent } from '../components/CrewComponent';
import type { FactionComponent } from '../components/FactionComponent';
import type { OwnerComponent } from '../components/OwnerComponent';
import type { PathfindingComponent } from '../components/PathfindingComponent';
import type { PositionComponent } from '../components/PositionComponent';
import type { ShipComponent } from '../components/ShipComponent';
import type { SystemComponent } from '../components/SystemComponent';
import type { WeaponTemplate } from '../data/WeaponTemplate';

// ── Modal layout constants ─────────────────────────────────────────────────────
const MODAL_W = 440;
const MODAL_H = 340;
const MODAL_BG      = 'rgba(4,10,20,0.96)';
const MODAL_BORDER  = '#44aaff';
const TITLE_COLOR   = '#88ddff';
const TEXT_COLOR    = '#aabbcc';
const VAL_COLOR     = '#eef';
const BTN_W         = 200;
const BTN_H         = 40;
const BTN_COLOR     = '#0a2a0a';
const BTN_BORDER    = '#44cc44';
const BTN_TEXT_COL  = '#44ff44';

// ── Game-Over layout constants ─────────────────────────────────────────────────
const GO_BTN_W = 180;
const GO_BTN_H = 44;
const GO_BTN_BG     = '#200000';
const GO_BTN_BORDER = '#cc2222';
const GO_BTN_TEXT   = '#ff4444';

/**
 * Handles end-of-combat conditions: Victory (enemy hull → 0) and Game Over (player hull → 0
 * or all player crew dead).
 *
 * Usage (see CombatScene, VictoryScene, GameOverScene):
 *   • During COMBAT: call `checkCombatEnd(world)` each frame.
 *     It returns 'VICTORY', 'GAME_OVER', or null.
 *   • During VICTORY state: call `drawVictory(renderer, input, onCollect)`.
 *   • During GAME_OVER state: call `drawGameOver(renderer, input)` and handle the restart button.
 *   • Call `reset()` when starting a new combat session.
 */
export class VictorySystem {
  private triggered      = false;
  private pendingReward: Reward | null = null;
  private victoryIsCrewKill = false;
  /**
   * True once the enemy has been seen with at least one living crew member in this fight.
   * Dead crew entities are destroyed, so "no enemy crew left" only means a crew kill if
   * there was crew to begin with (automated ships start empty).
   */
  private enemyHadCrew = false;

  /** Returns the reward generated when the VICTORY condition was met. */
  getReward(): Reward | null { return this.pendingReward; }

  /** Clears trigger state. Call before each new combat encounter. */
  reset(): void {
    this.triggered          = false;
    this.pendingReward      = null;
    this.victoryIsCrewKill  = false;
    this.enemyHadCrew       = false;
  }

  // ── Combat-phase detection ────────────────────────────────────────────────

  /**
   * Checks if the combat should end this frame.
   * @returns 'VICTORY' if enemy hull is 0, 'GAME_OVER' if player is defeated, null otherwise.
   */
  checkCombatEnd(world: IWorld): 'VICTORY' | 'GAME_OVER' | null {
    if (this.triggered) return null;

    if (this.isPlayerDefeated(world)) {
      this.triggered = true;
      return 'GAME_OVER';
    }

    // Crew Kill: all enemy crew are dead (requires at least one enemy crew to have existed).
    if (this.isEnemyCrewDead(world)) {
      this.triggered          = true;
      this.victoryIsCrewKill  = true;
      const weaponIds = this.collectWeaponIds();
      this.pendingReward = generateCombatReward(
        GameStateData.sectorNumber, weaponIds, 'CREW_KILL',
      );
      return 'VICTORY';
    }

    // Hull Destruction: enemy hull reaches 0.
    if (!this.isEnemyAlive(world)) {
      this.triggered         = true;
      this.victoryIsCrewKill = false;
      const weaponIds = this.collectWeaponIds();
      this.pendingReward = generateCombatReward(GameStateData.sectorNumber, weaponIds, 'HULL');
      return 'VICTORY';
    }

    return null;
  }

  // ── Victory overlay ────────────────────────────────────────────────────────

  /**
   * Draws the Victory modal overlay on top of the frozen combat scene.
   * Calls `onCollect` when the "Collect & Jump" button is clicked.
   */
  drawVictory(
    renderer: IRenderer,
    input: IInput,
    onCollect: () => void,
  ): void {
    const reward = this.pendingReward;
    if (reward === null) return;

    const { width, height } = renderer.getCanvasSize();
    const mx = (width  - MODAL_W) / 2;
    const my = (height - MODAL_H) / 2;

    // Modal background.
    renderer.drawRect(mx, my, MODAL_W, MODAL_H, MODAL_BG, true);
    renderer.drawRect(mx, my, MODAL_W, MODAL_H, MODAL_BORDER, false);

    // Title.
    renderer.drawText('VICTORY', width / 2, my + 36, '22px monospace', TITLE_COLOR, 'center');
    const subText = this.victoryIsCrewKill ? 'Enemy crew eliminated  (+25% scrap)' : 'Enemy ship destroyed';
    renderer.drawText(subText, width / 2, my + 58, '13px monospace', TEXT_COLOR, 'center');

    // Divider.
    renderer.drawLine(mx + 12, my + 66, mx + MODAL_W - 12, my + 66, '#334466', 1);

    // Loot list.
    let ly = my + 90;
    const lx = mx + 24;
    const LINE_H = 24;

    renderer.drawText('SCRAP:',      lx,           ly, '13px monospace', TEXT_COLOR, 'left');
    renderer.drawText(`${reward.scrap}`, mx + MODAL_W - 24, ly, '13px monospace', VAL_COLOR, 'right');
    ly += LINE_H;

    renderer.drawText('FUEL:',       lx, ly, '13px monospace', TEXT_COLOR, 'left');
    renderer.drawText(`${reward.fuel}`,  mx + MODAL_W - 24, ly, '13px monospace', VAL_COLOR, 'right');
    ly += LINE_H;

    renderer.drawText('MISSILES:',   lx, ly, '13px monospace', TEXT_COLOR, 'left');
    renderer.drawText(`${reward.missiles}`, mx + MODAL_W - 24, ly, '13px monospace', VAL_COLOR, 'right');
    ly += LINE_H;

    renderer.drawText('DRONE PARTS:', lx, ly, '13px monospace', TEXT_COLOR, 'left');
    renderer.drawText(`${reward.droneParts}`, mx + MODAL_W - 24, ly, '13px monospace', VAL_COLOR, 'right');
    ly += LINE_H;

    if (reward.weaponId !== undefined) {
      renderer.drawText('WEAPON:', lx, ly, '13px monospace', '#ffdd44', 'left');
      renderer.drawText(reward.weaponId, mx + MODAL_W - 24, ly, '13px monospace', '#ffee88', 'right');
      ly += LINE_H;
    }

    if (reward.newCrew !== undefined) {
      renderer.drawText('NEW CREW:', lx, ly, '13px monospace', '#44eeaa', 'left');
      renderer.drawText(
        `${reward.newCrew.name} (${reward.newCrew.race})`,
        mx + MODAL_W - 24, ly, '13px monospace', '#88ffcc', 'right',
      );
    }

    // "Collect & Jump" button.
    const bx = width / 2 - BTN_W / 2;
    const by = my + MODAL_H - BTN_H - 20;
    renderer.drawRect(bx, by, BTN_W, BTN_H, BTN_COLOR, true);
    renderer.drawRect(bx, by, BTN_W, BTN_H, BTN_BORDER, false);
    renderer.drawText('Collect & Jump', width / 2, by + BTN_H / 2 + 5, '14px monospace', BTN_TEXT_COL, 'center');

    if (input.isMouseJustPressed(0)) {
      const mouse = input.getMousePosition();
      if (
        mouse.x >= bx && mouse.x <= bx + BTN_W &&
        mouse.y >= by && mouse.y <= by + BTN_H
      ) {
        onCollect();
      }
    }
  }

  // ── Game-Over overlay ──────────────────────────────────────────────────────

  /**
   * Draws the Game Over screen.
   * Returns true when the "Restart" button is clicked (caller returns to the hangar).
   */
  drawGameOver(renderer: IRenderer, input: IInput): boolean {
    const { width, height } = renderer.getCanvasSize();

    renderer.clear('#000000');
    renderer.drawText(
      'GAME OVER',
      width / 2, height / 2 - 40,
      '36px monospace', '#cc2222', 'center',
    );
    renderer.drawText(
      'Your ship was destroyed.',
      width / 2, height / 2,
      '16px monospace', '#885555', 'center',
    );

    const bx = width  / 2 - GO_BTN_W / 2;
    const by = height / 2 + 30;
    renderer.drawRect(bx, by, GO_BTN_W, GO_BTN_H, GO_BTN_BG, true);
    renderer.drawRect(bx, by, GO_BTN_W, GO_BTN_H, GO_BTN_BORDER, false);
    renderer.drawText('Restart', width / 2, by + GO_BTN_H / 2 + 6, '16px monospace', GO_BTN_TEXT, 'center');

    if (input.isMouseJustPressed(0)) {
      const mouse = input.getMousePosition();
      if (
        mouse.x >= bx && mouse.x <= bx + GO_BTN_W &&
        mouse.y >= by && mouse.y <= by + GO_BTN_H
      ) {
        return true;
      }
    }
    return false;
  }

  // ── Enemy cleanup ──────────────────────────────────────────────────────────

  /**
   * Destroys all ECS entities belonging to the enemy ship.
   * Called when the player collects the reward, at the start of the next encounter and
   * when a new run starts.
   */
  destroyEnemyShip(world: IWorld): void {
    let enemyShipEntity: number | undefined;
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id === 'ENEMY') { enemyShipEntity = entity; break; }
    }

    // Shots and explosions still in flight belong to the fight that just ended.
    for (const entity of world.query(['Projectile'])) world.destroyEntity(entity);
    for (const entity of world.query(['Explosion']))  world.destroyEntity(entity);

    if (enemyShipEntity === undefined) return;

    // After a crew kill the boarding party comes home. When the ship is destroyed by hull
    // damage (or left behind by an FTL escape) boarders are lost with it — as in FTL.
    if (this.victoryIsCrewKill) this.returnBoardersHome(world, enemyShipEntity);

    for (const entity of world.query(['Owner'])) {
      const owner = world.getComponent<OwnerComponent>(entity, 'Owner');
      if (owner?.shipEntity === enemyShipEntity) world.destroyEntity(entity);
    }
    world.destroyEntity(enemyShipEntity);
  }

  /** Moves every boarder standing on `fromShip` back onto a room tile of its home ship. */
  private returnBoardersHome(world: IWorld, fromShip: Entity): void {
    for (const entity of world.query(['Crew', 'Owner', 'Boarder', 'Position'])) {
      const owner   = world.getComponent<OwnerComponent>(entity, 'Owner');
      const boarder = world.getComponent<BoarderComponent>(entity, 'Boarder');
      const pos     = world.getComponent<PositionComponent>(entity, 'Position');
      if (owner === undefined || boarder === undefined || pos === undefined) continue;
      if (owner.shipEntity !== fromShip) continue;

      const tile = this.findReturnTile(world, boarder.homeShip);
      if (tile === null) continue; // home ship gone — boarder is lost with the enemy ship

      owner.shipEntity = boarder.homeShip;
      pos.x = tile.x;
      pos.y = tile.y;
      const path = world.getComponent<PathfindingComponent>(entity, 'Pathfinding');
      if (path !== undefined) path.path = [];
      world.removeComponent(entity, 'Boarder');
    }
  }

  /**
   * Pixel centre of the first tile of the home ship's TELEPORTER room, or of any room
   * if the ship has no teleporter. Null if the ship has no rooms.
   */
  private findReturnTile(world: IWorld, shipEntity: Entity): { x: number; y: number } | null {
    let fallback: { x: number; y: number } | null = null;
    for (const roomEntity of world.query(['Room', 'Position', 'Owner'])) {
      const owner = world.getComponent<OwnerComponent>(roomEntity, 'Owner');
      if (owner?.shipEntity !== shipEntity) continue;
      const pos = world.getComponent<PositionComponent>(roomEntity, 'Position');
      if (pos === undefined) continue;
      const tile = { x: pos.x + TILE_SIZE / 2, y: pos.y + TILE_SIZE / 2 };
      const sys  = world.getComponent<SystemComponent>(roomEntity, 'System');
      if (sys?.type === 'TELEPORTER') return tile;
      fallback ??= tile;
    }
    return fallback;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private isEnemyAlive(world: IWorld): boolean {
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'ENEMY') continue;
      const ship = world.getComponent<ShipComponent>(entity, 'Ship');
      return ship !== undefined && ship.currentHull > 0;
    }
    return false;
  }

  private isPlayerDefeated(world: IWorld): boolean {
    // Condition 1: player hull ≤ 0.
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      const ship = world.getComponent<ShipComponent>(entity, 'Ship');
      if (ship !== undefined && ship.currentHull <= 0) return true;
      break;
    }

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
    for (const entity of world.query(['Crew', 'Owner'])) {
      const crew    = world.getComponent<CrewComponent>(entity, 'Crew');
      const owner   = world.getComponent<OwnerComponent>(entity, 'Owner');
      if (crew === undefined || owner === undefined || crew.health <= 0) continue;
      const boarder = world.getComponent<BoarderComponent>(entity, 'Boarder');
      const side    = boarder?.homeShip ?? owner.shipEntity;
      if (this.getShipFaction(world, side) === faction) count++;
    }
    return count;
  }

  private getShipFaction(world: IWorld, shipEntity: number): string | undefined {
    const faction = world.getComponent<FactionComponent>(shipEntity, 'Faction');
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
