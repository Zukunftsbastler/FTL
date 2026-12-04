import { AssetLoader } from '../../utils/AssetLoader';
import { Crew } from '../components/CrewComponent';
import { System } from '../components/SystemComponent';
import {
  augmentSellPrice, droneSellPrice, MAX_CREW, purchaseBlock, weaponSellPrice,
} from '../logic/StorePurchase';
import { playerWeapons } from '../logic/PlayerWeapons';
import { crewFaction, findPlayerShip, ownedBy } from '../logic/ShipQueries';
import { buildLivePlayerShipPreview } from '../logic/PlayerShipPreview';
import { drawConfiguredShip, type ShipHoverPreview } from '../art/ConfiguredShip';
import {
  drawAugmentIcon, drawCrewFigure, drawDrone, drawResourcePack, drawSystemModule, drawWeaponSprite,
} from '../art/ArtSprites';
import { chamferedRect, drawPlate } from '../../engine/ui/SvgPlate';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, PANEL, SPACE, baselineOffset, font } from '../../engine/ui/Theme';
import {
  drawButton, drawFooterButton, drawPanel, drawResourceTabsRight, drawScreenTitle, inside,
  type Rect,
} from './PanelWidgets';
import type { Entity } from '../../engine/Entity';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { AugmentTemplate } from '../data/AugmentTemplate';
import type { DroneTemplate } from '../data/DroneTemplate';
import type { StoreInventory, StoreItem } from '../data/StoreInventory';
import type { SystemType } from '../data/SystemType';
import type { WeaponTemplate } from '../data/WeaponTemplate';

const PAD        = SPACE.md;
const PRICE_FONT = font('sm', 'semibold');
const TITLE_FONT = font('sm', 'bold');
const SUB_FONT   = font('xs');
const BADGE_FONT = font('xs', 'bold');

const RES_CARD_H  = 54;
const GEAR_CARD_H = 58;
const CARD_GAP    = SPACE.xs + 2;

const SYSTEM_BLURB: Partial<Record<SystemType, string>> = {
  CLOAKING:      '+60% evasion, freezes enemy charge',
  TELEPORTER:    'Beam crew onto enemy vessels',
  DRONE_CONTROL: 'Deploy combat & repair drones',
  MEDBAY:        'Heals crew standing inside',
  SHIELDS:       'Projects rechargeable shield layers',
  SENSORS:       'Reveals enemy interiors & crew',
  DOORS:         'Reinforces & locks bulkheads',
  HACKING:       'Disrupts enemy systems (1 drone part)',
};

export type StoreAction =
  | { readonly kind: 'BUY'; readonly itemId: string }
  | { readonly kind: 'SELL_CARGO_WEAPON'; readonly index: number }
  | { readonly kind: 'SELL_EQUIPPED_WEAPON'; readonly weaponEntity: Entity }
  | { readonly kind: 'SELL_DRONE'; readonly index: number }
  | { readonly kind: 'SELL_AUGMENT'; readonly index: number }
  | { readonly kind: 'LEAVE' };

/**
 * Visual Store screen: live ship bay at top (with hover installation preview) and BUY / SELL
 * tabs below covering Resources, Weapons, Drones, Systems, Augments, and Crew hiring.
 */
