import { UIRenderer } from '../../../engine/ui/UIRenderer';
import { COLOR, baselineOffset, font } from '../../../engine/ui/Theme';
import { ENEMY_PANEL_W, TOP_BAR_H } from '../../logic/CombatLayout';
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
/** Width of the FTL button and its gap to the enemy panel (drawn by JumpSystem). */
const FTL_BUTTON_SPACE = 8 + 160;

/** Top bar: player resource pills, enemy name and hull, cloak and teleporter status. */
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

    if (player !== null)     this.drawResources(world, player.ship);
    if (enemy  !== null)     this.drawEnemy(enemy.ship);
    if (cloak  !== undefined) this.drawCloak(cloak);
    if (tele   !== undefined) this.drawTeleporter(tele, cloak !== undefined);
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

  /** Enemy hull centred in the right 'enemy-panel'; ship name at the centre of the bar. */
  private drawEnemy(ship: ShipComponent): void {
    const { width } = this.renderer.getCanvasSize();
    const y      = Math.round(TOP_BAR_H / 2) + baselineOffset('sm');
    const bounds = this.layout.getBounds('enemy-panel');
    const ex     = bounds !== undefined ? bounds.x + bounds.w / 2 : width - 150;
    this.renderer.drawText(`ENEMY HULL ${Math.ceil(ship.currentHull)}/${ship.maxHull}`, ex, y, DASH_FONT, COLOR.enemy, 'center');
    this.renderer.drawText(ship.name.toUpperCase(), width / 2, y, font('sm', 'bold'), COLOR.enemy, 'center');
  }

  /** Cloak status, right-aligned just left of the FTL button. */
  private drawCloak(cloak: CloakComponent): void {
    let label: string;
    let color: string;
    if (cloak.isActive) {
      label = `CLOAK: ACTIVE (${cloak.durationTimer.toFixed(1)}s)`;
      color = COLOR.accent;
    } else if (cloak.cooldownTimer > 0) {
      label = `CLOAK: cooldown (${cloak.cooldownTimer.toFixed(1)}s)`;
      color = COLOR.textDim;
    } else {
      label = 'CLOAK: ready  [C]';
      color = COLOR.textMuted;
    }
    const { width } = this.renderer.getCanvasSize();
    const x = width - ENEMY_PANEL_W - FTL_BUTTON_SPACE - 8;
    this.renderer.drawText(label, x, Math.round(TOP_BAR_H / 2) + baselineOffset('sm'), DASH_FONT, color, 'right');
  }

  /** Teleporter status; left of the cloak status when the ship has both. */
  private drawTeleporter(tele: TeleporterComponent, besideCloak: boolean): void {
    const ready = tele.recharge <= 0;
    const label = ready ? 'TELEPORT: ready  [T]' : `TELEPORT: ${tele.recharge.toFixed(1)}s`;
    const { width } = this.renderer.getCanvasSize();
    const x = width - ENEMY_PANEL_W - FTL_BUTTON_SPACE - 8 - (besideCloak ? 250 : 0);
    this.renderer.drawText(label, x, Math.round(TOP_BAR_H / 2) + baselineOffset('sm'), DASH_FONT, ready ? COLOR.textMuted : COLOR.textDim, 'right');
  }
}
