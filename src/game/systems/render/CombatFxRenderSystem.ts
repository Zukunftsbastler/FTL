import { TILE_SIZE } from '../../constants';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { PositionComponent } from '../../components/PositionComponent';
import type { RoomComponent } from '../../components/RoomComponent';
import type { WeaponComponent } from '../../components/WeaponComponent';
import type { CombatSystem } from '../CombatSystem';
import type { ProjectileSystem } from '../ProjectileSystem';

const BEAM_LW         = 3;
const CROSSHAIR_COLOR = '#ff3333';
const CROSSHAIR_LW    = 2;
const CROSSHAIR_GAP   = 6;
const CROSSHAIR_LEN   = 14;

/** Beam lines, "MISS" markers and target crosshairs on targeted rooms. */
export class CombatFxRenderSystem {
  private readonly renderer: IRenderer;
  private readonly combatSystem: CombatSystem;
  private readonly projectileSystem: ProjectileSystem;

  constructor(renderer: IRenderer, combatSystem: CombatSystem, projectileSystem: ProjectileSystem) {
    this.renderer         = renderer;
    this.combatSystem     = combatSystem;
    this.projectileSystem = projectileSystem;
  }

  update(world: IWorld): void {
    for (const beam of this.combatSystem.getBeamDisplays()) {
      this.renderer.drawLine(beam.x1, beam.y1, beam.x2, beam.y2, beam.color, BEAM_LW);
    }

    for (const mp of this.projectileSystem.getMissDisplays()) {
      this.renderer.drawText('MISS', mp.x, mp.y - 14, '13px monospace', '#ff4444', 'center');
      this.renderer.drawLine(mp.x - 16, mp.y - 4, mp.x + 16, mp.y + 4, '#ff4444', 1);
    }

    for (const entity of world.query(['Weapon'])) {
      const weapon = world.getComponent<WeaponComponent>(entity, 'Weapon');
      if (weapon?.targetRoomEntity === undefined) continue;
      const pos  = world.getComponent<PositionComponent>(weapon.targetRoomEntity, 'Position');
      const room = world.getComponent<RoomComponent>(weapon.targetRoomEntity, 'Room');
      if (pos === undefined || room === undefined) continue;
      this.drawCrosshair(
        Math.round(pos.x + (room.width  * TILE_SIZE) / 2),
        Math.round(pos.y + (room.height * TILE_SIZE) / 2),
      );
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
