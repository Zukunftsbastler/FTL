import { playerCrew } from '../../logic/CrewVisibility';
import { COLOR, font, healthColor } from '../../../engine/ui/Theme';
import { chamferedRect, drawPlate } from '../../art/HudArt';
import { drawCrewFigure } from '../../art/ArtSprites';
import { findPlayerShip } from '../../logic/ShipQueries';
import { ROSTER, rosterRowY } from './CrewRosterLayout';
import { Crew } from '../../components/CrewComponent';
import { Owner } from '../../components/OwnerComponent';
import { Selectable } from '../../components/SelectableComponent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Portrait scale: the figure's head and shoulders fill the box. */
const PORTRAIT_SCALE = 1.5;

/**
 * Crew cards on a rail down the left edge: portrait, name, role (or BOARDING) and health of
 * every crew member of ours. The selected card is outlined in green, like the ring on the ship.
 */
export class CrewRosterRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const player = findPlayerShip(world);
    if (player === null) return;

    // Our crew, boarders on the enemy ship included; enemy boarders on our ship are not ours.
    const crew = playerCrew(world).slice(0, ROSTER.maxRows);
    if (crew.length === 0) return;
    const { x, w, rowH, railX, portrait } = ROSTER;
    const lastMid = rosterRowY(crew.length - 1) + rowH / 2;
    this.renderer.drawLine(railX, ROSTER.y - 14, railX, lastMid, COLOR.border, 2);

    crew.forEach((entity, i) => {
      const c = world.get(entity, Crew);
      if (c === undefined) return;
      const y        = rosterRowY(i);
      const selected = world.get(entity, Selectable)?.isSelected === true;
      const aboard   = world.get(entity, Owner)?.shipEntity !== player.entity;

      this.renderer.drawLine(railX, y + rowH / 2, x, y + rowH / 2, COLOR.border, 2);
      drawPlate(this.renderer, chamferedRect(x, y, w, rowH, { tr: 6, bl: 6 }),
        { radius: 2, border: selected ? COLOR.positive : COLOR.border });

      // Portrait: the figure, enlarged and clipped to head and shoulders.
      const px = x + 5, py = y + (rowH - portrait) / 2;
      this.renderer.drawRect(px, py, portrait, portrait, COLOR.inset, true);
      const ctx = this.renderer.getContext();
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, portrait, portrait);
      ctx.clip();
      drawCrewFigure(this.renderer, c.race, 'PLAYER', 0, px + portrait / 2, py + 58, PORTRAIT_SCALE);
      ctx.restore();

      const tx = px + portrait + 8;
      this.renderer.drawText(c.name, tx, y + 17, font('sm', 'bold'), COLOR.text, 'left');
      this.renderer.drawText(aboard ? 'BOARDING' : c.crewClass, x + w - 8, y + 17, font('xs'),
        aboard ? COLOR.accent : COLOR.textDim, 'right');

      const frac = Math.max(0, Math.min(1, c.health / c.maxHealth));
      const barW = x + w - 8 - tx;
      const barY = y + rowH - 12;
      this.renderer.drawRect(tx, barY, barW, ROSTER.barH, COLOR.powerEmpty, true);
      if (frac > 0) this.renderer.drawRect(tx, barY, Math.round(barW * frac), ROSTER.barH, healthColor(frac), true);
    });
  }
}
