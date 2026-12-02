import { Time } from '../../../engine/Time';
import { TILE_SIZE } from '../../constants';
import { HULL_PAD } from '../../world/ShipGenerator';
import { getShieldTexture } from '../../vfx/ShieldGenerator';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { FactionComponent } from '../../components/FactionComponent';
import type { OwnerComponent } from '../../components/OwnerComponent';
import type { PositionComponent } from '../../components/PositionComponent';
import type { RoomComponent } from '../../components/RoomComponent';
import type { ShieldComponent } from '../../components/ShieldComponent';
import type { ProjectileSystem } from '../ProjectileSystem';

/** Bubble padding relative to HULL_PAD, so the shield covers the hull nose and wing tips. */
const SHIELD_HULL_SCALE = 2.5;
/** Extra pixels outward per additional shield layer. */
const SHIELD_LAYER_STEP = 16;
/** Seconds a shield glows brighter after absorbing a hit. */
const SHIELD_FLASH_DURATION = 0.20;

/** Hex-grid shield bubbles, one per active layer, flashing briefly when hit. */
export class ShieldRenderSystem {
  private readonly renderer: IRenderer;
  private readonly projectileSystem: ProjectileSystem;
  /** Ship entity → remaining flash time (s). */
  private readonly flashTimers = new Map<Entity, number>();

  constructor(renderer: IRenderer, projectileSystem: ProjectileSystem) {
    this.renderer         = renderer;
    this.projectileSystem = projectileSystem;
  }

  update(world: IWorld): void {
    this.tickFlashTimers();
    this.drawShields(world);
  }

  private tickFlashTimers(): void {
    const dt = Time.deltaTime;
    for (const [entity, remaining] of this.flashTimers) {
      if (remaining - dt <= 0) this.flashTimers.delete(entity);
      else this.flashTimers.set(entity, remaining - dt);
    }
    for (const shipEntity of this.projectileSystem.getShieldHitShips()) {
      this.flashTimers.set(shipEntity, SHIELD_FLASH_DURATION);
    }
  }

  private drawShields(world: IWorld): void {
    const ctx = this.renderer.getContext();

    for (const shipEntity of world.query(['Ship', 'Shield', 'Faction'])) {
      const shield  = world.getComponent<ShieldComponent>(shipEntity, 'Shield');
      const faction = world.getComponent<FactionComponent>(shipEntity, 'Faction');
      if (shield === undefined || faction === undefined) continue;

      const bubbles = Math.floor(shield.currentLayers);
      if (bubbles < 1) continue;
      const tex = getShieldTexture(faction.id);
      if (tex === undefined) continue;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const re of world.query(['Room', 'Position', 'Owner'])) {
        if (world.getComponent<OwnerComponent>(re, 'Owner')?.shipEntity !== shipEntity) continue;
        const pos  = world.getComponent<PositionComponent>(re, 'Position');
        const room = world.getComponent<RoomComponent>(re, 'Room');
        if (pos === undefined || room === undefined) continue;
        minX = Math.min(minX, pos.x);
        minY = Math.min(minY, pos.y);
        maxX = Math.max(maxX, pos.x + room.width  * TILE_SIZE);
        maxY = Math.max(maxY, pos.y + room.height * TILE_SIZE);
      }
      if (!isFinite(minX)) continue;

      const cx      = (minX + maxX) / 2;
      const cy      = (minY + maxY) / 2;
      const hullPad = HULL_PAD * SHIELD_HULL_SCALE;
      const baseW   = (maxX - minX) + hullPad * 2;
      const baseH   = (maxY - minY) + hullPad * 2;
      const isFlashing = this.flashTimers.has(shipEntity);
      const pulse      = Math.sin(Date.now() / 200) * 0.05;

      ctx.save();
      ctx.globalCompositeOperation = 'screen'; // additive glow over the dark ship
      for (let i = 0; i < bubbles; i++) {
        const extra = i * SHIELD_LAYER_STEP;
        const drawW = baseW + extra * 2;
        const drawH = baseH + extra * 2;
        const alpha = (isFlashing ? 0.95 : 0.72) - i * 0.12 + pulse;
        ctx.globalAlpha = Math.max(0.10, Math.min(1.0, alpha));
        ctx.drawImage(tex, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
      }
      ctx.restore();
    }
  }
}
