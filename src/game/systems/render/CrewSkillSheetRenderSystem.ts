import { xpThresholdFor } from '../../logic/CrewXP';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { CrewComponent } from '../../components/CrewComponent';
import type { SelectableComponent } from '../../components/SelectableComponent';

const PANEL_X        = 12;
const PANEL_Y        = 130;
const PANEL_W        = 196;
const PANEL_H        = 170;
const PANEL_BG       = 'rgba(8,14,28,0.92)';
const PANEL_BORDER   = '#334466';
const PANEL_TITLE_F  = '12px monospace';
const PANEL_TEXT_F   = '11px monospace';
const PANEL_TEXT_COL = '#aabbcc';
const PANEL_VAL_COL  = '#eef';
const SKILL_FULL     = '●';
const SKILL_EMPTY    = '○';

const SKILLS: Array<[string, keyof CrewComponent['skills']]> = [
  ['Piloting',    'piloting'],
  ['Engineering', 'engineering'],
  ['Gunnery',     'gunnery'],
  ['Repair',      'repair'],
  ['Combat',      'combat'],
];

/** Skill sheet of the selected crew member, in the left pillar. */
export class CrewSkillSheetRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const entity of world.query(['Crew', 'Selectable'])) {
      if (world.getComponent<SelectableComponent>(entity, 'Selectable')?.isSelected !== true) continue;
      const crew = world.getComponent<CrewComponent>(entity, 'Crew');
      if (crew === undefined) continue;
      this.drawSheet(crew);
      return; // only one crew member can be selected
    }
  }

  private drawSheet(crew: CrewComponent): void {
    const x = PANEL_X, y = PANEL_Y, w = PANEL_W, h = PANEL_H;
    const px = x + 8;

    this.renderer.drawRect(x, y, w, h, PANEL_BG, true);
    this.renderer.drawRect(x, y, w, h, PANEL_BORDER, false);
    this.renderer.drawText(`${crew.name}  [${crew.crewClass}]`, px, y + 18, PANEL_TITLE_F, PANEL_VAL_COL, 'left');
    this.renderer.drawText(`Race: ${crew.race}`, px, y + 34, PANEL_TEXT_F, PANEL_TEXT_COL, 'left');

    const hpFrac = Math.max(0, crew.health / crew.maxHealth);
    const barW   = w - 16;
    const barY   = y + 44;
    this.renderer.drawRect(px, barY, barW, 6, '#223344', true);
    if (hpFrac > 0) {
      const col = hpFrac > 0.5 ? '#44ee44' : hpFrac > 0.25 ? '#eeaa00' : '#ee3333';
      this.renderer.drawRect(px, barY, Math.round(barW * hpFrac), 6, col, true);
    }
    this.renderer.drawText(`HP ${Math.round(crew.health)}/${crew.maxHealth}`, px, y + 63, PANEL_TEXT_F, PANEL_TEXT_COL, 'left');
    this.renderer.drawLine(x + 4, y + 70, x + w - 4, y + 70, PANEL_BORDER, 1);

    let sy = y + 85;
    for (const [label, key] of SKILLS) {
      const level     = crew.skills[key];
      const threshold = xpThresholdFor(level);
      const dots      = SKILL_FULL.repeat(level) + SKILL_EMPTY.repeat(2 - level);
      const xpSuffix  = threshold > 0 ? ` (${crew.xp[key]}/${threshold})` : '';
      this.renderer.drawText(`${label.padEnd(11)} ${dots}${xpSuffix}`, px, sy, PANEL_TEXT_F, PANEL_TEXT_COL, 'left');
      sy += 15;
    }
  }
}
