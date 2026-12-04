import { Time } from '../../../engine/Time';
import { COLOR, withAlpha } from '../../../engine/ui/Theme';
import { TILE_SIZE } from '../../constants';
import { drawSvg } from '../../../engine/svg/DrawSvg';
import { hullSpecOf } from '../../art/HullStyle';
import { buildShieldArt, SHIELD_ART_PAD } from '../../art/ShieldArt';
import { hullMargins } from '../../art/ShipHull';
import { Ship } from '../../components/ShipComponent';
import { Faction } from '../../components/FactionComponent';
import { Position } from '../../components/PositionComponent';
import { Room, type RoomComponent } from '../../components/RoomComponent';
import { Shield } from '../../components/ShieldComponent';
import { ShieldHit } from '../../events/ShieldHitEvent';
import { ownedBy } from '../../logic/ShipQueries';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/**
 * Bubble padding around the drawn hull, in pixels. As in the original the bubble hugs the
 * ship: the hull fills it, only the wing tips reach the rim.
 */
const SHIELD_PAD_X = 16;
const SHIELD_PAD_Y = 24;
/** Extra pixels outward per additional shield layer. */
const SHIELD_LAYER_STEP = 7;
/** Opacity of the innermost bubble, idle and just hit; outer layers are fainter. */
const SHIELD_ALPHA       = 0.80;
const SHIELD_FLASH_ALPHA = 1.00;
const SHIELD_LAYER_FADE  = 0.18;
/** Bubble sizes are rounded to this step so a resize does not decode a new picture per pixel. */
const SIZE_STEP = 4;
/** Seconds a shield glows brighter after absorbing a hit. */
const SHIELD_FLASH_DURATION = 0.20;

/** Shield bubbles (art/ShieldArt), one per active layer, flashing briefly when hit. */
export class ShieldRenderSystem {
  private readonly renderer: IRenderer;
  /** Ship entity → remaining flash time (s). */
  private readonly flashTimers = new Map<Entity, number>();

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    this.tickFlashTimers(world);
    this.drawShields(world);
  }

  private tickFlashTimers(world: IWorld): void {
    const dt = Time.deltaTime;
    for (const [entity, remaining] of this.flashTimers) {
      if (remaining - dt <= 0) this.flashTimers.delete(entity);
      else this.flashTimers.set(entity, remaining - dt);
    }
    for (const hit of world.read(ShieldHit)) {
      this.flashTimers.set(hit.shipEntity, SHIELD_FLASH_DURATION);
    }
  }

  private drawShields(world: IWorld): void {
    const ctx = this.renderer.getContext();

    for (const shipEntity of world.query([Ship, Shield, Faction])) {
      const shield  = world.get(shipEntity, Shield);
      const faction = world.get(shipEntity, Faction);
      const ship    = world.get(shipEntity, Ship);
      if (shield === undefined || faction === undefined || ship === undefined) continue;

      const bubbles = Math.floor(shield.currentLayers);
      const superHp = shield.superShield ?? 0;
      const superMax = shield.maxSuperShield ?? 0;
      if (bubbles < 1 && superHp <= 0) continue;

      const rooms: RoomComponent[] = [];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const re of ownedBy(world, shipEntity, [Room, Position])) {
        const pos  = world.get(re, Position);
        const room = world.get(re, Room);
        if (pos === undefined || room === undefined) continue;
        rooms.push(room);
        minX = Math.min(minX, pos.x);
        minY = Math.min(minY, pos.y);
        maxX = Math.max(maxX, pos.x + room.width  * TILE_SIZE);
        maxY = Math.max(maxY, pos.y + room.height * TILE_SIZE);
      }
      if (!isFinite(minX)) continue;

      // Bubble around the hull box (rooms + drawn hull), not just the rooms.
      const m     = hullMargins(rooms, hullSpecOf(ship.id, faction.id));
      const left  = minX - m.left;
      const right = maxX + m.right;
      const top   = minY - m.top;
      const bot   = maxY + m.bottom;
      const cx    = (left + right) / 2;
      const cy    = (top + bot) / 2;
      const baseW = (right - left) + SHIELD_PAD_X * 2;
      const baseH = (bot - top) + SHIELD_PAD_Y * 2;
      const isFlashing = this.flashTimers.has(shipEntity);
      const pulse      = Math.sin(Date.now() / 200) * 0.04;

      ctx.save();
      for (let i = 0; i < bubbles; i++) {
        const extra = i * SHIELD_LAYER_STEP;
        const drawW = Math.round((baseW + extra * 2) / SIZE_STEP) * SIZE_STEP;
        const drawH = Math.round((baseH + extra * 2) / SIZE_STEP) * SIZE_STEP;
        const alpha = (isFlashing ? SHIELD_FLASH_ALPHA : SHIELD_ALPHA) - i * SHIELD_LAYER_FADE + pulse;
        ctx.globalAlpha = Math.max(0.10, Math.min(1.0, alpha));
        const id = faction.id;
        drawSvg(this.renderer, `shield:${id}:${drawW}x${drawH}`, () => ({
          svg: buildShieldArt(drawW, drawH, id), width: drawW + SHIELD_ART_PAD * 2, height: drawH + SHIELD_ART_PAD * 2,
        }), cx - drawW / 2 - SHIELD_ART_PAD, cy - drawH / 2 - SHIELD_ART_PAD);
      }
      // Emerald Zoltan / Flagship Super-Shield outer barrier & pip bar
      if (superHp > 0 && superMax > 0) {
        const extra = Math.max(bubbles, 1) * SHIELD_LAYER_STEP + 5;
        const rx = (baseW + extra * 2) / 2;
        const ry = (baseH + extra * 2) / 2;
        ctx.globalAlpha = Math.min(1, (isFlashing ? 0.95 : 0.72) + pulse);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(COLOR.positive, 0.08);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = COLOR.positive;
        ctx.stroke();

        // Compact super-shield HP pips centered below the top rim
        const pipW = 10; const pipH = 5; const gap = 3;
        const rowW = superMax * pipW + (superMax - 1) * gap;
        const px0 = Math.round(cx - rowW / 2);
        const py0 = Math.round(cy - ry - 10);
        ctx.globalAlpha = 0.92;
        for (let p = 0; p < superMax; p++) {
          ctx.fillStyle = p < superHp ? COLOR.positive : withAlpha(COLOR.positive, 0.22);
          ctx.fillRect(px0 + p * (pipW + gap), py0, pipW, pipH);
        }
      }
      ctx.restore();
    }
  }
}
