import { TOP_BAR_H } from '../../logic/CombatLayout';
import { findPlayerShip } from '../../logic/PlayerShip';
import { SYSPANEL_X } from '../PowerSystem';
import { CREW_RACE_COLOR } from './CrewStyle';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { CrewComponent } from '../../components/CrewComponent';
import type { OwnerComponent } from '../../components/OwnerComponent';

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

    this.renderer.drawText('CREW', SYSPANEL_X, ROSTER_HEADER_Y, '10px monospace', '#445566', 'left');

    let row = 0;
    for (const entity of world.query(['Crew', 'Owner'])) {
      if (row >= ROSTER_MAX_ROWS) break;
      if (world.getComponent<OwnerComponent>(entity, 'Owner')?.shipEntity !== player.entity) continue;
      const crew = world.getComponent<CrewComponent>(entity, 'Crew');
      if (crew === undefined) continue;

      const ry = ROSTER_Y0 + row * ROSTER_ROW_H;
      this.renderer.drawText(
        `${crew.name} [${crew.crewClass[0]}]`,
        SYSPANEL_X, ry, '11px monospace', CREW_RACE_COLOR[crew.race] ?? '#aaaaaa', 'left',
      );

      const hpFrac = Math.max(0, crew.health / crew.maxHealth);
      const barY   = ry + 2;
      this.renderer.drawRect(SYSPANEL_X, barY, ROSTER_BAR_W, ROSTER_BAR_H, '#1a2233', true);
      if (hpFrac > 0) {
        const hpCol = hpFrac > 0.5 ? '#44cc44' : hpFrac > 0.25 ? '#ccaa00' : '#cc3333';
        this.renderer.drawRect(SYSPANEL_X, barY, Math.round(ROSTER_BAR_W * hpFrac), ROSTER_BAR_H, hpCol, true);
      }
      row++;
    }
  }
}
