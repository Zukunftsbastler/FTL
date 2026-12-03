import { COLOR, font } from '../../../engine/ui/Theme';
import { CREW_CLASS_ICON, CREW_RACE_COLOR } from './CrewStyle';
import { Crew } from '../../components/CrewComponent';
import { Faction } from '../../components/FactionComponent';
import { Owner } from '../../components/OwnerComponent';
import { Position } from '../../components/PositionComponent';
import { Selectable } from '../../components/SelectableComponent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const CREW_RADIUS      = 16;
const CREW_SELECT_RING = COLOR.text;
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
    for (const entity of world.query([Crew, Selectable, Position, Owner])) {
      const owner = world.get(entity, Owner);
      if (owner === undefined) continue;
      if (world.get(owner.shipEntity, Faction)?.id === 'ENEMY') continue;

      const pos        = world.get(entity, Position);
      const selectable = world.get(entity, Selectable);
      const crew       = world.get(entity, Crew);
      if (pos === undefined || selectable === undefined || crew === undefined) continue;

      const color = CREW_RACE_COLOR[crew.race] ?? COLOR.positive;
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

      this.renderer.drawText(icon, pos.x, pos.y + 4, font('xs', 'bold'), COLOR.textOnAccent, 'center');
    }
  }
}
