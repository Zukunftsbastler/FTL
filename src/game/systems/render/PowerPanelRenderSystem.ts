import { UIRenderer } from '../../../engine/ui/UIRenderer';
import { COLOR, PIP, font, withAlpha } from '../../../engine/ui/Theme';
import { BOTTOM_HUD_H } from '../../logic/CombatLayout';
import { findPlayerShip } from '../../logic/ShipQueries';
import {
  SYSPANEL_PIP_GAP,
  SYSPANEL_PIP_H,
  SYSPANEL_PIP_W,
  SYSPANEL_W,
  SYSPANEL_X,
  SYSTEM_COL_W,
  playerPanelSystems,
} from '../../logic/PowerPanel';
import { Reactor, type ReactorComponent } from '../../components/ReactorComponent';
import { UiAnchors } from '../../resources/UiAnchors';
import type { IInput } from '../../../engine/IInput';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const REACTOR_PANEL_X = 4;
const REACTOR_PANEL_W = 58;
const REACTOR_PIP_W   = 10;
const REACTOR_PIP_H   = 10;
const REACTOR_PIP_GAP = 2;

const SYS_ABBREV: Record<string, string> = {
  OXYGEN: 'O2', SHIELDS: 'SHD', ENGINES: 'ENG', WEAPONS: 'WPN',
  MEDBAY: 'MED', CLOAKING: 'CLK', TELEPORTER: 'TEL',
  DRONE_CONTROL: 'DRN', HACKING: 'HCK',
};

/**
 * Bottom-left power HUD: reactor pips, a dashed energy line, and one column of power pips
 * per player system. Clicks on the columns are handled by PowerSystem (same geometry).
 */
export class PowerPanelRenderSystem {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  update(world: IWorld): void {
    const player = findPlayerShip(world);
    if (player === null) return;
    const reactor = world.get(player.entity, Reactor);
    if (reactor === undefined) return;

    this.drawSystemColumns(world);
    this.drawReactor(world, reactor);
    this.drawEnergyFlowLine();
  }

  private drawSystemColumns(world: IWorld): void {
    const { height: canvasH } = this.renderer.getCanvasSize();
    const sysY0 = canvasH - BOTTOM_HUD_H + 6;
    const mouse = this.input.getMousePosition();

    // Separator between crew roster and system panel.
    this.renderer.drawLine(SYSPANEL_X, sysY0 - 14, SYSPANEL_X + SYSPANEL_W, sysY0 - 14, COLOR.divider, 1);

    const systems = playerPanelSystems(world).map(({ system }) => system);
    world.resource(UiAnchors)['systems'] = {
      x: SYSPANEL_X, y: sysY0,
      w: Math.max(SYSTEM_COL_W, systems.length * SYSTEM_COL_W),
      h: BOTTOM_HUD_H - 6,
    };

    const pipStartY = sysY0 + 22; // below the abbreviation label

    for (let i = 0; i < systems.length; i++) {
      const sys   = systems[i];
      const colX  = SYSPANEL_X + i * SYSTEM_COL_W;
      const colCX = colX + SYSTEM_COL_W / 2;

      const hovered = mouse.x >= colX && mouse.x < colX + SYSTEM_COL_W
                   && mouse.y >= sysY0 && mouse.y < sysY0 + BOTTOM_HUD_H;
      if (hovered) {
        this.renderer.drawRect(colX, sysY0, SYSTEM_COL_W, BOTTOM_HUD_H - 6, COLOR.accentDim, true);
      }

      // Abbreviated name above the pips (three letters fit the column at the smallest size).
      this.renderer.drawText(SYS_ABBREV[sys.type] ?? sys.type.slice(0, 3), colCX, sysY0 + 14,
        font('xs', 'semibold'), sys.currentPower > 0 ? COLOR.text : COLOR.textDim, 'center');

      if (sys.damageAmount > 0) {
        const dmgFrac = Math.min(1, sys.damageAmount / sys.level);
        this.renderer.drawRect(colX, sysY0, SYSTEM_COL_W, 3, withAlpha(COLOR.danger, dmgFrac * 0.8), true);
      }

      // Power pips: green = powered, yellow = Zoltan bonus, blue = ion-locked, red = damaged,
      // dark = free.
      const pipOffX = Math.round((SYSTEM_COL_W - SYSPANEL_PIP_W) / 2);
      for (let p = 0; p < sys.level; p++) {
        const px      = colX + pipOffX;
        const py      = pipStartY + p * (SYSPANEL_PIP_H + SYSPANEL_PIP_GAP);
        const filled  = p < sys.currentPower;
        const zoltan  = !filled && p < sys.currentPower + sys.zoltanBonus;
        const ion     = !filled && !zoltan && p >= sys.maxCapacity && p < sys.maxCapacity + sys.ionDamage;
        const damaged = !filled && !zoltan && !ion && p >= sys.maxCapacity;
        const pip = filled ? PIP.powered : zoltan ? PIP.zoltan : ion ? PIP.ion : damaged ? PIP.damaged : PIP.empty;
        this.renderer.drawRect(px, py, SYSPANEL_PIP_W, SYSPANEL_PIP_H, pip.fill, true);
        this.renderer.drawRect(px, py, SYSPANEL_PIP_W, SYSPANEL_PIP_H, pip.border, false);
      }
    }
  }

