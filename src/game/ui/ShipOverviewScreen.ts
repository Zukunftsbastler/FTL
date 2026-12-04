import { AssetLoader } from '../../utils/AssetLoader';
import { Crew } from '../components/CrewComponent';
import { Reactor } from '../components/ReactorComponent';
import { System } from '../components/SystemComponent';
import { playerWeapons } from '../logic/PlayerWeapons';
import { MAX_WEAPONS, hasFreeWeaponSlot } from '../logic/ShipLoadout';
import { reactorUpgradeCost, systemUpgradeCost } from '../logic/ShipUpgrades';
import { findPlayerShip, ownedBy } from '../logic/ShipQueries';
import { buildLivePlayerShipPreview } from '../logic/PlayerShipPreview';
import { drawConfiguredShip, type ShipHoverPreview } from '../art/ConfiguredShip';
import {
  drawAugmentIcon, drawCrewFigure, drawSystemIcon, drawWeaponSprite,
} from '../art/ArtSprites';
import { weaponDisplayName } from '../systems/render/WeaponName';
import { UiAnchors } from '../resources/UiAnchors';
import { chamferedRect, drawPlate } from '../../engine/ui/SvgPlate';
import { COLOR, CONTROL, PANEL, SPACE, baselineOffset, font, healthColor, type ControlStyle } from '../../engine/ui/Theme';
import {
  PILL_GAP, PILL_H,
  drawButton, drawFooterButton, drawPanel, drawResourceTabsRight, drawScreenTitle, inside,
  type Rect,
} from './PanelWidgets';
import type { Entity } from '../../engine/Entity';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { WeaponTemplate } from '../data/WeaponTemplate';

const PAD   = SPACE.md;
const BTN_W = 74;
const BTN_H = 22;
const UPG_W = 66;
const LEVEL_W = 40;
const ROW_FONT  = font('sm');
const BOLD_FONT = font('sm', 'bold');
const HEAD_FONT = font('xs', 'bold');
const SUB_FONT  = font('xs');
const WEAPON_CARD_H = 42;
const CREW_CARD_H   = 46;

export type ShipOverviewAction =
  | { readonly kind: 'EQUIP';          readonly weaponId: string }
  | { readonly kind: 'UNEQUIP';        readonly weaponEntity: Entity }
  | { readonly kind: 'UPGRADE_SYSTEM'; readonly systemEntity: Entity }
  | { readonly kind: 'UPGRADE_REACTOR' }
  | { readonly kind: 'BACK' };

