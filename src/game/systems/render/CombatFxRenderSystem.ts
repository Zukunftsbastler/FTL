import { COLOR, font, withAlpha } from '../../../engine/ui/Theme';
import { Time } from '../../../engine/Time';
import { TILE_SIZE } from '../../constants';
import { SHOT_ART, WEAPON_ART } from '../../art/ArtPalette';
import { Position } from '../../components/PositionComponent';
import { Projectile } from '../../components/ProjectileComponent';
import { Room } from '../../components/RoomComponent';
import { Weapon } from '../../components/WeaponComponent';
import { BeamFired, type BeamFiredEvent } from '../../events/BeamFiredEvent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const BEAM_DURATION     = 0.50;
const BEAM_COLOR_PLAYER = SHOT_ART.laser.PLAYER;
const BEAM_COLOR_ENEMY  = SHOT_ART.laser.ENEMY;
const CROSSHAIR_COLOR   = COLOR.danger;
const CROSSHAIR_LW      = 2;
const CROSSHAIR_GAP     = 6;
const CROSSHAIR_LEN     = 10;

/** Beam lines, "MISS" markers and target crosshairs on targeted rooms. */
export class CombatFxRenderSystem {
  private readonly renderer: IRenderer;
  /** Beams still on screen, with their remaining time (s). */
  private readonly beams: Array<{ beam: BeamFiredEvent; timer: number }> = [];

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    this.drawBeams(world);

    // "MISS" over the room a missed shot aimed at, while the shot flies past.
    for (const entity of world.query([Projectile])) {
      const mp = world.get(entity, Projectile)?.missMarker;
      if (mp === undefined || mp === null) continue;
      this.renderer.drawText('MISS', mp.x, mp.y - 14, font('sm', 'bold'), COLOR.danger, 'center');
      this.renderer.drawLine(mp.x - 16, mp.y - 4, mp.x + 16, mp.y + 4, COLOR.danger, 1);
    }

    for (const entity of world.query([Weapon])) {
      const weapon = world.get(entity, Weapon);
      if (weapon?.targetRoomEntity === undefined) continue;
      const pos  = world.get(weapon.targetRoomEntity, Position);
      const room = world.get(weapon.targetRoomEntity, Room);
      if (pos === undefined || room === undefined) continue;
      this.drawCrosshair(
        Math.round(pos.x + (room.width  * TILE_SIZE) / 2),
        Math.round(pos.y + (room.height * TILE_SIZE) / 2),
      );
    }
  }

  private drawBeams(world: IWorld): void {
    for (const beam of world.read(BeamFired)) this.beams.push({ beam, timer: BEAM_DURATION });
    const ctx = this.renderer.getContext();
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const entry = this.beams[i];
      entry.timer -= Time.deltaTime;
      if (entry.timer <= 0) { this.beams.splice(i, 1); continue; }
      const frac = Math.max(0, Math.min(1, entry.timer / BEAM_DURATION));
      const { x1, y1, x2, y2, fromPlayer } = entry.beam;
      const color = fromPlayer ? BEAM_COLOR_PLAYER : BEAM_COLOR_ENEMY;
      ctx.save();
      ctx.lineCap = 'round';
      // Wide outer halo, mid coloured beam, white-hot inner core + impact glow.
      ctx.globalAlpha = frac * 0.35;
      this.renderer.drawLine(x1, y1, x2, y2, color, 11);
      ctx.globalAlpha = frac * 0.85;
      this.renderer.drawLine(x1, y1, x2, y2, color, 5);
      ctx.globalAlpha = frac;
      this.renderer.drawLine(x1, y1, x2, y2, WEAPON_ART.muzzleCore, 2);
      this.renderer.drawCircle(x2, y2, 4 + frac * 6, withAlpha(color, 0.55), true);
      this.renderer.drawCircle(x2, y2, 2 + frac * 3, WEAPON_ART.muzzleCore, true);
      ctx.restore();
    }
  }

  /** Concentric targeting reticle centred at (cx, cy). */
  private drawCrosshair(cx: number, cy: number): void {
    const g = CROSSHAIR_GAP;
    const l = CROSSHAIR_LEN;
    this.renderer.drawCircle(cx, cy, g + 4, CROSSHAIR_COLOR, false, 1.5);
    this.renderer.drawCircle(cx, cy, 2, CROSSHAIR_COLOR, true);
    this.renderer.drawLine(cx, cy - g - l, cx, cy - g, CROSSHAIR_COLOR, CROSSHAIR_LW);
    this.renderer.drawLine(cx, cy + g,     cx, cy + g + l, CROSSHAIR_COLOR, CROSSHAIR_LW);
    this.renderer.drawLine(cx - g - l, cy, cx - g, cy, CROSSHAIR_COLOR, CROSSHAIR_LW);
    this.renderer.drawLine(cx + g,     cy, cx + g + l, cy, CROSSHAIR_COLOR, CROSSHAIR_LW);
  }
}