export class StoreScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;
  private mode: 'BUY' | 'SELL' = 'BUY';

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  /** The map backdrop is drawn by the scene first. */
  draw(world: IWorld, inventory: StoreInventory): StoreAction | null {
    const r = this.renderer;
    const { width, height } = r.getCanvasSize();
    const player = findPlayerShip(world);
    const ship   = player?.ship;
    if (ship === undefined) return { kind: 'LEAVE' };

    const mouse   = this.input.getMousePosition();
    const clicked = this.input.isMouseJustPressed(0);
    let action: StoreAction | null = null;

    drawScreenTitle(r, 'STORE');

    // BUY / SELL mode tabs right beside the title
    const buyTab: Rect  = { x: 168, y: 14, w: 78, h: 30 };
    const sellTab: Rect = { x: 252, y: 14, w: 112, h: 30 };
    drawButton(r, 'BUY', buyTab, this.mode === 'BUY' ? CONTROL.selected : inside(mouse, buyTab) ? CONTROL.hover : CONTROL.idle);
    drawButton(r, 'SELL (50%)', sellTab, this.mode === 'SELL' ? CONTROL.selected : inside(mouse, sellTab) ? CONTROL.hover : CONTROL.idle);
    if (clicked && inside(mouse, buyTab))  this.mode = 'BUY';
    if (clicked && inside(mouse, sellTab)) this.mode = 'SELL';

    drawResourceTabsRight(r, [
      ['SCRAP', String(ship.scrap)], ['FUEL', String(ship.fuel)],
      ['MISSILE', String(ship.missiles)], ['DRONE', String(ship.droneParts)],
      ['HULL', `${Math.ceil(ship.currentHull)}/${ship.maxHull}`],
    ], width - 10, 14);

    // ── Layout: upper live ship preview bay + lower 3-column shop floor ──────
    const BAY_Y = 64;
    const BAY_H = Math.max(138, Math.min(182, Math.round(height * 0.22)));
    const PY    = BAY_Y + BAY_H + 10;
    const PH    = height - PY - 62;

    const resources   = inventory.items.filter((it) => it.category === 'RESOURCE');
    const gearOffers  = inventory.items.filter((it) => it.category === 'WEAPON' || it.category === 'DRONE');
    const rightOffers = inventory.items.filter((it) => it.category === 'SYSTEM' || it.category === 'AUGMENT' || it.category === 'CREW');

    const LP_X = 10;
    const LP_W = this.mode === 'BUY' ? 324 : Math.round((width - 36) / 3);
    const remW = width - LP_X - LP_W - 26;
    const CP_W = this.mode === 'BUY' ? Math.round(remW * 0.50) : LP_W;
    const CP_X = LP_X + LP_W + 8;
    const RP_W = Math.max(220, width - CP_X - CP_W - 18);
    const RP_X = CP_X + CP_W + 8;

    // Detect hover across BUY cards so the live ship bay previews installations & hull repairs.
    let hoverPreview: ShipHoverPreview | null = null;
    let hoverHealAmount = 0;
    if (this.mode === 'BUY') {
      const detectHover = (items: StoreItem[], x: number, w: number, cardH: number): void => {
        const effH = items.length > 0 ? Math.min(cardH, Math.max(44, Math.floor((PH - PANEL.headerHeight - 16 - (items.length - 1) * CARD_GAP) / items.length))) : cardH;
        let y = PY + PANEL.headerHeight + SPACE.sm;
        for (const item of items) {
          if (!item.sold && inside(mouse, { x: x + PAD, y, w: w - PAD * 2, h: effH })) {
            if (item.category === 'WEAPON' && item.weaponId !== undefined) {
              hoverPreview = { kind: 'WEAPON', weaponId: item.weaponId };
            } else if (item.category === 'SYSTEM' && item.systemType !== undefined) {
              hoverPreview = { kind: 'SYSTEM', systemType: item.systemType };
            } else if (item.category === 'AUGMENT' && item.augmentId !== undefined) {
              hoverPreview = { kind: 'AUGMENT', augmentId: item.augmentId };
            } else if (item.category === 'RESOURCE' && item.resourceType === 'hull') {
              hoverHealAmount = item.resourceAmount ?? 0;
            }
          }
          y += effH + CARD_GAP;
        }
      };
      detectHover(resources, LP_X, LP_W, RES_CARD_H);
      detectHover(gearOffers, CP_X, CP_W, GEAR_CARD_H);
      detectHover(rightOffers, RP_X, RP_W, GEAR_CARD_H);
    }

    // ── Live Ship Bay ────────────────────────────────────────────────────────
    const bayTitle = this.mode === 'SELL'
      ? 'SELL SURPLUS GEAR FOR 50% SCRAP VALUE'
      : hoverHealAmount > 0
        ? 'YOUR SHIP  ·  HULL REPAIR PREVIEW'
      : hoverPreview !== null
        ? 'YOUR SHIP  ·  INSTALLATION PREVIEW'
        : 'YOUR SHIP  ·  LIVE STATUS & INSTALLATION PREVIEW';
    drawPanel(r, bayTitle, LP_X, BAY_Y, width - 20, BAY_H);
    const shipSpec = buildLivePlayerShipPreview(world, hoverPreview);
    if (shipSpec !== null && player !== null) {
      const innerY = BAY_Y + PANEL.headerHeight + 6;
      const innerH = BAY_H - PANEL.headerHeight - 12;
      const infoW  = 312;
      const shipAreaW = width - infoW - 36;
      drawConfiguredShip(r, shipSpec, LP_X + shipAreaW / 2 + 10, innerY + innerH / 2, shipAreaW - 40, innerH - 8);

      const infoX = LP_X + shipAreaW + 14;
      r.drawLine(infoX - 10, innerY, infoX - 10, innerY + innerH, COLOR.divider, 1);

      // 1. Live Hull Integrity Bar + Hover Repair Preview
      const curHull = Math.ceil(ship.currentHull);
      const maxHull = Math.max(1, ship.maxHull);
      const missing = Math.max(0, maxHull - curHull);
      const hullFrac = Math.max(0, Math.min(1, curHull / maxHull));
      const hullCol = hullFrac <= 0.35 ? COLOR.danger : hullFrac <= 0.65 ? COLOR.warning : COLOR.positive;
      const healPreview = Math.min(missing, hoverHealAmount);
      const hullStatus = healPreview > 0
        ? `HULL ${curHull}/${maxHull} → ${curHull + healPreview}/${maxHull} (+${healPreview})`
        : missing === 0
          ? `HULL ${curHull}/${maxHull} (FULL)`
          : `HULL ${curHull}/${maxHull} (-${missing} DMG)`;
      r.drawText(hullStatus, infoX, innerY + 11, BADGE_FONT, healPreview > 0 ? COLOR.positive : hullCol, 'left');

      const barW = infoW - 14;
      const barY = innerY + 16;
      const barH = 10;
      r.drawRect(infoX, barY, barW, barH, COLOR.panelBottom, true);
      if (hullFrac > 0) r.drawRect(infoX, barY, Math.round(barW * hullFrac), barH, hullCol, true);
      if (healPreview > 0) {
        const startX = infoX + Math.round(barW * hullFrac);
        const addW   = Math.round(barW * (healPreview / maxHull));
        r.drawRect(startX, barY, Math.max(2, addW), barH, COLOR.accent, true);
      }
      r.drawRect(infoX, barY, barW, barH, COLOR.border, false);

      // 2. Live Consumables & Crew Stock Readout
      const livingCrew = ownedBy(world, player.entity, [Crew]).filter((e) => crewFaction(world, e) === 'PLAYER').length;
      const stockY = innerY + 41;
      const stockItems: Array<{ label: string; color: string }> = [
        { label: `FUEL ${ship.fuel}`, color: ship.fuel <= 5 ? COLOR.danger : ship.fuel <= 8 ? COLOR.warning : COLOR.text },
        { label: `MSL ${ship.missiles}`, color: ship.missiles <= 2 ? COLOR.warning : COLOR.text },
        { label: `DRN ${ship.droneParts}`, color: COLOR.text },
        { label: `CREW ${livingCrew}/${MAX_CREW}`, color: livingCrew <= 2 ? COLOR.warning : COLOR.text },
      ];
      let sx = infoX;
      for (const st of stockItems) {
        r.drawText(st.label, sx, stockY, BADGE_FONT, st.color, 'left');
        sx += r.measureText(st.label, BADGE_FONT) + 14;
      }

      // 3. Equipped Weapons & Augments
      r.drawText(`WEAPONS (${shipSpec.weapons.length}/4) · DRONES (${ship.droneSchematics?.length ?? 0}/3)`,
        infoX, innerY + 59, BADGE_FONT, COLOR.textDim, 'left');
      shipSpec.weapons.forEach((wId, i) => {
        drawWeaponSprite(r, wId, 'lit', infoX + i * 50, innerY + 65, 42, 20);
      });
      if (ship.augments.length > 0 && innerH >= 106) {
        r.drawText(`AUGMENTS (${ship.augments.length}/3)`, infoX, innerY + 99, BADGE_FONT, COLOR.textDim, 'left');
        ship.augments.slice(0, 3).forEach((augId, i) => {
          drawAugmentIcon(r, augId, infoX + 108 + i * 28, innerY + 85, 22);
        });
      }
    }

    const allWeapons  = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
    const allAugments = AssetLoader.getJSON<AugmentTemplate[]>('augments') ?? [];
    const allDrones   = AssetLoader.getJSON<DroneTemplate[]>('drones') ?? [];

    if (this.mode === 'BUY') {
      const drawColumn = (title: string, items: StoreItem[], x: number, w: number, cardH: number): void => {
        drawPanel(r, title, x, PY, w, PH);
        const effH = items.length > 0 ? Math.min(cardH, Math.max(44, Math.floor((PH - PANEL.headerHeight - 16 - (items.length - 1) * CARD_GAP) / items.length))) : cardH;
        let y = PY + PANEL.headerHeight + SPACE.sm;
        for (const item of items) {
          if (y + effH > PY + PH - 4) break;
          if (this.itemCard(world, item, x + PAD, y, w - PAD * 2, effH, mouse, allWeapons, allAugments, allDrones) && clicked) {
            action = { kind: 'BUY', itemId: item.id };
          }
          y += effH + CARD_GAP;
        }
      };

      drawColumn('RESOURCES', resources, LP_X, LP_W, RES_CARD_H);
      drawColumn('WEAPONS & DRONES', gearOffers, CP_X, CP_W, GEAR_CARD_H);
      drawColumn('SYSTEMS, AUGMENTS & CREW', rightOffers, RP_X, RP_W, GEAR_CARD_H);
    } else {
      const sellAction = this.drawSellFloor(world, LP_X, LP_W, CP_X, CP_W, RP_X, RP_W, PY, PH, mouse, clicked, allWeapons, allDrones, allAugments);
      if (sellAction !== null) action = sellAction;
    }

    const leave = drawFooterButton(r, '← Leave Store', mouse);
    if (clicked && inside(mouse, leave)) action = { kind: 'LEAVE' };
    return action;
  }

  private drawSellFloor(
    world: IWorld,
    lx: number, lw: number, cx: number, cw: number, rx: number, rw: number, py: number, ph: number,
    mouse: { x: number; y: number }, clicked: boolean,
    allWeapons: readonly WeaponTemplate[], allDrones: readonly DroneTemplate[], allAugments: readonly AugmentTemplate[],
  ): StoreAction | null {
    const r = this.renderer;
    const ship = findPlayerShip(world)?.ship;
    if (ship === undefined) return null;
    let action: StoreAction | null = null;

    // Column 1: Cargo & Equipped Weapons
    drawPanel(r, 'SELL WEAPONS', lx, py, lw, ph);
    let wy = py + PANEL.headerHeight + SPACE.sm;
    ship.cargoWeapons.forEach((wId, idx) => {
      if (wy + 48 > py + ph - 4) return;
      const name = allWeapons.find((w) => w.id === wId)?.name ?? wId;
      if (this.sellCard(lx + PAD, wy, lw - PAD * 2, 46, name, 'CARGO', weaponSellPrice(wId), mouse,
        (ax, ay) => drawWeaponSprite(r, wId, 'lit', ax, ay + 6, 40, 20)) && clicked) {
        action = { kind: 'SELL_CARGO_WEAPON', index: idx };
      }
      wy += 52;
    });
    for (const pw of playerWeapons(world)) {
      if (wy + 48 > py + ph - 4) break;
      const name = allWeapons.find((w) => w.id === pw.weapon.templateId)?.name ?? pw.weapon.templateId;
      if (this.sellCard(lx + PAD, wy, lw - PAD * 2, 46, name, 'EQUIPPED', weaponSellPrice(pw.weapon.templateId), mouse,
        (ax, ay) => drawWeaponSprite(r, pw.weapon.templateId, 'lit', ax, ay + 6, 40, 20)) && clicked) {
        action = { kind: 'SELL_EQUIPPED_WEAPON', weaponEntity: pw.entity };
      }
      wy += 52;
    }

    // Column 2: Drone Schematics
    drawPanel(r, 'SELL DRONE SCHEMATICS', cx, py, cw, ph);
    let dy = py + PANEL.headerHeight + SPACE.sm;
    const schematics = ship.droneSchematics ?? [];
    if (schematics.length === 0) {
      r.drawText('No drone schematics installed.', cx + PAD, dy + 16, SUB_FONT, COLOR.textDim, 'left');
    } else {
      schematics.forEach((dId, idx) => {
        if (dy + 48 > py + ph - 4) return;
        const tpl = allDrones.find((d) => d.id === dId);
        const mark: 1 | 2 = dId.endsWith('_2') ? 2 : 1;
        if (this.sellCard(cx + PAD, dy, cw - PAD * 2, 46, tpl?.name ?? dId, 'DRONE', droneSellPrice(dId), mouse,
          (ax, ay) => drawDrone(r, tpl?.type ?? 'EXTERNAL_COMBAT', 'PLAYER', ax + 18, ay + 16, 0, mark)) && clicked) {
          action = { kind: 'SELL_DRONE', index: idx };
        }
        dy += 52;
      });
    }

    // Column 3: Augments
    drawPanel(r, 'SELL AUGMENTS', rx, py, rw, ph);
    let ay = py + PANEL.headerHeight + SPACE.sm;
    if (ship.augments.length === 0) {
      r.drawText('No augments installed.', rx + PAD, ay + 16, SUB_FONT, COLOR.textDim, 'left');
    } else {
      ship.augments.forEach((augId, idx) => {
        if (ay + 48 > py + ph - 4) return;
        const name = allAugments.find((a) => a.id === augId)?.name ?? augId;
        if (this.sellCard(rx + PAD, ay, rw - PAD * 2, 46, name, 'AUGMENT', augmentSellPrice(augId), mouse,
          (ix, iy) => drawAugmentIcon(r, augId, ix + 4, iy + 2, 28)) && clicked) {
          action = { kind: 'SELL_AUGMENT', index: idx };
        }
        ay += 52;
      });
    }
    return action;
  }

  private sellCard(
    x: number, y: number, w: number, h: number, label: string, tag: string, refund: number,
    mouse: { x: number; y: number }, drawIcon: (ax: number, ay: number) => void,
  ): boolean {
    const r = this.renderer;
    const ctx = r.getContext();
    const hovered = inside(mouse, { x, y, w, h });
    drawPlate(ctx, chamferedRect(x, y, w, h, { tl: 6, br: 6 }), {
      radius: 2, border: hovered ? COLOR.warning : COLOR.border, borderWidth: 1,
      fillTop: hovered ? COLOR.insetHover : COLOR.inset, fillBottom: COLOR.inset, shadow: false,
    });
    drawIcon(x + 8, y + 7);
    const btn: Rect = { x: x + w - 82, y: y + Math.round((h - 24) / 2), w: 74, h: 24 };
    drawButton(r, `SELL +${refund}⚙`, btn, inside(mouse, btn) ? CONTROL.selected : CONTROL.danger);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 54, y + 2, Math.max(20, btn.x - (x + 60)), h - 4);
    ctx.clip();
    r.drawText(label, x + 54, y + 18, TITLE_FONT, COLOR.text, 'left');
    r.drawText(tag, x + 54, y + 34, SUB_FONT, COLOR.textMuted, 'left');
    ctx.restore();
    return inside(mouse, btn);
  }

  /** Draws one illustrated BUY product card. Returns true if mouse is over its active BUY button. */
  private itemCard(
    world: IWorld, item: StoreItem, x: number, y: number, w: number, h: number,
    mouse: { x: number; y: number }, allWeapons: readonly WeaponTemplate[],
    allAugments: readonly AugmentTemplate[], allDrones: readonly DroneTemplate[],
  ): boolean {
    const r = this.renderer;
    const ctx = r.getContext();
    const hovered = !item.sold && inside(mouse, { x, y, w, h });
    const block   = purchaseBlock(world, item);

    drawPlate(ctx, chamferedRect(x, y, w, h, { tl: 6, br: 6 }), {
      radius: 2,
      border: item.sold ? COLOR.divider : hovered ? COLOR.accent : COLOR.border,
      borderWidth: 1,
      fillTop: hovered ? COLOR.insetHover : COLOR.inset,
      fillBottom: COLOR.inset,
      shadow: false,
    });

    const isWeapon = item.category === 'WEAPON' && item.weaponId !== undefined;
    const artW = isWeapon ? 52 : 34;
    const artH = isWeapon ? 26 : 34;
    const artX = x + 8;
    const artY = y + Math.round((h - artH) / 2);

    r.drawRect(artX - 2, artY - 2, artW + 4, artH + 4, COLOR.panelBottom, true);
    r.drawRect(artX - 2, artY - 2, artW + 4, artH + 4, COLOR.divider, false);

    if (item.category === 'RESOURCE' && item.resourceType !== undefined) {
      drawResourcePack(r, item.resourceType, item.resourceAmount ?? 1, artX + 1, artY + 1, 32);
    } else if (isWeapon && item.weaponId !== undefined) {
      drawWeaponSprite(r, item.weaponId, item.sold ? 'off' : hovered ? 'ready' : 'lit', artX, artY, artW, artH);
    } else if (item.category === 'SYSTEM' && item.systemType !== undefined) {
      drawSystemModule(r, item.systemType, artX + 1, artY + 1, 32);
    } else if (item.category === 'AUGMENT' && item.augmentId !== undefined) {
      drawAugmentIcon(r, item.augmentId, artX + 1, artY + 1, 32);
    } else if (item.category === 'DRONE' && item.droneId !== undefined) {
      const tpl = allDrones.find((d) => d.id === item.droneId);
      const mark: 1 | 2 = item.droneId.endsWith('_2') ? 2 : 1;
      drawDrone(r, tpl?.type ?? 'EXTERNAL_COMBAT', 'PLAYER', artX + 17, artY + 17, 0, mark);
    } else if (item.category === 'CREW' && item.crewRace !== undefined) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(artX, artY, artW, artH);
      ctx.clip();
      drawCrewFigure(r, item.crewRace, 'PLAYER', 0, artX + artW / 2, artY + 54, 1.25);
      ctx.restore();
    }

    const btnW = 50;
    const btnH = 24;
    const button: Rect = { x: x + w - 8 - btnW, y: y + Math.round((h - btnH) / 2), w: btnW, h: btnH };
    const textX = artX + artW + 10;

    if (item.sold) {
      r.drawText(item.label, textX, y + h / 2 + baselineOffset('sm'), TITLE_FONT, COLOR.textDim, 'left');
      r.drawText('SOLD', button.x + button.w, y + h / 2 + baselineOffset('xs'), BADGE_FONT, COLOR.textDim, 'right');
      return false;
    }

    const priceLabel = `${item.price}⚙`;
    const priceW = r.measureText(priceLabel, PRICE_FONT) + SPACE.sm * 2;
    const priceX = button.x - SPACE.xs - priceW;
    const priceY = y + Math.round((h - 22) / 2);

    UIRenderer.drawPill(ctx, priceX, priceY, priceW, 22, block === 'SCRAP' ? CONTROL.danger.fill : COLOR.panelBottom);
    r.drawText(priceLabel, priceX + SPACE.sm, priceY + 11 + baselineOffset('sm'), PRICE_FONT,
      block === 'SCRAP' ? COLOR.danger : COLOR.scrap, 'left');

    const isFull = block === 'NO_ROOM' || block === 'FULL_AUGMENTS' || block === 'FULL_CREW' || block === 'FULL_DRONES';
    const btnLabel = block === 'FULL_HULL' ? 'MAX' : isFull ? 'FULL' : 'BUY';
    drawButton(r, btnLabel, button,
      block === null ? (inside(mouse, button) ? CONTROL.selected : CONTROL.confirm) : CONTROL.disabled);

    const textMaxW = Math.max(20, priceX - textX - 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(textX, y + 2, textMaxW, h - 4);
    ctx.clip();

    const sub = this.itemSubtitle(world, item, allWeapons, allAugments, allDrones);
    if (sub.text === '') {
      r.drawText(item.label, textX, y + h / 2 + baselineOffset('sm'), TITLE_FONT, COLOR.text, 'left');
    } else {
      r.drawText(item.label, textX, y + Math.round(h * 0.39), TITLE_FONT, COLOR.text, 'left');
      r.drawText(sub.text, textX, y + Math.round(h * 0.75), SUB_FONT, sub.color, 'left');
    }
    ctx.restore();

    return block === null && inside(mouse, button);
  }

  private itemSubtitle(
    world: IWorld, item: StoreItem, allWeapons: readonly WeaponTemplate[],
    allAugments: readonly AugmentTemplate[], allDrones: readonly DroneTemplate[],
  ): { text: string; color: string } {
    const player = findPlayerShip(world);
    const ship   = player?.ship;

    if (item.category === 'RESOURCE' && item.resourceType !== undefined && ship !== undefined && player !== null) {
      const amt = item.resourceAmount ?? 1;
      if (item.resourceType === 'hull') {
        const cur = Math.ceil(ship.currentHull);
        const max = ship.maxHull;
        const missing = Math.max(0, max - cur);
        if (missing === 0) return { text: `Hull ${cur}/${max} — already full`, color: COLOR.textDim };
        const used = Math.min(missing, amt);
        const wasted = amt - used;
        if (wasted > 0) {
          return { text: `Now ${cur}/${max} → ${max} (+${used} used, ${wasted} wasted)`, color: COLOR.warning };
        }
        return { text: `Now ${cur}/${max} → ${cur + used}/${max} (+${used} HP)`, color: COLOR.positive };
      }
      if (item.resourceType === 'fuel') {
        const low = ship.fuel <= 5 ? ' · LOW!' : '';
        return {
          text: `Now: ${ship.fuel} → ${ship.fuel + amt} Fuel${low}`,
          color: ship.fuel <= 5 ? COLOR.danger : ship.fuel <= 8 ? COLOR.warning : COLOR.textMuted,
        };
      }
      if (item.resourceType === 'missiles') {
        const ownedWeaponIds = [
          ...playerWeapons(world).map((w) => w.weapon.templateId),
          ...ship.cargoWeapons,
        ];
        const usesMissiles = ownedWeaponIds.some((id) => (allWeapons.find((w) => w.id === id)?.missileCost ?? 0) > 0);
        if (!usesMissiles) {
          return { text: `Now: ${ship.missiles} (no missile weapon)`, color: COLOR.textDim };
        }
        const low = ship.missiles <= 3 ? ' · LOW!' : '';
        return {
          text: `Now: ${ship.missiles} → ${ship.missiles + amt} Missiles${low}`,
          color: ship.missiles <= 3 ? COLOR.warning : COLOR.textMuted,
        };
      }
      if (item.resourceType === 'droneParts') {
        const hasConsumer = ownedBy(world, player.entity, [System]).some((e) => {
          const t = world.get(e, System)?.type;
          return t === 'DRONE_CONTROL' || t === 'HACKING';
        });
        if (!hasConsumer) {
          return { text: `Now: ${ship.droneParts} (no Drones/Hacking)`, color: COLOR.textDim };
        }
        return {
          text: `Now: ${ship.droneParts} → ${ship.droneParts + amt} Parts`,
          color: ship.droneParts <= 2 ? COLOR.warning : COLOR.textMuted,
        };
      }
    }
    if (item.category === 'WEAPON' && item.weaponId !== undefined) {
      const tpl = allWeapons.find((w) => w.id === item.weaponId);
      if (tpl === undefined) return { text: '', color: COLOR.textMuted };
      const dmg = tpl.damage.ion > 0 ? `${tpl.damage.ion} ION` : `${tpl.projectiles}×${tpl.damage.hull} DMG`;
      const msl = tpl.missileCost > 0 ? ` · ${tpl.missileCost} MSL` : '';
      return { text: `${tpl.type} · ${tpl.powerCost}⚡ · ${dmg} · ${tpl.cooldown}s${msl}`, color: COLOR.textMuted };
    }
    if (item.category === 'DRONE' && item.droneId !== undefined) {
      const tpl = allDrones.find((d) => d.id === item.droneId);
      return { text: tpl !== undefined ? `DRONE · ${tpl.powerCost}⚡ · ${tpl.description}` : 'Drone schematic', color: COLOR.textMuted };
    }
    if (item.category === 'CREW' && item.crewRace !== undefined) {
      return { text: `CREW · ${item.crewRace} ${item.crewClass ?? ''}`, color: COLOR.textMuted };
    }
    if (item.category === 'SYSTEM' && item.systemType !== undefined) {
      return { text: SYSTEM_BLURB[item.systemType] ?? 'Ship system module', color: COLOR.textMuted };
    }
    if (item.category === 'AUGMENT' && item.augmentId !== undefined) {
      const tpl = allAugments.find((a) => a.id === item.augmentId);
      return { text: tpl !== undefined ? `AUGMENT · ${tpl.description}` : 'Ship augmentation', color: COLOR.textMuted };
    }
    return { text: '', color: COLOR.textMuted };
  }
}
