import { UIRenderer } from '../../../engine/ui/UIRenderer';
import { COLOR, baselineOffset, font } from '../../../engine/ui/Theme';
import { FTL_BUTTON, TOP_BAR_H, ftlButtonX } from '../../logic/CombatLayout';
import { Cloak, type CloakComponent } from '../../components/CloakComponent';
import { Teleporter, type TeleporterComponent } from '../../components/TeleporterComponent';
import { findPlayerShip, findEnemyShip } from '../../logic/ShipQueries';
import { UiAnchors } from '../../resources/UiAnchors';
import type { ShipComponent } from '../../components/ShipComponent';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { CombatHudLayout } from './CombatHudLayout';

const DASH_FONT = font('sm', 'semibold');
const PILL_H    = 22;
const PILL_PAD  = 8;
const PILL_GAP  = 5;
/** Enemy panel: inner padding, hull bar height and the gap between hull segments. */
const ENEMY_PAD     = 12;
const HULL_BAR_H    = 8;
const HULL_SEG_GAP  = 1;

/** Top bar: player resource pills, enemy name and hull, cloak and teleporter status pills. */
export class TopBarRenderSystem {
  private readonly renderer: IRenderer;
  private readonly layout: CombatHudLayout;

  constructor(renderer: IRenderer, layout: CombatHudLayout) {
    this.renderer = renderer;
    this.layout   = layout;
  }

  update(world: IWorld): void {
    const player = findPlayerShip(world);
    const enemy  = findEnemyShip(world);
    const cloak  = player !== null ? world.get(player.entity, Cloak) : undefined;
    const tele   = player !== null ? world.get(player.entity, Teleporter) : undefined;

    if (player !== null) this.drawResources(world, player.ship);
    if (enemy  !== null) this.drawEnemy(enemy.ship);

    // Ability status pills, right-aligned left of the FTL button.
    let right = ftlButtonX(this.renderer.getCanvasSize().width) - FTL_BUTTON.gap;
    if (cloak !== undefined) right = this.drawStatusPill(right, ...this.cloakStatus(cloak));
    if (tele  !== undefined) this.drawStatusPill(right, ...this.teleporterStatus(tele));
  }

  /** Cyan pills inside the left 'player-panel'. */
  private drawResources(world: IWorld, ship: ShipComponent): void {
    const ctx   = this.renderer.getContext();
    const pillY = Math.round((TOP_BAR_H - PILL_H) / 2);
    let pillX   = (this.layout.getBounds('player-panel')?.x ?? 0) + 12;

    const resources = [
      `HULL ${Math.ceil(ship.currentHull)}/${ship.maxHull}`,
      `FUEL ${ship.fuel}`,
      `MSL ${ship.missiles}`,
      `SCRAP ${ship.scrap}`,
    ];
    for (let i = 0; i < resources.length; i++) {
      const label = resources[i];
      const pw    = this.renderer.measureText(label, DASH_FONT) + PILL_PAD * 2;
      UIRenderer.drawPill(ctx, pillX, pillY, pw, PILL_H, COLOR.accentDim);
      this.renderer.drawText(label, pillX + PILL_PAD, pillY + PILL_H / 2 + baselineOffset('sm'), DASH_FONT, COLOR.text, 'left');
      // Tutorial spotlight anchor for the missile counter.
      if (i === 2) world.resource(UiAnchors)['msl_counter'] = { x: pillX, y: pillY, w: pw, h: PILL_H };
      pillX += pw + PILL_GAP;
    }
  }

  /** Enemy name and hull (number and one segment per hull point) in the right 'enemy-panel'. */
  private drawEnemy(ship: ShipComponent): void {
    const bounds = this.layout.getBounds('enemy-panel');
    if (bounds === undefined) return;
    const x = bounds.x + ENEMY_PAD;
    const w = bounds.w - ENEMY_PAD * 2;
    const textY = bounds.y + 19;
    const hull  = Math.max(0, Math.ceil(ship.currentHull));
    this.renderer.drawText(ship.name.toUpperCase(), x, textY, font('xs', 'bold'), COLOR.enemy, 'left');
    this.renderer.drawText(`HULL ${hull}/${ship.maxHull}`, x + w, textY, font('xs', 'semibold'), COLOR.text, 'right');

    const barY = bounds.y + 27;
    const n    = Math.max(1, ship.maxHull);
    const gap  = (w - (n - 1) * HULL_SEG_GAP) / n >= 3 ? HULL_SEG_GAP : 0;
    const segW = (w - (n - 1) * gap) / n;
    if (gap === 0) {
      this.renderer.drawRect(x, barY, w, HULL_BAR_H, COLOR.powerEmpty, true);
      this.renderer.drawRect(x, barY, Math.round(w * Math.min(1, hull / n)), HULL_BAR_H, COLOR.enemy, true);
      return;
    }
    for (let i = 0; i < n; i++) {
      const sx = Math.round(x + i * (segW + gap));
      const sw = Math.round(x + (i + 1) * (segW + gap) - gap) - sx;
      this.renderer.drawRect(sx, barY, sw, HULL_BAR_H, i < hull ? COLOR.enemy : COLOR.powerEmpty, true);
    }
  }

  private cloakStatus(cloak: CloakComponent): [string, string] {
    if (cloak.isActive)          return [`CLOAK ${cloak.durationTimer.toFixed(1)}s`, COLOR.accent];
    if (cloak.cooldownTimer > 0) return [`CLOAK ${cloak.cooldownTimer.toFixed(1)}s`, COLOR.textDim];
    return ['CLOAK ready [C]', COLOR.text];
  }

  private teleporterStatus(tele: TeleporterComponent): [string, string] {
    return tele.recharge <= 0
      ? ['TELEPORT ready [T]', COLOR.text]
      : [`TELEPORT ${tele.recharge.toFixed(1)}s`, COLOR.textDim];
  }

  /** A status pill whose right edge is at `right`; returns where the next pill must end. */
  private drawStatusPill(right: number, label: string, color: string): number {
    const pw    = this.renderer.measureText(label, DASH_FONT) + PILL_PAD * 2;
    const pillX = right - pw;
    const pillY = Math.round((TOP_BAR_H - PILL_H) / 2);
    UIRenderer.drawPill(this.renderer.getContext(), pillX, pillY, pw, PILL_H, COLOR.inset);
    this.renderer.drawText(label, pillX + PILL_PAD, pillY + PILL_H / 2 + baselineOffset('sm'), DASH_FONT, color, 'left');
    return pillX - PILL_GAP;
  }
}
