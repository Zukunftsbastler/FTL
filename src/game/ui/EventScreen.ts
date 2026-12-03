import { UIRenderer } from '../../engine/ui/UIRenderer';
import { isBlueChoice, isChoiceAvailable } from '../logic/EventChoices';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { EventChoice, EventTemplate } from '../data/EventTemplate';

// ── Layout constants ──────────────────────────────────────────────────────────
const MODAL_W       = 660;
const MODAL_PAD     = 30;
const MODAL_BORDER  = '#44aaff';

const TITLE_FONT    = '18px monospace';
const TITLE_COLOR   = '#88ddff';
const TEXT_FONT     = '13px monospace';
const TEXT_COLOR    = '#aabbcc';
const TEXT_LINE_H   = 20;
const TEXT_MAX_W    = MODAL_W - MODAL_PAD * 2;

const HAZARD_COLOR: Record<string, string> = {
  SOLAR_FLARE: '#ffaa22',
  ASTEROIDS:   '#aaaaaa',
  ION_STORM:   '#aa44ff',
};

/** Modal border colour by event type. */
const TYPE_COLOR: Record<string, string> = {
  HOSTILE:  '#ff4444',
  DISTRESS: '#ff4444',
  FRIENDLY: '#44ff44',
  STORY:    '#00ffff',
  QUEST:    '#4488ff',
  NEUTRAL:  MODAL_BORDER,
};

const CHOICE_H      = 44;
const CHOICE_GAP    = 10;
const CHOICE_BG     = '#0d1520';
const CHOICE_BORDER = '#3355aa';
const CHOICE_HOVER_BORDER = '#66aaff';
const CHOICE_FONT   = '13px monospace';
const CHOICE_TEXT_NORMAL = '#cce0ff';
const CHOICE_TEXT_BLUE   = '#66ccff';

const DIVIDER_COLOR = '#1c2e44';

/**
 * Event modal: narrative text plus the choices whose requirements the player meets.
 * Returns the choice clicked this frame; the scene resolves it (logic/EventChoices).
 */
export class EventScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(world: IWorld, event: EventTemplate): EventChoice | null {
    const { renderer, input } = this;
    const { width, height } = renderer.getCanvasSize();
    const choices = event.choices.filter((c) => isChoiceAvailable(world, c));

    // ── Modal height from an estimate of the wrapped text ───────────────────
    const charsPerLine = Math.floor(TEXT_MAX_W / 7.5);  // ~7.5px per char at 13px mono
    let lineCount = 1;
    let charCount = 0;
    for (const word of event.text.split(' ')) {
      charCount += word.length + 1;
      if (charCount > charsPerLine) { lineCount++; charCount = word.length + 1; }
    }
    const textBlockH    = lineCount * TEXT_LINE_H + 10;
    const choicesBlockH = choices.length * (CHOICE_H + CHOICE_GAP) + CHOICE_GAP;
    const modalH        = Math.max(280, 72 + textBlockH + 24 + choicesBlockH + 24);

    const mx = Math.round((width  - MODAL_W) / 2);
    const my = Math.round((height - modalH) / 2);

    UIRenderer.drawSciFiPanel(renderer.getContext(), mx, my, MODAL_W, modalH, {
      chamfer:     12,
      borderColor: event.type !== undefined ? (TYPE_COLOR[event.type] ?? MODAL_BORDER) : MODAL_BORDER,
      alpha:       0.97,
    });

    // ── Title / hazard ──────────────────────────────────────────────────────
    let oy = my + MODAL_PAD;
    if (event.hazard !== undefined) {
      renderer.drawText(
        `⚠ ${event.hazard.replace('_', ' ')}`,
        mx + MODAL_W / 2, oy + 14, '12px monospace', HAZARD_COLOR[event.hazard] ?? '#ffffff', 'center',
      );
      oy += 24;
    }
    renderer.drawText('EVENT', mx + MODAL_W / 2, oy + 14, TITLE_FONT, TITLE_COLOR, 'center');
    oy += 28;
    renderer.drawLine(mx + 16, oy, mx + MODAL_W - 16, oy, DIVIDER_COLOR, 1);
    oy += 16;

    // ── Narrative text ──────────────────────────────────────────────────────
    oy = renderer.drawTextWrapped(event.text, mx + MODAL_PAD, oy, TEXT_MAX_W, TEXT_LINE_H, TEXT_FONT, TEXT_COLOR, 'left');
    oy += 16;
    renderer.drawLine(mx + 16, oy, mx + MODAL_W - 16, oy, DIVIDER_COLOR, 1);
    oy += CHOICE_GAP;

    // ── Choices ─────────────────────────────────────────────────────────────
    const mouse   = input.getMousePosition();
    const clicked = input.isMouseJustPressed(0);
    let picked: EventChoice | null = null;

    for (const choice of choices) {
      const bx = mx + MODAL_PAD;
      const by = oy;
      const bw = MODAL_W - MODAL_PAD * 2;
      const hovered = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + CHOICE_H;

      renderer.drawRect(bx, by, bw, CHOICE_H, CHOICE_BG, true);
      renderer.drawRect(bx, by, bw, CHOICE_H, hovered ? CHOICE_HOVER_BORDER : CHOICE_BORDER, false);
      renderer.drawText(
        choice.text, bx + 16, by + CHOICE_H / 2 + 5,
        CHOICE_FONT, isBlueChoice(choice) ? CHOICE_TEXT_BLUE : CHOICE_TEXT_NORMAL, 'left',
      );
      const preview = rewardPreview(choice);
      if (preview !== '') {
        renderer.drawText(preview, bx + bw - 12, by + CHOICE_H / 2 + 5, '11px monospace', '#888877', 'right');
      }

      if (clicked && hovered && picked === null) picked = choice;
      oy += CHOICE_H + CHOICE_GAP;
    }
    return picked;
  }
}

/** Short inline summary of what a choice leads to. */
function rewardPreview(choice: EventChoice): string {
  if (choice.triggerCombatWithShipId !== undefined) return '[COMBAT]';
  if (choice.openStore               === true)      return '[STORE]';
  if (choice.randomOutcomes          !== undefined) return '[RNG]';
  if (choice.nextEventId             !== undefined) return '[→ event]';
  if (choice.reward === undefined) return '';
  const r = choice.reward;
  const parts: string[] = [];
  if (r.scrap            !== undefined) parts.push(`${r.scrap >= 0 ? '+' : ''}${r.scrap} scrap`);
  if (r.fuel             !== undefined) parts.push(`+${r.fuel} fuel`);
  if (r.missiles         !== undefined) parts.push(`+${r.missiles} missiles`);
  if (r.hullRepair       !== undefined) parts.push(`${r.hullRepair >= 0 ? '+' : ''}${r.hullRepair} hull`);
  if (r.weaponId         !== undefined) parts.push('weapon');
  if (r.crewMember       === true)      parts.push('+crew');
  if (r.loseCrewMember   === true)      parts.push('-crew');
  if (r.crewDamage       !== undefined) parts.push(`-${r.crewDamage} crew HP`);
  if (r.systemDamage     !== undefined) parts.push('sys dmg');
  if (r.revealMap        === true)      parts.push('reveal map');
  if (r.delayRebels      !== undefined) parts.push('delay rebels');
  if (r.fleetAdvancement !== undefined) parts.push('fleet adv.');
  return parts.join(', ');
}
