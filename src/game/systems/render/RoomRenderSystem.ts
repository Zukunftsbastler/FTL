import { crewFaction } from '../../logic/ShipQueries';
import { TILE_SIZE } from '../../constants';
import { COLOR, font, withAlpha } from '../../../engine/ui/Theme';
import { Crew } from '../../components/CrewComponent';
import { Cloak } from '../../components/CloakComponent';
import { Faction } from '../../components/FactionComponent';
import { Owner } from '../../components/OwnerComponent';
import { Oxygen } from '../../components/OxygenComponent';
import { Position, type PositionComponent } from '../../components/PositionComponent';
import { Room } from '../../components/RoomComponent';
import { System, type SystemComponent } from '../../components/SystemComponent';
import { RoomHit } from '../../events/RoomHitEvent';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const LABEL_FONT  = font('xs', 'semibold');
const STATUS_FONT = font('xs', 'bold');
/** Red overlay opacity at 0 % oxygen. */
const O2_OVERLAY_MAX_ALPHA = 0.75;
const HIT_FLASH_COLOR = 'rgba(255,255,255,0.6)';
const CLOAK_OVERLAY   = withAlpha(COLOR.ion, 0.28);

/**
 * Room contents: oxygen tint, hit flash, system label + power, damage and repair progress,
 * cloak tint, fire and breach overlays.
 */
export class RoomRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const flashSet = new Set(world.read(RoomHit).map((hit) => hit.roomEntity));
    const playerRoomsWithCrew = this.buildPlayerRoomsWithCrew(world);

    const cloakedShips = new Set<Entity>();
    for (const shipEntity of world.query([Cloak])) {
      if (world.get(shipEntity, Cloak)?.isActive === true) cloakedShips.add(shipEntity);
    }

    for (const entity of world.query([Room, Position])) {
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
      if (pos === undefined || room === undefined) continue;

      const pw = room.width  * TILE_SIZE;
      const ph = room.height * TILE_SIZE;

      // O2 overlay — red tint proportional to depletion.
      const oxygen = world.get(entity, Oxygen);
      if (oxygen !== undefined && oxygen.level < 100) {
        const alpha = ((100 - oxygen.level) / 100) * O2_OVERLAY_MAX_ALPHA;
        this.renderer.drawRect(pos.x, pos.y, pw, ph, withAlpha(COLOR.danger, alpha), true);
      }

      // Impact flash on the frame a projectile hits.
      if (flashSet.has(entity)) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, HIT_FLASH_COLOR, true);
      }

      // An empty system slot (not bought yet) is drawn as a plain room, as in the original.
      const system = world.get(entity, System);
      if (system !== undefined) {
        this.renderer.drawText(system.type, pos.x + pw / 2, pos.y + ph / 2, LABEL_FONT, COLOR.textMuted, 'center');
        this.renderer.drawText(
          this.buildPowerBar(system.currentPower, system.maxCapacity),
          pos.x + pw / 2, pos.y + ph / 2 + 13, LABEL_FONT, COLOR.power, 'center',
        );
        if (system.damageAmount > 0) {
          this.drawDamage(pos, pw, ph, system, playerRoomsWithCrew.has(entity));
        }
      }

      const roomOwner = world.get(entity, Owner);
      if (roomOwner !== undefined && cloakedShips.has(roomOwner.shipEntity)) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, CLOAK_OVERLAY, true);
      }

      if (room.hasFire) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, withAlpha(COLOR.enemy, 0.4), true);
        this.renderer.drawText('FIRE', pos.x + pw / 2, pos.y + ph - 6, STATUS_FONT, COLOR.warning, 'center');
      }
      if (room.hasBreach) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, withAlpha(COLOR.accent, 0.3), true);
        this.renderer.drawText('BREACH', pos.x + pw / 2, pos.y + ph - 6, STATUS_FONT, COLOR.accent, 'center');
      }
    }
  }

  /** Red tint + "DMG" label; green repair progress bar while player crew is in the room. */
  private drawDamage(
    pos: PositionComponent, pw: number, ph: number, system: SystemComponent, beingRepaired: boolean,
  ): void {
    const dmgAlpha = Math.min(0.6, system.damageAmount * 0.2);
    this.renderer.drawRect(pos.x, pos.y, pw, ph, withAlpha(COLOR.danger, dmgAlpha), true);
    this.renderer.drawText('⚠ DMG', pos.x + pw / 2, pos.y + ph - 6, STATUS_FONT, COLOR.danger, 'center');

    if (!beingRepaired) return;
    const fracPart   = system.damageAmount - Math.floor(system.damageAmount);
    const repairFrac = fracPart > 0 ? (1.0 - fracPart) : 0;
    const barX = pos.x + 3;
    const barY = pos.y + ph - 20;
    const barW = pw - 6;
    const barH = 4;
    this.renderer.drawRect(barX, barY, barW, barH, COLOR.powerEmpty, true);
    this.renderer.drawRect(barX, barY, Math.max(1, Math.round(barW * repairFrac)), barH, COLOR.positive, true);
  }

  /** Text bar like `[||  ]` for 2 of 4. */
  private buildPowerBar(current: number, max: number): string {
    return `[${'|'.repeat(current)}${' '.repeat(Math.max(0, max - current))}]`;
  }

  /** Room entities of the player ship that contain at least one player crew member. */
  private buildPlayerRoomsWithCrew(world: IWorld): Set<Entity> {
    // Our crew standing on our ship (enemy boarders do not repair it).
    const isPlayerOwned = (e: Entity): boolean => {
      const owner = world.get(e, Owner);
      return owner !== undefined && crewFaction(world, e) === 'PLAYER'
        && world.get(owner.shipEntity, Faction)?.id === 'PLAYER';
    };

    const crewPositions: Array<{ x: number; y: number }> = [];
    for (const entity of world.query([Crew, Position, Owner])) {
      if (!isPlayerOwned(entity)) continue;
      const pos = world.get(entity, Position);
      if (pos !== undefined) crewPositions.push({ x: pos.x, y: pos.y });
    }

    const result = new Set<Entity>();
    if (crewPositions.length === 0) return result;

    for (const entity of world.query([Room, Position, Owner])) {
      if (!isPlayerOwned(entity)) continue;
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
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
