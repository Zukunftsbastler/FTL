import { chamferedRect, drawPlate } from '../../engine/ui/SvgPlate';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, SPACE, baselineOffset, font, lineHeight } from '../../engine/ui/Theme';
import { isBlueChoice, isChoiceAvailable } from '../logic/EventChoices';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { EventChoice, EventTemplate } from '../data/EventTemplate';

// ── Layout constants ──────────────────────────────────────────────────────────
const MODAL_W     = 680;
const MODAL_PAD   = SPACE.xxl;
const TEXT_FONT   = font('md');
const TEXT_LINE_H = lineHeight('md');
const TEXT_MAX_W  = MODAL_W - MODAL_PAD * 2;

const HAZARD_COLOR: Record<string, string> = {
  SOLAR_FLARE: COLOR.warning,
  ASTEROIDS:   COLOR.textMuted,
  ION_STORM:   COLOR.ion,
};

/** Modal border colour by event type. */
const TYPE_COLOR: Record<string, string> = {
  HOSTILE:  COLOR.danger,
  DISTRESS: COLOR.danger,
  FRIENDLY: COLOR.positive,
  STORY:    COLOR.accent,
  QUEST:    COLOR.ion,
  NEUTRAL:  COLOR.borderStrong,
};

const CHOICE_H   = 44;
const CHOICE_GAP = SPACE.sm;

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

    // ── Modal height from the wrapped text ──────────────────────────────────
    const hazardH       = event.hazard !== undefined ? 24 : 0;
    const textBlockH    = renderer.countWrappedLines(event.text, TEXT_MAX_W, TEXT_FONT) * TEXT_LINE_H;
    const choicesBlockH = choices.length * (CHOICE_H + CHOICE_GAP);
    const modalH        = MODAL_PAD + hazardH + 44 + textBlockH + SPACE.lg + CHOICE_GAP + choicesBlockH + MODAL_PAD;

    const mx = Math.round((width  - MODAL_W) / 2);
    const my = Math.max(SPACE.sm, Math.round((height - modalH) / 2));

    UIRenderer.drawSciFiPanel(renderer.getContext(), mx, my, MODAL_W, modalH, {
      borderColor: event.type !== undefined ? (TYPE_COLOR[event.type] ?? COLOR.borderStrong) : COLOR.borderStrong,
    });

    // ── Title / hazard ──────────────────────────────────────────────────────
    let oy = my + MODAL_PAD;
    if (event.hazard !== undefined) {
      renderer.drawText(
        `⚠ ${event.hazard.replace('_', ' ')}`,
        mx + MODAL_W / 2, oy + 12, font('sm', 'bold'), HAZARD_COLOR[event.hazard] ?? COLOR.text, 'center',
      );
      oy += hazardH;
    }
    renderer.drawText('EVENT', mx + MODAL_W / 2, oy + 16, font('lg', 'bold'), COLOR.text, 'center');
    oy += 30;
    renderer.drawLine(mx + SPACE.lg, oy, mx + MODAL_W - SPACE.lg, oy, COLOR.divider, 1);
    oy += 14 + TEXT_LINE_H - baselineOffset('md') * 2;

    // ── Narrative text ──────────────────────────────────────────────────────
    oy = renderer.drawTextWrapped(event.text, mx + MODAL_PAD, oy, TEXT_MAX_W, TEXT_LINE_H, TEXT_FONT, COLOR.text, 'left');
    oy += SPACE.lg - TEXT_LINE_H + baselineOffset('md') * 2;
    renderer.drawLine(mx + SPACE.lg, oy, mx + MODAL_W - SPACE.lg, oy, COLOR.divider, 1);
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
      const style   = hovered ? CONTROL.hover : CONTROL.idle;

      drawPlate(renderer.getContext(), chamferedRect(bx, by, bw, CHOICE_H, { tl: 6, br: 6 }), {
        radius: 2, border: style.border, borderWidth: 1, fillTop: style.fill, fillBottom: style.fill, shadow: false,
      });
      renderer.drawText(
        choice.text, bx + SPACE.lg, by + CHOICE_H / 2 + baselineOffset('md'),
        font('md', 'semibold'), isBlueChoice(choice) ? COLOR.ion : COLOR.text, 'left',
      );
      const preview = rewardPreview(choice);
      if (preview !== '') {
        renderer.drawText(preview, bx + bw - SPACE.md, by + CHOICE_H / 2 + baselineOffset('sm'), font('sm'), COLOR.textMuted, 'right');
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
  const next = choice.nextEventId !== undefined ? '[→ event]' : '';
  if (choice.reward === undefined) return next;
  const r = choice.reward;
  const parts: string[] = [];
  if (r.scrap            !== undefined) parts.push(`${signed(r.scrap)} scrap`);
  if (r.fuel             !== undefined) parts.push(`${signed(r.fuel)} fuel`);
  if (r.missiles         !== undefined) parts.push(`${signed(r.missiles)} missiles`);
  if (r.droneParts       !== undefined) parts.push(`${signed(r.droneParts)} drone parts`);
  if (r.hullRepair       !== undefined) parts.push(`${signed(r.hullRepair)} hull`);
  if (r.weaponId !== undefined || r.randomWeapon === true) parts.push('weapon');
  if (r.crewMember       === true)      parts.push('+crew');
  if (r.loseCrewMember   === true)      parts.push('-crew');
  if (r.crewDamage       !== undefined) parts.push(`-${r.crewDamage} crew HP`);
  if (r.systemDamage     !== undefined) parts.push('sys dmg');
  if (r.revealMap        === true)      parts.push('reveal map');
  if (r.delayRebels      !== undefined) parts.push('delay rebels');
  if (r.fleetAdvancement !== undefined) parts.push('fleet adv.');
  if (next !== '') parts.push(next); // the follow-up event comes after the reward
  return parts.join(', ');
}

/** A number with its sign: +2, -1, +0. */
function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}
