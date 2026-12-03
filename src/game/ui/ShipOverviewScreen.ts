import { Crew } from '../components/CrewComponent';
import { Reactor } from '../components/ReactorComponent';
import { System } from '../components/SystemComponent';
import { playerWeapons } from '../logic/PlayerWeapons';
import { MAX_WEAPONS, hasFreeWeaponSlot } from '../logic/ShipLoadout';
import { reactorUpgradeCost, systemUpgradeCost } from '../logic/ShipUpgrades';
import { findPlayerShip, ownedBy } from '../logic/ShipQueries';
import { weaponDisplayName } from '../systems/render/WeaponName';
import { UiAnchors } from '../resources/UiAnchors';
import { COLOR, CONTROL, PANEL, SPACE, baselineOffset, font } from '../../engine/ui/Theme';
import {
  PILL_GAP, PILL_H,
  drawButton, drawFooterButton, drawPanel, drawPill, drawResourceTabsRight, drawScreenTitle, inside,
  type Rect,
} from './PanelWidgets';
import type { Entity } from '../../engine/Entity';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

const PAD   = SPACE.md + 2;
const BTN_W = 78;
const BTN_H = 22;
const UPG_W = 64;
/** Width kept for the "Lv 8" text between a system pill and its upgrade button. */
const LEVEL_W = 40;
const ROW_FONT  = font('sm');
const HEAD_FONT = font('xs', 'bold');

export type ShipOverviewAction =
  | { readonly kind: 'EQUIP';   readonly weaponId: string }
  | { readonly kind: 'UNEQUIP'; readonly weaponEntity: Entity }
  | { readonly kind: 'UPGRADE_SYSTEM'; readonly systemEntity: Entity }
  | { readonly kind: 'UPGRADE_REACTOR' }
  | { readonly kind: 'BACK' };

/**
 * Ship Overview (from the SHIP button on the star map): system and reactor upgrades, equipped
 * weapons, cargo and crew. Returns UPGRADE_SYSTEM / UPGRADE_REACTOR / EQUIP / UNEQUIP / BACK.
 */
