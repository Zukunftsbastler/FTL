import { Time } from '../../engine/Time';
import { drawShot } from '../art/ArtSprites';
import { Position, type PositionComponent } from '../components/PositionComponent';
import { Projectile, type ProjectileComponent } from '../components/ProjectileComponent';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

/**
 * Renders all in-flight projectiles as SVG pictures turned to their flight direction
 * (art/ShotArt): laser bolt, ion orb (two frames), missile with a fading smoke trail.
 * Until a picture has decoded, a plain canvas stand-in is drawn.
 */
export class ProjectileRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const ctx = this.renderer.getContext();
    ctx.save();

    for (const entity of world.query([Projectile, Position])) {
      const proj = world.get(entity, Projectile);
      const pos  = world.get(entity, Position);
      if (proj === undefined || pos === undefined) continue;

      // Skip projectiles that have already reached their destination.
      const dx   = proj.targetX - pos.x;
      const dy   = proj.targetY - pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 1) continue;

      const angle   = Math.atan2(dy, dx);
      const faction = proj.isEnemyOrigin ? 'ENEMY' : 'PLAYER';
      switch (proj.visualType) {
        case 'MISSILE':
          this.drawTrail(ctx, proj);
          if (!drawShot(this.renderer, 'MISSILE', faction, pos.x, pos.y, angle)) this.drawMissile(ctx, pos, angle);
          break;
        case 'ION':
          if (!drawShot(this.renderer, 'ION', faction, pos.x, pos.y, angle, Math.floor(Time.totalTime * 8) % 2 === 0 ? 0 : 1)) this.drawIon(ctx, pos);
          break;
        case 'FLAK':
          if (!drawShot(this.renderer, 'FLAK', faction, pos.x, pos.y, angle + Time.totalTime * 5, entity % 2 === 0 ? 0 : 1)) this.drawLaser(ctx, proj, pos);
          break;
        case 'ASTEROID':
          if (!drawShot(this.renderer, 'ASTEROID', faction, pos.x, pos.y, Time.totalTime * 2.2 + entity, entity % 2 === 0 ? 0 : 1)) this.drawMissile(ctx, pos, angle);
          break;
        default: // LASER, BEAM, …
          if (!drawShot(this.renderer, 'LASER', faction, pos.x, pos.y, angle)) this.drawLaser(ctx, proj, pos);
          break;
      }
    }

    ctx.restore();
  }

  // ── Per-type draw helpers ─────────────────────────────────────────────────

  /**
   * Stand-in laser while the bolt picture decodes: white line with a coloured glow.
   * shadowBlur is reset immediately after stroking to avoid polluting later draws.
   */
  private drawLaser(
    ctx: CanvasRenderingContext2D,
    proj: ProjectileComponent,
    pos: PositionComponent,
  ): void {
    const glowColor = proj.isEnemyOrigin ? '#ff3333' : '#39ff14';
    const startX    = proj.history.length > 0 ? proj.history[0].x : proj.originX;
    const startY    = proj.history.length > 0 ? proj.history[0].y : proj.originY;

    ctx.shadowBlur  = 12;
    ctx.shadowColor = glowColor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth   = 2;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  /**
   * Stand-in ion orb while its picture decodes: white core with a pulsing cyan ring.
   */
  private drawIon(ctx: CanvasRenderingContext2D, pos: PositionComponent): void {
    ctx.shadowBlur  = 15;
    ctx.shadowColor = '#00ffff';

    // White core circle.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 4, 0, Math.PI * 2);
    ctx.fill();

    // Outer ring whose radius oscillates slightly.
    const ringR     = 7 + Math.sin(Date.now() / 150) * 2;
    ctx.strokeStyle = '#00ffff';
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  /** Smoke trail behind a missile: segments fade and thin towards the tail. */
  private drawTrail(ctx: CanvasRenderingContext2D, proj: ProjectileComponent): void {
    const hist = proj.history;
    for (let i = 0; i < hist.length - 1; i++) {
      const t         = (i + 1) / hist.length;  // 0 = oldest tail, 1 = current
      ctx.strokeStyle = `rgba(200,200,200,${(0.5 * t).toFixed(2)})`;
      ctx.lineWidth   = Math.max(0.5, t * 2);
      ctx.beginPath();
      ctx.moveTo(hist[i].x, hist[i].y);
      ctx.lineTo(hist[i + 1].x, hist[i + 1].y);
      ctx.stroke();
    }
  }

  /** Stand-in missile body while the picture decodes. */
  private drawMissile(ctx: CanvasRenderingContext2D, pos: PositionComponent, angle: number): void {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(angle);
    ctx.fillStyle = '#cccccc';
    ctx.fillRect(-6, -2, 12, 4);
    ctx.restore();
  }
}
