import { playerCrew } from '../../logic/CrewVisibility';
import { COLOR, font, healthColor } from '../../../engine/ui/Theme';
import { TOP_BAR_H } from '../../logic/CombatLayout';
import { findPlayerShip } from '../../logic/ShipQueries';
import { SYSPANEL_X } from '../../logic/PowerPanel';
import { CREW_RACE_COLOR } from './CrewStyle';
import { Crew } from '../../components/CrewComponent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const ROSTER_HEADER_Y = TOP_BAR_H + 10;
const ROSTER_Y0       = TOP_BAR_H + 22;
const ROSTER_ROW_H    = 14;
const ROSTER_BAR_H    = 5;
const ROSTER_BAR_W    = 220;
const ROSTER_MAX_ROWS = 5;

/** Crew list with HP bars in the left pillar (crew aboard the player ship). */
export class CrewRosterRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const player = findPlayerShip(world);
    if (player === null) return;

    this.renderer.drawText('CREW', SYSPANEL_X, ROSTER_HEADER_Y, font('xs', 'bold'), COLOR.textDim, 'left');

    let row = 0;
    // Our crew, boarders on the enemy ship included; enemy boarders on our ship are not ours.
    for (const entity of playerCrew(world)) {
      if (row >= ROSTER_MAX_ROWS) break;
      const crew = world.get(entity, Crew);
      if (crew === undefined) continue;

      const ry = ROSTER_Y0 + row * ROSTER_ROW_H;
      this.renderer.drawText(
        `${crew.name} [${crew.crewClass[0]}]`,
        SYSPANEL_X, ry, font('xs', 'semibold'), CREW_RACE_COLOR[crew.race] ?? COLOR.textMuted, 'left',
      );

      const hpFrac = Math.max(0, crew.health / crew.maxHealth);
      const barY   = ry + 2;
      this.renderer.drawRect(SYSPANEL_X, barY, ROSTER_BAR_W, ROSTER_BAR_H, COLOR.powerEmpty, true);
      if (hpFrac > 0) {
        this.renderer.drawRect(SYSPANEL_X, barY, Math.round(ROSTER_BAR_W * hpFrac), ROSTER_BAR_H, healthColor(hpFrac), true);
      }
      row++;
    }
  }
}
