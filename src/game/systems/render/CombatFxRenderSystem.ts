import { COLOR, font } from '../../../engine/ui/Theme';
import { Time } from '../../../engine/Time';
import { TILE_SIZE } from '../../constants';
import { Position } from '../../components/PositionComponent';
import { Projectile } from '../../components/ProjectileComponent';
import { Room } from '../../components/RoomComponent';
import { Weapon } from '../../components/WeaponComponent';
import { BeamFired, type BeamFiredEvent } from '../../events/BeamFiredEvent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const BEAM_LW         = 3;
/** Seconds a beam line stays visible after firing. */
const BEAM_DURATION   = 0.45;
const BEAM_COLOR_PLAYER = '#00ff88';
const BEAM_COLOR_ENEMY  = '#ff6600';
const CROSSHAIR_COLOR = COLOR.danger;
const CROSSHAIR_LW    = 2;
const CROSSHAIR_GAP   = 6;
const CROSSHAIR_LEN   = 14;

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
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const entry = this.beams[i];
      entry.timer -= Time.deltaTime;
      if (entry.timer <= 0) { this.beams.splice(i, 1); continue; }
      const { x1, y1, x2, y2, fromPlayer } = entry.beam;
      this.renderer.drawLine(x1, y1, x2, y2, fromPlayer ? BEAM_COLOR_PLAYER : BEAM_COLOR_ENEMY, BEAM_LW);
    }
  }

  /** Four-armed crosshair centred at (cx, cy). */
  private drawCrosshair(cx: number, cy: number): void {
    const g = CROSSHAIR_GAP;
    const l = CROSSHAIR_LEN;
    const w = CROSSHAIR_LW;
    const h = Math.floor(w / 2);
    this.renderer.drawRect(cx - h, cy - g - l, w, l, CROSSHAIR_COLOR, true);
    this.renderer.drawRect(cx - h, cy + g,     w, l, CROSSHAIR_COLOR, true);
    this.renderer.drawRect(cx - g - l, cy - h, l, w, CROSSHAIR_COLOR, true);
    this.renderer.drawRect(cx + g,     cy - h, l, w, CROSSHAIR_COLOR, true);
  }
}
