import { playerCrew } from '../../logic/CrewVisibility';
import { UIRenderer } from '../../../engine/ui/UIRenderer';
import { COLOR, SPACE, baselineOffset, font, healthColor } from '../../../engine/ui/Theme';
import { findPlayerShip } from '../../logic/ShipQueries';
import { CREW_RACE_COLOR } from './CrewStyle';
import { ROSTER, rosterBottom } from './CrewRosterLayout';
import { Crew } from '../../components/CrewComponent';
import { Owner } from '../../components/OwnerComponent';
import { Selectable } from '../../components/SelectableComponent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const { x: PANEL_X, y: PANEL_Y, w: PANEL_W, headerH: HEADER_H, rowH: ROW_H, rowGap: ROW_GAP,
  rowPad: ROW_PAD, barH: BAR_H, maxRows: MAX_ROWS } = ROSTER;

/** Crew list in the top-left corner: name, role and HP of every crew member of ours. */
export class CrewRosterRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const player = findPlayerShip(world);
    if (player === null) return;

    // Our crew, boarders on the enemy ship included; enemy boarders on our ship are not ours.
    const crew = playerCrew(world).slice(0, MAX_ROWS);
    const ctx  = this.renderer.getContext();
    UIRenderer.drawSciFiPanel(ctx, PANEL_X, PANEL_Y, PANEL_W, rosterBottom(crew.length) - PANEL_Y, { chamfer: 8 });
    this.renderer.drawText('CREW', PANEL_X + SPACE.md, PANEL_Y + HEADER_H / 2 + baselineOffset('xs'),
      font('xs', 'bold'), COLOR.textDim, 'left');

    const rowX = PANEL_X + SPACE.sm;
    const rowW = PANEL_W - SPACE.sm * 2;
    crew.forEach((entity, i) => {
      const c = world.get(entity, Crew);
      if (c === undefined) return;
      const rowY     = PANEL_Y + HEADER_H + i * (ROW_H + ROW_GAP);
      const selected = world.get(entity, Selectable)?.isSelected === true;
      const aboard   = world.get(entity, Owner)?.shipEntity !== player.entity;

      UIRenderer.drawSciFiPanel(ctx, rowX, rowY, rowW, ROW_H, {
        chamfer: 4, fillTop: COLOR.inset, fillBottom: COLOR.inset,
        borderColor: selected ? COLOR.accent : COLOR.divider,
      });
      const textY = rowY + ROW_PAD + baselineOffset('xs') + 4;
      this.renderer.drawText(c.name, rowX + ROW_PAD, textY, font('xs', 'semibold'),
        CREW_RACE_COLOR[c.race] ?? COLOR.textMuted, 'left');
      this.renderer.drawText(aboard ? 'BOARDING' : c.crewClass, rowX + rowW - ROW_PAD, textY, font('xs'),
        aboard ? COLOR.accent : COLOR.textDim, 'right');

      const hpFrac = Math.max(0, Math.min(1, c.health / c.maxHealth));
      const barX = rowX + ROW_PAD;
      const barY = rowY + ROW_H - ROW_PAD - BAR_H;
      const barW = rowW - ROW_PAD * 2;
      this.renderer.drawRect(barX, barY, barW, BAR_H, COLOR.powerEmpty, true);
      if (hpFrac > 0) this.renderer.drawRect(barX, barY, Math.round(barW * hpFrac), BAR_H, healthColor(hpFrac), true);
    });
  }
}
