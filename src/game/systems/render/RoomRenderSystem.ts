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
import { Time } from '../../../engine/Time';
import { SYSTEM_STATE_ART } from '../../art/ArtPalette';
import { drawBreach, drawEmptyRoomInterior, drawFlame, drawRoomInterior, drawSystemIcon } from '../../art/ArtSprites';
import { systemPipStyle } from './SystemPips';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Space kept free between the power bars and the room's walls. */
const LABEL_INSET = 4;
const ICON_SIZE = 24;
const PIP_W   = 6;
const PIP_H   = 6;
const PIP_GAP = 2;
const STATUS_FONT = font('xs', 'bold');
const TAG_H = 15;
/** Red overlay opacity at 0 % oxygen (the floors are light, so less is needed than on dark ones). */
const O2_OVERLAY_MAX_ALPHA = 0.55;
const HIT_FLASH_COLOR = 'rgba(255,255,255,0.6)';
const CLOAK_OVERLAY   = withAlpha(COLOR.ion, 0.28);
/** Flame flicker frames per second. */
const FLAME_FPS = 8;

/**
 * Room contents on the light floors of the ship art: oxygen tint, hit flash, system icon +
 * power bars, damage and repair progress, cloak tint, flames and breaches, status tags.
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

      // An empty system slot (not bought yet) shows subtle deck plates; installed systems show their hardware.
      const tags: Array<{ text: string; color: string }> = [];
      const system = world.get(entity, System);
      if (system !== undefined) {
        const powered = system.currentPower + system.zoltanBonus > 0 && system.ionDamage === 0;
        drawRoomInterior(this.renderer, system.type, room.width, room.height, powered, pos.x, pos.y);
        if (system.damageAmount > 0) {
          this.drawDamage(pos, pw, ph, system, playerRoomsWithCrew.has(entity));
          tags.push({ text: 'DAMAGED', color: COLOR.danger });
        }
        this.drawSystemBadge(pos, pw, ph, system);
      } else {
        drawEmptyRoomInterior(this.renderer, room.width, room.height, pos.x, pos.y);
      }

      const roomOwner = world.get(entity, Owner);
      if (roomOwner !== undefined && cloakedShips.has(roomOwner.shipEntity)) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, CLOAK_OVERLAY, true);
      }

      if (room.hasBreach) {
        drawBreach(this.renderer, pos.x + TILE_SIZE / 2, pos.y + ph - TILE_SIZE / 2);
        tags.push({ text: 'BREACH', color: COLOR.accent });
      }
      if (room.hasFire) {
        this.renderer.drawRect(pos.x, pos.y, pw, ph, withAlpha(COLOR.enemy, 0.22), true);
        this.drawFlames(pos, room.width, room.height);
        tags.push({ text: 'FIRE', color: COLOR.warning });
      }
      this.drawTags(pos, pw, ph, tags);
    }
  }

  /** One flame per tile, each flickering out of step with its neighbours. */
  private drawFlames(pos: PositionComponent, w: number, h: number): void {
    const tick = Math.floor(Time.totalTime * FLAME_FPS);
    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        const frame = ((tick + tx * 2 + ty) % 3) as 0 | 1 | 2;
        drawFlame(this.renderer, frame, pos.x + (tx + 0.5) * TILE_SIZE + (ty % 2 === 0 ? -8 : 8), pos.y + (ty + 1) * TILE_SIZE - 4);
      }
    }
  }

  /** Status words on dark tags along the bottom wall, so they read on the light floor. */
  private drawTags(pos: PositionComponent, pw: number, ph: number, tags: ReadonlyArray<{ text: string; color: string }>): void {
    let y = pos.y + ph - TAG_H - 3;
    for (const tag of tags) {
      const w = this.renderer.measureText(tag.text, STATUS_FONT) + 10;
      const x = Math.round(pos.x + pw / 2 - w / 2);
      this.renderer.drawRect(x, y, w, TAG_H, COLOR.inset, true);
      this.renderer.drawRect(x, y, w, TAG_H, tag.color, false);
      this.renderer.drawText(tag.text, x + w / 2, y + TAG_H - 4, STATUS_FONT, tag.color, 'center');
      y -= TAG_H + 2;
    }
  }

  /** Red tint; green repair progress bar while player crew is in the room. */
  private drawDamage(
    pos: PositionComponent, pw: number, ph: number, system: SystemComponent, beingRepaired: boolean,
  ): void {
    const dmgAlpha = Math.min(0.4, system.damageAmount * 0.14);
    this.renderer.drawRect(pos.x, pos.y, pw, ph, withAlpha(COLOR.danger, dmgAlpha), true);

    if (!beingRepaired) return;
    const fracPart   = system.damageAmount - Math.floor(system.damageAmount);
    const repairFrac = fracPart > 0 ? (1.0 - fracPart) : 0;
    // Along the top wall, clear of the label and power bars in the middle.
    const barX = pos.x + 3;
    const barY = pos.y + 4;
    const barW = pw - 6;
    const barH = 4;
    this.renderer.drawRect(barX, barY, barW, barH, COLOR.powerEmpty, true);
    this.renderer.drawRect(barX, barY, Math.max(1, Math.round(barW * repairFrac)), barH, COLOR.positive, true);
  }

  /**
   * System icon in the room, coloured by state (powered, off, damaged, ion-locked), with its
   * power bars underneath, as in the power panel.
   */
  private drawSystemBadge(pos: PositionComponent, pw: number, ph: number, system: SystemComponent): void {
    const cx = pos.x + pw / 2;
    const cy = pos.y + ph / 2;
    const color = system.ionDamage > 0 ? SYSTEM_STATE_ART.ion
      : system.damageAmount > 0 ? SYSTEM_STATE_ART.damaged
      : system.currentPower + system.zoltanBonus > 0 ? SYSTEM_STATE_ART.powered
      : SYSTEM_STATE_ART.off;
    drawSystemIcon(this.renderer, system.type, color, Math.round(cx - ICON_SIZE / 2), Math.round(cy - ICON_SIZE / 2 - 5), ICON_SIZE);

    const n = system.level;
    if (n <= 0) return;
    const pipW = Math.max(2, Math.min(PIP_W, Math.floor((pw - LABEL_INSET * 2 - PIP_GAP * (n - 1)) / n)));
    const rowW = n * pipW + (n - 1) * PIP_GAP;
    const x0   = Math.round(cx - rowW / 2);
    const y0   = Math.round(cy + ICON_SIZE / 2 - 1);
    for (let i = 0; i < n; i++) {
      const pip = systemPipStyle(system, i);
      const px  = x0 + i * (pipW + PIP_GAP);
      this.renderer.drawRect(px, y0, pipW, PIP_H, pip.fill, true);
      this.renderer.drawRect(px, y0, pipW, PIP_H, pip.border, false);
    }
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
