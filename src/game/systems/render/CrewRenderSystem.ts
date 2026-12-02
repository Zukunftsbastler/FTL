import { CREW_CLASS_ICON, CREW_RACE_COLOR } from './CrewStyle';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { CrewComponent } from '../../components/CrewComponent';
import type { FactionComponent } from '../../components/FactionComponent';
import type { OwnerComponent } from '../../components/OwnerComponent';
import type { PositionComponent } from '../../components/PositionComponent';
import type { SelectableComponent } from '../../components/SelectableComponent';

const CREW_RADIUS      = 16;
const CREW_SELECT_RING = '#ffffff';
const CREW_SELECT_LW   = 2;

/**
 * Crew members on the ships: shape by race (Engi square, Mantis triangle, others circle),
 * class letter inside, white ring when selected. Enemy crew stays hidden (no Sensors yet).
 */
export class CrewRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const entity of world.query(['Crew', 'Selectable', 'Position', 'Owner'])) {
      const owner = world.getComponent<OwnerComponent>(entity, 'Owner');
      if (owner === undefined) continue;
      if (world.getComponent<FactionComponent>(owner.shipEntity, 'Faction')?.id === 'ENEMY') continue;

      const pos        = world.getComponent<PositionComponent>(entity, 'Position');
      const selectable = world.getComponent<SelectableComponent>(entity, 'Selectable');
      const crew       = world.getComponent<CrewComponent>(entity, 'Crew');
      if (pos === undefined || selectable === undefined || crew === undefined) continue;

      const color = CREW_RACE_COLOR[crew.race] ?? '#44cc44';
      const icon  = CREW_CLASS_ICON[crew.crewClass] ?? '?';

      if (selectable.isSelected) {
        this.renderer.drawCircle(pos.x, pos.y, CREW_RADIUS + 4, CREW_SELECT_RING, false, CREW_SELECT_LW);
      }

      const r = CREW_RADIUS;
      if (crew.race === 'ENGI') {
        this.renderer.drawRect(pos.x - r, pos.y - r, r * 2, r * 2, color, true);
      } else if (crew.race === 'MANTIS') {
        this.renderer.drawPolygon([
          { x: pos.x,     y: pos.y - r },
          { x: pos.x + r, y: pos.y + r },
          { x: pos.x - r, y: pos.y + r },
        ], color, true);
      } else {
        this.renderer.drawCircle(pos.x, pos.y, r, color, true);
      }

      this.renderer.drawText(icon, pos.x, pos.y + 4, '9px monospace', '#000000', 'center');
    }
  }
}
