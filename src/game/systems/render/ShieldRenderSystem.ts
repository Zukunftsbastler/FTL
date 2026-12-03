import { Time } from '../../../engine/Time';
import { TILE_SIZE } from '../../constants';
import { hullMargins } from '../../world/HullSilhouette';
import { getShieldTexture } from '../../vfx/ShieldGenerator';
import { Ship } from '../../components/ShipComponent';
import { Faction } from '../../components/FactionComponent';
import { Position } from '../../components/PositionComponent';
import { Room } from '../../components/RoomComponent';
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
const SHIELD_ALPHA       = 0.42;
const SHIELD_FLASH_ALPHA = 0.90;
const SHIELD_LAYER_FADE  = 0.10;
/** Seconds a shield glows brighter after absorbing a hit. */
const SHIELD_FLASH_DURATION = 0.20;

/** Hex-grid shield bubbles, one per active layer, flashing briefly when hit. */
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
      if (shield === undefined || faction === undefined) continue;

      const bubbles = Math.floor(shield.currentLayers);
      if (bubbles < 1) continue;
      const tex = getShieldTexture(faction.id);
      if (tex === undefined) continue;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const re of ownedBy(world, shipEntity, [Room, Position])) {
        const pos  = world.get(re, Position);
        const room = world.get(re, Room);
        if (pos === undefined || room === undefined) continue;
        minX = Math.min(minX, pos.x);
        minY = Math.min(minY, pos.y);
        maxX = Math.max(maxX, pos.x + room.width  * TILE_SIZE);
        maxY = Math.max(maxY, pos.y + room.height * TILE_SIZE);
      }
      if (!isFinite(minX)) continue;

      // Bubble around the hull box (rooms + drawn hull), not just the rooms.
      const m     = hullMargins(faction.id);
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
      ctx.globalCompositeOperation = 'screen'; // additive glow over the dark ship
      for (let i = 0; i < bubbles; i++) {
        const extra = i * SHIELD_LAYER_STEP;
        const drawW = baseW + extra * 2;
        const drawH = baseH + extra * 2;
        const alpha = (isFlashing ? SHIELD_FLASH_ALPHA : SHIELD_ALPHA) - i * SHIELD_LAYER_FADE + pulse;
        ctx.globalAlpha = Math.max(0.10, Math.min(1.0, alpha));
        ctx.drawImage(tex, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
      }
      ctx.restore();
    }
  }
}