  /**
   * Reactor as a two-column grid of pips: dark = allocated to systems, green = free,
   * blue = taken by an ion storm.
   */
  private drawReactor(world: IWorld, reactor: ReactorComponent): void {
    const { height: canvasH } = this.renderer.getCanvasSize();
    const ctx    = this.renderer.getContext();
    const panelY = canvasH - BOTTOM_HUD_H + 4;
    const panelH = BOTTOM_HUD_H - 8;

    world.resource(UiAnchors)['reactor'] = { x: REACTOR_PANEL_X, y: panelY, w: REACTOR_PANEL_W, h: panelH };

    UIRenderer.drawSciFiPanel(ctx, REACTOR_PANEL_X, panelY, REACTOR_PANEL_W, panelH, {
      chamfer: 6, borderColor: COLOR.power,
    });
    ctx.font      = font('xs', 'bold');
    ctx.fillStyle = COLOR.power;
    ctx.textAlign = 'center';
    ctx.fillText('POWER', REACTOR_PANEL_X + REACTOR_PANEL_W / 2, panelY + 12);

    const COLS    = 2;
    const colStep = REACTOR_PIP_W + REACTOR_PIP_GAP;
    const rowStep = REACTOR_PIP_H + REACTOR_PIP_GAP;
    const gridW   = COLS * colStep - REACTOR_PIP_GAP;
    const startX  = REACTOR_PANEL_X + Math.round((REACTOR_PANEL_W - gridW) / 2);
    const startY  = panelY + 18;
    const usedP   = reactor.totalPower - reactor.currentPower - reactor.stormLocked;
    const freeEnd = usedP + reactor.currentPower;

    for (let bar = 0; bar < reactor.totalPower; bar++) {
      const px     = startX + (bar % COLS) * colStep;
      const py     = startY + Math.floor(bar / COLS) * rowStep;
      const used   = bar < usedP;
      const locked = bar >= freeEnd;
      const style  = used ? PIP.used : locked ? PIP.ion : PIP.powered;
      this.renderer.drawRect(px, py, REACTOR_PIP_W, REACTOR_PIP_H, style.fill, true);
      this.renderer.drawRect(px, py, REACTOR_PIP_W, REACTOR_PIP_H, style.border, false);
    }
  }

  /** Dashed line from the reactor to the system columns. */
  private drawEnergyFlowLine(): void {
    const { height: canvasH } = this.renderer.getCanvasSize();
    const ctx  = this.renderer.getContext();
    const midY = canvasH - BOTTOM_HUD_H / 2;
    ctx.beginPath();
    ctx.moveTo(REACTOR_PANEL_X + REACTOR_PANEL_W, midY);
    ctx.lineTo(SYSPANEL_X - 2, midY);
    ctx.strokeStyle = withAlpha(COLOR.power, 0.4);
    ctx.lineWidth   = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
