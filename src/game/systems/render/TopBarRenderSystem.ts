import { GameStateData } from '../../../engine/GameState';
import { UIRenderer } from '../../../engine/ui/UIRenderer';
import { ENEMY_PANEL_W, TOP_BAR_H } from '../../logic/CombatLayout';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { CloakComponent } from '../../components/CloakComponent';
import type { FactionComponent } from '../../components/FactionComponent';
import type { ShipComponent } from '../../components/ShipComponent';
import type { CombatHudLayout } from './CombatHudLayout';

const DASH_FONT = '13px monospace';
const PILL_H    = 22;
const PILL_PAD  = 8;
const PILL_GAP  = 5;
/** Width of the FTL button and its gap to the enemy panel (drawn by JumpSystem). */
const FTL_BUTTON_SPACE = 8 + 160;

/** Top bar: player resource pills, enemy name and hull, cloak status. */
export class TopBarRenderSystem {
  private readonly renderer: IRenderer;
  private readonly layout: CombatHudLayout;

  constructor(renderer: IRenderer, layout: CombatHudLayout) {
    this.renderer = renderer;
    this.layout   = layout;
  }

  update(world: IWorld): void {
    let player: ShipComponent | undefined;
    let enemy:  ShipComponent | undefined;
    let cloak:  CloakComponent | undefined;
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      const ship    = world.getComponent<ShipComponent>(entity, 'Ship');
      if (faction?.id === 'PLAYER') {
        player = ship;
        cloak  = world.getComponent<CloakComponent>(entity, 'Cloak');
      } else if (faction?.id === 'ENEMY') {
        enemy = ship;
      }
    }

    if (player !== undefined) this.drawResources(player);
    if (enemy  !== undefined) this.drawEnemy(enemy);
    if (cloak  !== undefined) this.drawCloak(cloak);
  }

  /** Cyan pills inside the left 'player-panel'. */
  private drawResources(ship: ShipComponent): void {
    const ctx   = this.renderer.getContext();
    const pillY = Math.round((TOP_BAR_H - PILL_H) / 2);
    let pillX   = (this.layout.getBounds('player-panel')?.x ?? 0) + 12;

    const resources = [
      `HULL ${ship.currentHull}/${ship.maxHull}`,
      `FUEL ${ship.fuel}`,
      `MSL ${ship.missiles}`,
      `SCRAP ${ship.scrap}`,
    ];
    ctx.font = DASH_FONT;
    for (let i = 0; i < resources.length; i++) {
      const label = resources[i];
      const pw    = ctx.measureText(label).width + PILL_PAD * 2;
      UIRenderer.drawPill(ctx, pillX, pillY, pw, PILL_H, '#00ccdd');
      ctx.font      = DASH_FONT;
      ctx.fillStyle = '#001820';
      ctx.textAlign = 'left';
      ctx.fillText(label, pillX + PILL_PAD, pillY + PILL_H / 2 + 5);
      // Tutorial spotlight anchor for the missile counter.
      if (i === 2) GameStateData.uiAnchors['msl_counter'] = { x: pillX, y: pillY, w: pw, h: PILL_H };
      pillX += pw + PILL_GAP;
    }
  }

  /** Enemy hull centred in the right 'enemy-panel'; ship name at the centre of the bar. */
  private drawEnemy(ship: ShipComponent): void {
    const { width } = this.renderer.getCanvasSize();
    const y      = Math.round(TOP_BAR_H / 2) + 6;
    const bounds = this.layout.getBounds('enemy-panel');
    const ex     = bounds !== undefined ? bounds.x + bounds.w / 2 : width - 150;
    this.renderer.drawText(`ENEMY HULL ${ship.currentHull}/${ship.maxHull}`, ex, y, DASH_FONT, '#ff6644', 'center');
    this.renderer.drawText(ship.name.toUpperCase(), width / 2, y, '13px monospace', '#ff9966', 'center');
  }

  /** Cloak status, right-aligned just left of the FTL button. */
  private drawCloak(cloak: CloakComponent): void {
    let label: string;
    let color: string;
    if (cloak.isActive) {
      label = `CLOAK: ACTIVE (${cloak.durationTimer.toFixed(1)}s)`;
      color = '#44ddff';
    } else if (cloak.cooldownTimer > 0) {
      label = `CLOAK: cooldown (${cloak.cooldownTimer.toFixed(1)}s)`;
      color = '#556677';
    } else {
      label = 'CLOAK: ready  [C]';
      color = '#88bbcc';
    }
    const { width } = this.renderer.getCanvasSize();
    const x = width - ENEMY_PANEL_W - FTL_BUTTON_SPACE - 8;
    this.renderer.drawText(label, x, Math.round(TOP_BAR_H / 2) + 6, DASH_FONT, color, 'right');
  }
}
