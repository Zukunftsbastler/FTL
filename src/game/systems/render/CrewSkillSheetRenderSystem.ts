import { chamferedRect, drawPlate } from '../../art/HudArt';
import { COLOR, SPACE, font, healthColor } from '../../../engine/ui/Theme';
import { playerCrew } from '../../logic/CrewVisibility';
import { ROSTER, rosterBottom } from './CrewRosterLayout';
import { xpThresholdFor } from '../../logic/CrewXP';
import { Crew, type CrewComponent } from '../../components/CrewComponent';
import { Selectable } from '../../components/SelectableComponent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const PANEL_H        = 170;
const PANEL_TITLE_F  = font('sm', 'bold');
const PANEL_TEXT_F   = font('xs');
/** Skill dots start here, right of the longest skill name. */
const DOTS_X         = 84;
const SKILL_MAX      = 2;
const SKILL_FULL     = '●';
const SKILL_EMPTY    = '○';

const SKILLS: Array<[string, keyof CrewComponent['skills']]> = [
  ['Piloting',    'piloting'],
  ['Engineering', 'engineering'],
  ['Gunnery',     'gunnery'],
  ['Repair',      'repair'],
  ['Combat',      'combat'],
];

/** Skill sheet of the selected crew member, below the crew list. */
export class CrewSkillSheetRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const entity of world.query([Crew, Selectable])) {
      if (world.get(entity, Selectable)?.isSelected !== true) continue;
      const crew = world.get(entity, Crew);
      if (crew === undefined) continue;
      this.drawSheet(crew, rosterBottom(playerCrew(world).length) + SPACE.sm);
      return; // only one crew member can be selected
    }
  }

  private drawSheet(crew: CrewComponent, y: number): void {
    const x = ROSTER.x, w = ROSTER.w, h = PANEL_H;
    const px = x + 8;

    this.renderer.drawLine(ROSTER.railX, y - SPACE.sm, ROSTER.railX, y + 14, COLOR.border, 2);
    this.renderer.drawLine(ROSTER.railX, y + 14, x, y + 14, COLOR.border, 2);
    drawPlate(this.renderer, chamferedRect(x, y, w, h, { tr: 8, bl: 8 }), { radius: 2, border: COLOR.positive });
    this.renderer.drawText(`${crew.name}  [${crew.crewClass}]`, px, y + 18, PANEL_TITLE_F, COLOR.text, 'left');
    this.renderer.drawText(`Race: ${crew.race}`, px, y + 34, PANEL_TEXT_F, COLOR.textMuted, 'left');

    const hpFrac = Math.max(0, crew.health / crew.maxHealth);
    const barW   = w - 16;
    const barY   = y + 44;
    this.renderer.drawRect(px, barY, barW, 6, COLOR.powerEmpty, true);
    if (hpFrac > 0) {
      this.renderer.drawRect(px, barY, Math.round(barW * hpFrac), 6, healthColor(hpFrac), true);
    }
    this.renderer.drawText(`HP ${Math.round(crew.health)}/${crew.maxHealth}`, px, y + 63, PANEL_TEXT_F, COLOR.textMuted, 'left');
    this.renderer.drawLine(x + 4, y + 70, x + w - 4, y + 70, COLOR.divider, 1);

    let sy = y + 85;
    for (const [label, key] of SKILLS) {
      const level     = crew.skills[key];
      const threshold = xpThresholdFor(level);
      const shown     = Math.min(level, SKILL_MAX);
      const dots      = SKILL_FULL.repeat(shown) + SKILL_EMPTY.repeat(SKILL_MAX - shown);
      const xpSuffix  = threshold > 0 ? ` (${crew.xp[key]}/${threshold})` : '';
      this.renderer.drawText(label, px, sy, PANEL_TEXT_F, COLOR.textMuted, 'left');
      this.renderer.drawText(`${dots}${xpSuffix}`, px + DOTS_X, sy, PANEL_TEXT_F, COLOR.text, 'left');
      sy += 15;
    }
  }
}