/**
 * Ship Overview: live visual ship bay on top (reflecting every equipped weapon, installed
 * system, hull add-on and crew member in real time), plus illustrated Systems, Weapons/Cargo
 * and Crew columns below.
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
      'Upgrade systems & reactor  ·  equip weapons onto your hull hardpoints');
    drawResourceTabsRight(r, [
      ['SCRAP', String(player.ship.scrap)], ['FUEL', String(player.ship.fuel)],
      ['MISSILE', String(player.ship.missiles)], ['DRONE', String(player.ship.droneParts)],
      ['HULL', `${Math.ceil(player.ship.currentHull)}/${player.ship.maxHull}`],
    ], width - 10, 14);

    // ── Layout: Live ship bay on top + 3 columns below ───────────────────────
    const BAY_Y = 74;
    const BAY_H = Math.max(150, Math.min(200, Math.round(height * 0.24)));
    const PY    = BAY_Y + BAY_H + 10;
    const PH    = height - PY - 64;

    const LP_X = 10;               const LP_W = 300;
    const CP_X = LP_X + LP_W + 8;  const CP_W = Math.max(360, Math.round((width - LP_W - 36) * 0.56));
    const RP_X = CP_X + CP_W + 8;  const RP_W = Math.max(200, width - RP_X - 10);

    // Pre-check cargo hover so hovering a cargo weapon previews it mounted on the ship!
    const equipped = playerWeapons(world);
    const cargo    = player.ship.cargoWeapons;
    const canEquip = hasFreeWeaponSlot(world);
    let hoverPreview: ShipHoverPreview | null = null;
    {
      let wy = PY + PANEL.headerHeight + SPACE.sm + 20 + (equipped.length === 0 ? 22 : equipped.length * (WEAPON_CARD_H + 6)) + 26;
      for (const wId of cargo) {
        if (canEquip && inside(mouse, { x: CP_X + PAD, y: wy, w: CP_W - PAD * 2, h: WEAPON_CARD_H })) {
          hoverPreview = { kind: 'WEAPON', weaponId: wId };
        }
        wy += WEAPON_CARD_H + 6;
      }
    }

    // ── Live Ship Bay ────────────────────────────────────────────────────────
    drawPanel(r, `${player.ship.name.toUpperCase()}  ·  LIVE CONFIGURATION`, LP_X, BAY_Y, width - 20, BAY_H);
    const preview = buildLivePlayerShipPreview(world, hoverPreview);
    if (preview !== null) {
      const innerY = BAY_Y + PANEL.headerHeight + 6;
      const innerH = BAY_H - PANEL.headerHeight - 12;
      const hasAugs = player.ship.augments.length > 0;
      const shipW = hasAugs ? width - 260 : width - 60;
      drawConfiguredShip(r, preview, LP_X + shipW / 2 + 10, innerY + innerH / 2, shipW - 30, innerH - 6);

      if (hasAugs) {
        const ax = LP_X + shipW + 10;
        r.drawLine(ax - 10, innerY, ax - 10, innerY + innerH, COLOR.divider, 1);
        r.drawText('AUGMENTS', ax, innerY + 14, HEAD_FONT, COLOR.textDim, 'left');
        player.ship.augments.slice(0, 3).forEach((augId, i) => {
          const ay = innerY + 22 + i * 36;
          drawAugmentIcon(r, augId, ax, ay, 28);
          r.drawText(augId.replace(/_/g, ' '), ax + 36, ay + 18, SUB_FONT, COLOR.text, 'left');
        });
      }
    }

    // ── Left: Systems with icons + reactor upgrade ───────────────────────────
    drawPanel(r, 'SYSTEMS', LP_X, PY, LP_W, PH);
    const scrap = player.ship.scrap;
    const upgradeAt = (y: number): Rect => ({ x: LP_X + LP_W - PAD - UPG_W, y: y + 1, w: UPG_W, h: BTN_H });
    const upgradeButton = (y: number, cost: number | null): boolean => {
      const button = upgradeAt(y);
      const ok = cost !== null && scrap >= cost;
      drawButton(r, cost === null ? 'MAX' : `+ ${cost}⚙`, button,
        ok ? (inside(mouse, button) ? CONTROL.selected : CONTROL.confirm) : CONTROL.disabled);
      return ok && clicked && inside(mouse, button);
    };
    const levelText = (text: string, y: number): void => {
      r.drawText(text, upgradeAt(y).x - SPACE.sm, y + PILL_H / 2 + baselineOffset('sm'), ROW_FONT, COLOR.textMuted, 'right');
    };
    let ly = PY + PANEL.headerHeight + SPACE.sm;
    for (const entity of ownedBy(world, player.entity, [System])) {
      const sys = world.get(entity, System);
      if (sys === undefined) continue;
      const rowW = LP_W - PAD * 2 - UPG_W - LEVEL_W - SPACE.sm;
      r.drawRect(LP_X + PAD, ly, rowW, PILL_H, COLOR.inset, true);
      r.drawRect(LP_X + PAD, ly, rowW, PILL_H, COLOR.divider, false);
      drawSystemIcon(r, sys.type, COLOR.accent, LP_X + PAD + 4, ly + 3, 18);
      r.drawText(sys.type.replace('_', ' '), LP_X + PAD + 26, ly + PILL_H / 2 + baselineOffset('xs'),
        font('xs', 'bold'), COLOR.text, 'left');
      levelText(`Lv ${sys.level}`, ly);
      if (upgradeButton(ly, systemUpgradeCost(sys))) action = { kind: 'UPGRADE_SYSTEM', systemEntity: entity };
      ly += PILL_H + PILL_GAP;
    }
    ly += 4;
    world.resource(UiAnchors)['reactor_upgrade'] = { x: LP_X + PAD, y: ly, w: LP_W - PAD * 2, h: PILL_H };
    const reactRowW = LP_W - PAD * 2 - UPG_W - LEVEL_W - SPACE.sm;
    r.drawRect(LP_X + PAD, ly, reactRowW, PILL_H, COLOR.inset, true);
    r.drawRect(LP_X + PAD, ly, reactRowW, PILL_H, COLOR.power, false);
    r.drawText('REACTOR', LP_X + PAD + 10, ly + PILL_H / 2 + baselineOffset('xs'), font('xs', 'bold'), COLOR.power, 'left');
    levelText(`${reactor.totalPower} ⚡`, ly);
    if (upgradeButton(ly, reactorUpgradeCost(reactor))) action = { kind: 'UPGRADE_REACTOR' };

    // ── Centre: Equipped weapons & cargo (illustrated weapon cards) ──────────
    drawPanel(r, 'WEAPONS & CARGO', CP_X, PY, CP_W, PH);
    const allWeapons = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
    let wy = PY + PANEL.headerHeight + SPACE.sm;

    r.drawText(`EQUIPPED ON HULL  (${equipped.length}/${MAX_WEAPONS})`, CP_X + PAD, wy + 12, HEAD_FONT, COLOR.textDim, 'left');
    wy += 20;
    if (equipped.length === 0) {
      r.drawText('(no weapons mounted)', CP_X + PAD, wy + 14, ROW_FONT, COLOR.textDim, 'left');
      wy += 22;
    }
    for (const { entity, weapon } of equipped) {
      if (wy + WEAPON_CARD_H > PY + PH - 6) break;
      const btn = this.drawWeaponCard(CP_X + PAD, wy, CP_W - PAD * 2, weapon.templateId, 'UNEQUIP', CONTROL.danger, mouse, allWeapons, true);
      if (clicked && inside(mouse, btn)) action = { kind: 'UNEQUIP', weaponEntity: entity };
      wy += WEAPON_CARD_H + 6;
    }

    wy += 6;
    r.drawText(`CARGO HOLD  (${cargo.length})`, CP_X + PAD, wy + 12, HEAD_FONT, COLOR.textDim, 'left');
    wy += 20;
    if (cargo.length === 0) {
      r.drawText('(empty — buy weapons at Stores or collect combat loot)', CP_X + PAD, wy + 14, SUB_FONT, COLOR.textDim, 'left');
    }
    cargo.forEach((weaponId, i) => {
      if (wy + WEAPON_CARD_H > PY + PH - 6) return;
      if (i === 0) {
        world.resource(UiAnchors)['cargo_weapon_first'] = { x: CP_X + PAD, y: wy, w: CP_W - PAD * 2, h: WEAPON_CARD_H };
      }
      const style = canEquip ? CONTROL.confirm : CONTROL.disabled;
      const btn = this.drawWeaponCard(CP_X + PAD, wy, CP_W - PAD * 2, weaponId, 'EQUIP', style, mouse, allWeapons, false);
      if (canEquip && clicked && inside(mouse, btn)) action = { kind: 'EQUIP', weaponId };
      wy += WEAPON_CARD_H + 6;
    });

    // ── Right: Crew cards with SVG portraits ─────────────────────────────────
    if (RP_X + RP_W <= width) {
      drawPanel(r, 'CREW', RP_X, PY, RP_W, PH);
      let cy = PY + PANEL.headerHeight + SPACE.sm;
      const crewEntities = ownedBy(world, player.entity, [Crew]);
      const ctx = r.getContext();
      for (const entity of crewEntities) {
        const crew = world.get(entity, Crew);
        if (crew === undefined) continue;
        if (cy + CREW_CARD_H > PY + PH - 6) break;

        const cw = RP_W - PAD * 2;
        drawPlate(ctx, chamferedRect(RP_X + PAD, cy, cw, CREW_CARD_H, { tl: 6, br: 6 }), {
          radius: 2, border: COLOR.divider, borderWidth: 1, fillTop: COLOR.inset, fillBottom: COLOR.inset, shadow: false,
        });

        // Clipped SVG crew portrait (head & shoulders, same style as Combat Roster).
        const pSize = 34;
        const px = RP_X + PAD + 6;
        const py = cy + Math.round((CREW_CARD_H - pSize) / 2);
        r.drawRect(px, py, pSize, pSize, COLOR.panelBottom, true);
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, py, pSize, pSize);
        ctx.clip();
        drawCrewFigure(r, crew.race, 'PLAYER', 0, px + pSize / 2, py + 56, 1.45);
        ctx.restore();
        r.drawRect(px, py, pSize, pSize, COLOR.divider, false);

        const tx = px + pSize + 10;
        r.drawText(crew.name, tx, cy + 18, BOLD_FONT, COLOR.text, 'left');
        r.drawText(`${crew.race} · ${crew.crewClass}`, RP_X + PAD + cw - 8, cy + 18, SUB_FONT, COLOR.textMuted, 'right');

        const barW = RP_X + PAD + cw - 8 - tx;
        const frac = Math.max(0, Math.min(1, crew.health / Math.max(crew.maxHealth, 1)));
        r.drawRect(tx, cy + 31, barW, 5, COLOR.powerEmpty, true);
        if (frac > 0) r.drawRect(tx, cy + 31, Math.round(barW * frac), 5, healthColor(frac), true);

        cy += CREW_CARD_H + 6;
      }
      if (crewEntities.length === 0) r.drawText('(no crew)', RP_X + PAD, PY + 52, ROW_FONT, COLOR.textDim, 'left');
    }

    const back = drawFooterButton(r, '← Back to Map', mouse);
    if (clicked && inside(mouse, back)) action = { kind: 'BACK' };
    return action;
  }

  private drawWeaponCard(
    x: number, y: number, w: number, weaponId: string, btnLabel: string,
    btnStyle: ControlStyle, mouse: { x: number; y: number },
    allWeapons: readonly WeaponTemplate[], mounted: boolean,
  ): Rect {
    const r = this.renderer;
    const ctx = r.getContext();
    const hovered = inside(mouse, { x, y, w, h: WEAPON_CARD_H });

    drawPlate(ctx, chamferedRect(x, y, w, WEAPON_CARD_H, { tl: 6, br: 6 }), {
      radius: 2,
      border: hovered ? COLOR.accent : mounted ? COLOR.border : COLOR.divider,
      borderWidth: 1,
      fillTop: hovered ? COLOR.insetHover : COLOR.inset,
      fillBottom: COLOR.inset,
      shadow: false,
    });

    const sw = 44, sh = 22;
    const sx = x + 8, sy = y + Math.round((WEAPON_CARD_H - sh) / 2);
    r.drawRect(sx - 2, sy - 2, sw + 4, sh + 4, COLOR.panelBottom, true);
    drawWeaponSprite(r, weaponId, mounted ? 'lit' : 'off', sx, sy, sw, sh);

    const btn: Rect = { x: x + w - 8 - BTN_W, y: y + Math.round((WEAPON_CARD_H - BTN_H) / 2), w: BTN_W, h: BTN_H };
    drawButton(r, btnLabel, btn, btnStyle);

    const tx = sx + sw + 10;
    const maxTextW = Math.max(20, btn.x - tx - 6);
    const tpl = allWeapons.find((t) => t.id === weaponId);
    ctx.save();
    ctx.beginPath();
    ctx.rect(tx, y + 2, maxTextW, WEAPON_CARD_H - 4);
    ctx.clip();
    r.drawText(weaponDisplayName(weaponId), tx, y + 17, BOLD_FONT, COLOR.text, 'left');
    if (tpl !== undefined) {
      const dmg = tpl.damage.ion > 0 ? `${tpl.damage.ion} ION` : `${tpl.projectiles}×${tpl.damage.hull} DMG`;
      r.drawText(`${tpl.powerCost}⚡ · ${dmg} · ${tpl.cooldown}s`, tx, y + 33, SUB_FONT, COLOR.textMuted, 'left');
    }
    ctx.restore();
    return btn;
  }
}
