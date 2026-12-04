import { AssetLoader } from '../../utils/AssetLoader';
import { chamferedRect, drawPlate } from '../../engine/ui/SvgPlate';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, SPACE, baselineOffset, font, lineHeight } from '../../engine/ui/Theme';
import { drawCrewFigure, drawEventBanner, drawSystemIcon } from '../art/ArtSprites';
import { drawConfiguredShip } from '../art/ConfiguredShip';
import { EVENT_BANNER_H, eventBannerKind } from '../art/EventArt';
import { hullSpecOf } from '../art/HullStyle';
import { isBlueChoice, isChoiceAvailable } from '../logic/EventChoices';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { CrewRace } from '../data/CrewRace';
import type { EventChoice, EventTemplate } from '../data/EventTemplate';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { SystemType } from '../data/SystemType';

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

    // ── Modal height from banner + wrapped text + choices ───────────────────
    const hazardH       = event.hazard !== undefined ? 24 : 0;
    const bannerBlockH  = EVENT_BANNER_H + SPACE.md;
    const textBlockH    = renderer.countWrappedLines(event.text, TEXT_MAX_W, TEXT_FONT) * TEXT_LINE_H;
    const choicesBlockH = choices.length * (CHOICE_H + CHOICE_GAP);
    const modalH        = MODAL_PAD + hazardH + 44 + bannerBlockH + textBlockH + SPACE.lg + CHOICE_GAP + choicesBlockH + MODAL_PAD;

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
    oy += 10;

    // ── Atmospheric scene vignette (+ enemy ship preview if encounter) ──────
    const bxBanner = mx + MODAL_PAD;
    drawEventBanner(renderer, eventBannerKind(event), bxBanner, oy, TEXT_MAX_W, EVENT_BANNER_H);
    const enemyId = event.choices.find((c) => c.triggerCombatWithShipId !== undefined)?.triggerCombatWithShipId;
    if (enemyId !== undefined) {
      const tpl = AssetLoader.getJSON<ShipTemplate[]>('ships')?.find((s) => s.id === enemyId);
      if (tpl !== undefined) {
        const installedSet = new Set(tpl.systems.map((s) => s.type));
        drawConfiguredShip(renderer, {
          spec: hullSpecOf(tpl.id, 'ENEMY'),
          rooms: tpl.rooms.map((rm) => ({
            roomId: rm.roomId, x: rm.x, y: rm.y, width: rm.width, height: rm.height, system: rm.system,
            installedSystem: rm.system !== undefined && installedSet.has(rm.system) ? rm.system : undefined,
          })),
          weapons: tpl.startingWeapons,
        }, mx + MODAL_W / 2, oy + EVENT_BANNER_H / 2, 220, EVENT_BANNER_H - 16);
      }
    }
    renderer.drawRect(bxBanner, oy, TEXT_MAX_W, EVENT_BANNER_H, COLOR.divider, false);
    oy += EVENT_BANNER_H + SPACE.md + TEXT_LINE_H - baselineOffset('md') * 2;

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

      // Blue-option icon (system icon or crew portrait) on the left of the button.
      let textLeft = bx + SPACE.lg;
      const badge = choiceBadge(choice);
      if (badge?.kind === 'SYSTEM') {
        drawSystemIcon(renderer, badge.system, COLOR.ion, bx + SPACE.sm + 4, by + (CHOICE_H - 20) / 2, 20);
        textLeft = bx + SPACE.sm + 30;
      } else if (badge?.kind === 'CREW') {
        const ctx = renderer.getContext();
        const px = bx + SPACE.sm + 2, py = by + 8, ps = 28;
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, py, ps, ps);
        ctx.clip();
        drawCrewFigure(renderer, badge.race, 'PLAYER', 0, px + ps / 2, py + 48, 1.2);
        ctx.restore();
        textLeft = bx + SPACE.sm + 36;
      }

      renderer.drawText(
        choice.text, textLeft, by + CHOICE_H / 2 + baselineOffset('md'),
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

const KNOWN_SYSTEMS: readonly SystemType[] = [
  'SHIELDS', 'ENGINES', 'WEAPONS', 'OXYGEN', 'MEDBAY', 'PILOTING',
  'SENSORS', 'DOORS', 'CLOAKING', 'TELEPORTER', 'DRONE_CONTROL', 'HACKING',
];
const KNOWN_RACES: readonly CrewRace[] = [
  'HUMAN', 'ENGI', 'MANTIS', 'ROCKMAN', 'ZOLTAN', 'SLUG', 'LANIUS', 'CRYSTAL',
];

/** Extracts a system or crew-race icon badge from a blue-option choice requirement. */
function choiceBadge(
  choice: EventChoice,
): { readonly kind: 'SYSTEM'; readonly system: SystemType } | { readonly kind: 'CREW'; readonly race: CrewRace } | null {
  if (choice.requirement?.system !== undefined) return { kind: 'SYSTEM', system: choice.requirement.system.type };
  if (choice.requirement?.crewRace !== undefined) return { kind: 'CREW', race: choice.requirement.crewRace };
  if (choice.requirementId !== undefined) {
    const [kind, val] = choice.requirementId.split(':');
    if (kind === 'system') {
      const sys = KNOWN_SYSTEMS.find((s) => s === val);
      if (sys !== undefined) return { kind: 'SYSTEM', system: sys };
    }
    if (kind === 'crew') {
      const race = KNOWN_RACES.find((r) => r === val);
      if (race !== undefined) return { kind: 'CREW', race };
    }
  }
  return null;
}