export class ShipOverviewScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  /** The map backdrop is drawn by the scene first. */
  draw(world: IWorld): ShipOverviewAction | null {
    const r = this.renderer;
    const { width, height } = r.getCanvasSize();
    const player  = findPlayerShip(world);
    const reactor = player === null ? undefined : world.get(player.entity, Reactor);
    if (player === null || reactor === undefined) return { kind: 'BACK' };

    const mouse   = this.input.getMousePosition();
    const clicked = this.input.isMouseJustPressed(0);
    let action: ShipOverviewAction | null = null;

    drawScreenTitle(r, 'SHIP OVERVIEW',
      'Spend scrap on system levels and reactor power  ·  equip weapons from cargo');
    drawResourceTabsRight(r, [['SCRAP', String(player.ship.scrap)]], width - 10, 14);

    const PY = 76;
    const PH = height - PY - 64;
    const LP_X = 10;               const LP_W = 260;
    const CP_X = LP_X + LP_W + 8;  const CP_W = 290;
    const RP_X = CP_X + CP_W + 8;  const RP_W = Math.max(180, width - RP_X - 10);

    // ── Left: system levels + reactor, each with its upgrade price ───────────
    drawPanel(r, 'SYSTEMS', LP_X, PY, LP_W, PH);
    const scrap    = player.ship.scrap;
    const upgradeAt = (y: number): Rect => ({ x: LP_X + LP_W - PAD - UPG_W, y: y + 1, w: UPG_W, h: BTN_H });
    const upgradeButton = (y: number, cost: number | null): boolean => {
      const button = upgradeAt(y);
      const ok = cost !== null && scrap >= cost;
      drawButton(r, cost === null ? 'MAX' : `+ ${cost}⚙`, button, ok ? CONTROL.confirm : CONTROL.disabled);
      return ok && clicked && inside(mouse, button);
    };
    const levelText = (text: string, y: number): void => {
      r.drawText(text, upgradeAt(y).x - SPACE.sm, y + PILL_H / 2 + baselineOffset('sm'), ROW_FONT, COLOR.textMuted, 'right');
    };
    let ly = PY + PANEL.headerHeight + SPACE.sm;
    for (const entity of ownedBy(world, player.entity, [System])) {
      const sys = world.get(entity, System);
      if (sys === undefined) continue;
      drawPill(r, sys.type, LP_X + PAD, ly, LP_W - PAD * 2 - UPG_W - LEVEL_W - SPACE.sm);
      levelText(`Lv ${sys.level}`, ly);
      if (upgradeButton(ly, systemUpgradeCost(sys))) action = { kind: 'UPGRADE_SYSTEM', systemEntity: entity };
      ly += PILL_H + PILL_GAP;
    }
    ly += 4;
    world.resource(UiAnchors)['reactor_upgrade'] = { x: LP_X + PAD, y: ly, w: LP_W - PAD * 2, h: PILL_H };
    drawPill(r, 'REACTOR', LP_X + PAD, ly, LP_W - PAD * 2 - UPG_W - LEVEL_W - SPACE.sm);
    levelText(`${reactor.totalPower} ⚡`, ly);
    if (upgradeButton(ly, reactorUpgradeCost(reactor))) action = { kind: 'UPGRADE_REACTOR' };

    // ── Centre: equipped weapons and cargo ───────────────────────────────────
    drawPanel(r, 'WEAPONS', CP_X, PY, CP_W, PH);
    const equipped = playerWeapons(world);
    const nameMaxW = CP_W - PAD * 2 - BTN_W - 6;
    const buttonAt = (y: number): Rect => ({ x: CP_X + CP_W - PAD - BTN_W, y: y + 1, w: BTN_W, h: BTN_H });
    let wy = PY + PANEL.headerHeight + SPACE.sm;

    r.drawText(`EQUIPPED  (${equipped.length}/${MAX_WEAPONS})`, CP_X + PAD, wy + 12, HEAD_FONT, COLOR.textDim, 'left');
    wy += 22;
    if (equipped.length === 0) {
      r.drawText('(none)', CP_X + PAD, wy + 12, ROW_FONT, COLOR.textDim, 'left');
      wy += 22;
    }
    for (const { entity, weapon } of equipped) {
      drawPill(r, weaponDisplayName(weapon.templateId), CP_X + PAD, wy, nameMaxW);
      const button = buttonAt(wy);
      drawButton(r, 'UNEQUIP', button, CONTROL.danger);
      if (clicked && inside(mouse, button)) action = { kind: 'UNEQUIP', weaponEntity: entity };
      wy += PILL_H + PILL_GAP;
    }

    wy += 6;
    r.drawText('CARGO', CP_X + PAD, wy + 12, HEAD_FONT, COLOR.textDim, 'left');
    wy += 22;
    const cargo   = player.ship.cargoWeapons;
    const canEquip = hasFreeWeaponSlot(world);
    if (cargo.length === 0) r.drawText('(empty)', CP_X + PAD, wy + 12, ROW_FONT, COLOR.textDim, 'left');
    cargo.forEach((weaponId, i) => {
      if (i === 0) {
        // Tutorial spotlight target.
        world.resource(UiAnchors)['cargo_weapon_first'] = { x: CP_X + PAD, y: wy, w: CP_W - PAD * 2, h: PILL_H };
      }
      drawPill(r, weaponDisplayName(weaponId), CP_X + PAD, wy, nameMaxW);
      const button = buttonAt(wy);
      drawButton(r, 'EQUIP', button, canEquip ? CONTROL.confirm : CONTROL.disabled);
      if (canEquip && clicked && inside(mouse, button)) action = { kind: 'EQUIP', weaponId };
      wy += PILL_H + PILL_GAP;
    });

    // ── Right: crew ──────────────────────────────────────────────────────────
    if (RP_X + RP_W <= width) {
      drawPanel(r, 'CREW', RP_X, PY, RP_W, PH);
      let cy = PY + PANEL.headerHeight + SPACE.sm;
      const crewEntities = ownedBy(world, player.entity, [Crew]);
      for (const entity of crewEntities) {
        const crew = world.get(entity, Crew);
        if (crew === undefined) continue;
        drawPill(r, `${crew.name}  (${crew.race})`, RP_X + PAD, cy, RP_W - PAD * 2);
        cy += PILL_H + 3;
        const barW = RP_W - PAD * 2;
        r.drawRect(RP_X + PAD, cy, barW, 4, COLOR.powerEmpty, true);
        r.drawRect(RP_X + PAD, cy, Math.round(barW * Math.max(0, crew.health) / Math.max(crew.maxHealth, 1)), 4, COLOR.hull, true);
        cy += 4 + PILL_GAP + 4;
      }
      if (crewEntities.length === 0) r.drawText('(no crew)', RP_X + PAD, PY + 52, ROW_FONT, COLOR.textDim, 'left');
    }

    const back = drawFooterButton(r, '← Back to Map', mouse);
    if (clicked && inside(mouse, back)) action = { kind: 'BACK' };
    return action;
  }
}
