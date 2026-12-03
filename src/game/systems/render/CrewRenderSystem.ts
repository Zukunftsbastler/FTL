import { Time } from '../../../engine/Time';
import { COLOR, healthColor } from '../../../engine/ui/Theme';
import { drawCrewFigure } from '../../art/ArtSprites';
import { isCrewVisible } from '../../logic/CrewVisibility';
import { crewFaction } from '../../logic/ShipQueries';
import { Crew } from '../../components/CrewComponent';
import { Owner } from '../../components/OwnerComponent';
import { Position } from '../../components/PositionComponent';
import { Selectable } from '../../components/SelectableComponent';
import type { CrewFrame } from '../../art/CrewArt';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Crew Position is the tile centre; the figure's feet stand this far below it. */
const FEET_OFFSET = 18;
/** Walk-cycle steps per second while a crew member moves. */
const STEPS_PER_SECOND = 6;
const HEALTH_BAR_W = 22;
const HEALTH_BAR_H = 3;

/**
 * Crew members on the ships as figures (art/CrewArt) in their faction's uniform, stepping while
 * they move. Selected crew stand on a green ring; a health bar shows when hurt or selected.
 * Enemy crew stays hidden unless aboard our ship (no Sensors yet).
 */
export class CrewRenderSystem {
  private readonly renderer: IRenderer;
  /** Position of each crew member last frame, to tell walking from standing. */
  private readonly lastPos = new Map<Entity, { x: number; y: number }>();

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const seen = new Set<Entity>();
    const step = Math.floor(Time.totalTime * STEPS_PER_SECOND);

    for (const entity of world.query([Crew, Selectable, Position, Owner])) {
      // Our crew everywhere (boarders too); enemy crew only when aboard our ship.
      if (!isCrewVisible(world, entity)) continue;

      const pos        = world.get(entity, Position);
      const selectable = world.get(entity, Selectable);
      const crew       = world.get(entity, Crew);
      if (pos === undefined || selectable === undefined || crew === undefined) continue;
      seen.add(entity);

      const last   = this.lastPos.get(entity);
      const moving = last !== undefined && (last.x !== pos.x || last.y !== pos.y);
      this.lastPos.set(entity, { x: pos.x, y: pos.y });
      const frame: CrewFrame = moving ? (step % 2 === 0 ? 1 : 2) : 0;

      const feetY = pos.y + FEET_OFFSET;
      if (selectable.isSelected) {
        this.renderer.drawEllipse(pos.x, feetY, 14, 4.5, COLOR.positive, false, 2);
      }
      drawCrewFigure(this.renderer, crew.race, crewFaction(world, entity) ?? 'PLAYER', frame, pos.x, feetY);

      if (selectable.isSelected || crew.health < crew.maxHealth) {
        const frac = Math.max(0, Math.min(1, crew.health / crew.maxHealth));
        const x = Math.round(pos.x - HEALTH_BAR_W / 2);
        const y = Math.round(feetY - 46);
        this.renderer.drawRect(x - 1, y - 1, HEALTH_BAR_W + 2, HEALTH_BAR_H + 2, COLOR.inset, true);
        this.renderer.drawRect(x, y, Math.max(1, Math.round(HEALTH_BAR_W * frac)), HEALTH_BAR_H, healthColor(frac), true);
      }
    }

    for (const e of this.lastPos.keys()) if (!seen.has(e)) this.lastPos.delete(e);
  }
}
