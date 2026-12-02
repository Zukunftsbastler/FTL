import { TILE_SIZE } from '../../constants';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { CloakComponent } from '../../components/CloakComponent';
import type { FactionComponent } from '../../components/FactionComponent';
import type { OwnerComponent } from '../../components/OwnerComponent';
import type { OxygenComponent } from '../../components/OxygenComponent';
import type { PositionComponent } from '../../components/PositionComponent';
import type { RoomComponent } from '../../components/RoomComponent';
import type { SystemComponent } from '../../components/SystemComponent';
import type { ProjectileSystem } from '../ProjectileSystem';

const LABEL_COLOR = '#88aadd';
const LABEL_FONT  = '11px monospace';
const POWER_FONT  = '10px monospace';
const POWER_COLOR = '#ffdd44';
/** Red overlay opacity at 0 % oxygen. */
const O2_OVERLAY_MAX_ALPHA = 0.75;
const HIT_FLASH_COLOR = 'rgba(255,255,255,0.6)';
const CLOAK_OVERLAY   = 'rgba(80,180,255,0.28)';

/**
 * Room contents: oxygen tint, hit flash, system label + power, damage and repair progress,
 * cloak tint, fire and breach overlays.
 */
export class RoomRenderSystem {
  private readonly renderer: IRenderer;
  private readonly projectileSystem: ProjectileSystem;

  constructor(renderer: IRenderer, projectileSystem: ProjectileSystem) {
    this.renderer         = renderer;
    this.projectileSystem = projectileSystem;
  }

  update(world: IWorld): void {
    const flashSet = this.projectileSystem.getImpactedRooms();
    const playerRoomsWithCrew = this.buildPlayerRoomsWithCrew(world);

    const cloakedShips = new Set<Entity>();
    for (const shipEntity of world.query(['Cloak'])) {
      if (world.getComponent<CloakComponent>(shipEntity, 'Cloak')?.isActive === true) cloakedShips.add(shipEntity);
    }

    for (const entity of world.query(['Room', 'Position'])) {
      const pos  = world.getComponent<PositionComponent>(entity, 'Position');
      const room = world.getComponent<RoomComponent>(entity, 'Room');
      if (pos === undefined || room === undefined) continue;

      const pw = room.width  * TILE_SIZE;
      const ph = room.height * TILE_SIZE;

      // O2 overlay — red tint proportional to depletion.
      const oxygen = world.getComponent<OxygenComponent>(entity, 'Oxygen');
      if (oxygen !== undefined && oxygen.level < 100) {
        const alpha = ((100 - oxygen.level) / 100) * O2_OVERLAY_MAX_ALPHA;
        this.renderer.drawRect(pos.x, pos.y, pw, ph, `rgba(200,30,30,${alpha.toFixed(3)})`, true);
      }

      // Impact flash on the frame a projectile hits.
      if (flashSet.has(entity)) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, HIT_FLASH_COLOR, true);
      }

      if (room.system !== undefined) {
        this.renderer.drawText(room.system, pos.x + pw / 2, pos.y + ph / 2, LABEL_FONT, LABEL_COLOR, 'center');

        const system = world.getComponent<SystemComponent>(entity, 'System');
        if (system !== undefined) {
          this.renderer.drawText(
            this.buildPowerBar(system.currentPower, system.maxCapacity),
            pos.x + pw / 2, pos.y + ph / 2 + 13, POWER_FONT, POWER_COLOR, 'center',
          );
          if (system.damageAmount > 0) {
            this.drawDamage(pos, pw, ph, system, playerRoomsWithCrew.has(entity));
          }
        }
      }

      const roomOwner = world.getComponent<OwnerComponent>(entity, 'Owner');
      if (roomOwner !== undefined && cloakedShips.has(roomOwner.shipEntity)) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, CLOAK_OVERLAY, true);
      }

      if (room.hasFire) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, 'rgba(255,80,0,0.40)', true);
        this.renderer.drawText('FIRE', pos.x + pw / 2, pos.y + ph - 6, '9px monospace', '#ff8844', 'center');
      }
      if (room.hasBreach) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, 'rgba(0,200,255,0.30)', true);
        this.renderer.drawText('BREACH', pos.x + pw / 2, pos.y + ph - 6, '9px monospace', '#44ddff', 'center');
      }
    }
  }

  /** Red tint + "DMG" label; green repair progress bar while player crew is in the room. */
  private drawDamage(
    pos: PositionComponent, pw: number, ph: number, system: SystemComponent, beingRepaired: boolean,
  ): void {
    const dmgAlpha = Math.min(0.6, system.damageAmount * 0.2);
    this.renderer.drawRect(pos.x, pos.y, pw, ph, `rgba(220,20,20,${dmgAlpha.toFixed(3)})`, true);
    this.renderer.drawText('⚠ DMG', pos.x + pw / 2, pos.y + ph - 6, '9px monospace', '#ff4444', 'center');

    if (!beingRepaired) return;
    const fracPart   = system.damageAmount - Math.floor(system.damageAmount);
    const repairFrac = fracPart > 0 ? (1.0 - fracPart) : 0;
    const barX = pos.x + 3;
    const barY = pos.y + ph - 20;
    const barW = pw - 6;
    const barH = 4;
    this.renderer.drawRect(barX, barY, barW, barH, '#1a2a1a', true);
    this.renderer.drawRect(barX, barY, Math.max(1, Math.round(barW * repairFrac)), barH, '#33cc44', true);
    this.renderer.drawRect(barX, barY, barW, barH, '#226622', false);
  }

  /** Text bar like `[||  ]` for 2 of 4. */
  private buildPowerBar(current: number, max: number): string {
    return `[${'|'.repeat(current)}${' '.repeat(Math.max(0, max - current))}]`;
  }

  /** Room entities of the player ship that contain at least one player crew member. */
  private buildPlayerRoomsWithCrew(world: IWorld): Set<Entity> {
    const isPlayerOwned = (e: Entity): boolean => {
      const owner = world.getComponent<OwnerComponent>(e, 'Owner');
      return owner !== undefined
        && world.getComponent<FactionComponent>(owner.shipEntity, 'Faction')?.id === 'PLAYER';
    };

    const crewPositions: Array<{ x: number; y: number }> = [];
    for (const entity of world.query(['Crew', 'Position', 'Owner'])) {
      if (!isPlayerOwned(entity)) continue;
      const pos = world.getComponent<PositionComponent>(entity, 'Position');
      if (pos !== undefined) crewPositions.push({ x: pos.x, y: pos.y });
    }

    const result = new Set<Entity>();
    if (crewPositions.length === 0) return result;

    for (const entity of world.query(['Room', 'Position', 'Owner'])) {
      if (!isPlayerOwned(entity)) continue;
      const pos  = world.getComponent<PositionComponent>(entity, 'Position');
      const room = world.getComponent<RoomComponent>(entity, 'Room');
      if (pos === undefined || room === undefined) continue;
      const rw = room.width  * TILE_SIZE;
      const rh = room.height * TILE_SIZE;
      if (crewPositions.some((cp) => cp.x >= pos.x && cp.x < pos.x + rw && cp.y >= pos.y && cp.y < pos.y + rh)) {
        result.add(entity);
      }
    }
    return result;
  }
}
