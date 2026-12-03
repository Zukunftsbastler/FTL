import { COLOR, PIP, withAlpha } from '../../../engine/ui/Theme';
import { drawSystemIcon } from '../../art/ArtSprites';
import { chamferedRect, drawPlate } from '../../art/HudArt';
import { POWER_COLUMN, REACTOR_BAR, REACTOR_ROWS, inRect, type PowerColumn, type PowerConsoleLayout } from '../../logic/CombatHud';
import { playerConsole } from '../../logic/PlayerHud';
import { findPlayerShip } from '../../logic/ShipQueries';
import { Reactor, type ReactorComponent } from '../../components/ReactorComponent';
import { UiAnchors } from '../../resources/UiAnchors';
import { systemPipStyle } from './SystemPips';
import type { IInput } from '../../../engine/IInput';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { SystemComponent } from '../../components/SystemComponent';

/** Width of the conduit trench and of the lit line inside it. */
const TRENCH_W = 6;
const LIT_W    = 3;
const SUB_PIP_W = 18;

/**
 * Bottom-left power console (geometry: logic/CombatHud): the reactor tube, a conduit from it
 * along the console and one column per system, so the conduit lights up as far as the systems
 * that draw power. Sub-systems sit apart, without a conduit. Clicks: PowerPanelInputSystem.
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

    const { height } = this.renderer.getCanvasSize();
    const { layout, systems, subsystems } = playerConsole(world, height);
    const anchors = world.resource(UiAnchors);
    anchors['reactor'] = layout.reactor;
    const first = layout.columns[0];
    const last  = layout.columns[layout.columns.length - 1];
    if (first !== undefined && last !== undefined) {
      anchors['systems'] = { x: first.hit.x, y: layout.plate.y, w: last.hit.x + last.hit.w - first.hit.x, h: layout.plate.h };
    }

    const p = layout.plate;
    drawPlate(this.renderer, [
      { x: -10, y: p.y }, { x: p.w - 20, y: p.y }, { x: p.w, y: p.y + 20 }, { x: p.w, y: height + 10 }, { x: -10, y: height + 10 },
    ]);

    this.drawConduit(layout, systems.map(({ system }) => system));
    this.drawReactor(layout, reactor);
    systems.forEach(({ system }, i) => this.drawColumn(layout, layout.columns[i], system));

    if (subsystems.length > 0) {
      this.renderer.drawLine(layout.separatorX, p.y + 22, layout.separatorX, height - 8, COLOR.divider, 1.5);
      subsystems.forEach(({ system }, i) => this.drawSubColumn(layout, layout.subColumns[i], system));
    }
  }

  /** Free bars lit at the bottom of the tube, bars out in the systems dark, storm-locked blue on top. */
  private drawReactor(layout: PowerConsoleLayout, reactor: ReactorComponent): void {
    const r = layout.reactor;
    drawPlate(this.renderer, chamferedRect(r.x, r.y, r.w, r.h, { tl: 5, tr: 5 }),
      { radius: 3, border: COLOR.divider, fillTop: COLOR.inset, fillBottom: COLOR.inset });
    const free = reactor.currentPower;
    const used = reactor.totalPower - reactor.currentPower - reactor.stormLocked;
    for (let b = 0; b < reactor.totalPower; b++) {
      const col = Math.floor(b / REACTOR_ROWS);
      const row = b % REACTOR_ROWS;
      const x = r.x + 5 + col * (REACTOR_BAR.w + REACTOR_BAR.gap);
      const y = r.y + r.h - 5 - (row + 1) * REACTOR_BAR.h - row * REACTOR_BAR.gap;
      const style = b < free ? PIP.powered : b < free + used ? PIP.used : PIP.ion;
      this.renderer.drawRect(x, y, REACTOR_BAR.w, REACTOR_BAR.h, style.fill, true);
      this.renderer.drawRect(x, y, REACTOR_BAR.w, REACTOR_BAR.h, style.border, false);
    }
  }

  /** Trench from the reactor along the console; lit up to the last column that draws power. */
  private drawConduit(layout: PowerConsoleLayout, systems: readonly SystemComponent[]): void {
    const ctx = this.renderer.getContext();
    const r   = layout.reactor;
    const sx  = r.x + r.w / 2;
    const y   = layout.conduitY;
    const lastCol = layout.columns[layout.columns.length - 1];
    const endX = lastCol !== undefined ? lastCol.cx : sx;
    let litEnd = -1;
    systems.forEach((s, i) => { if (s.currentPower + s.zoltanBonus > 0) litEnd = i; });

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const path = (toX: number): void => {
      ctx.beginPath();
      ctx.moveTo(sx, r.y + r.h);
      ctx.lineTo(sx, y);
      ctx.lineTo(toX, y);
      ctx.stroke();
    };
    ctx.strokeStyle = PIP.used.fill;
    ctx.lineWidth = TRENCH_W;
    path(endX);
    if (litEnd >= 0) {
      ctx.strokeStyle = COLOR.power;
      ctx.lineWidth = LIT_W;
      path(layout.columns[litEnd].cx);
    }
    ctx.restore();
  }

  /** Riser from the conduit, the system icon, and its power bars stacked above. */
  private drawColumn(layout: PowerConsoleLayout, col: PowerColumn, sys: SystemComponent): void {
    const mouse = this.input.getMousePosition();
    if (inRect(col.hit, mouse.x, mouse.y)) {
      this.renderer.drawRect(col.hit.x + 2, col.hit.y, col.hit.w - 4, col.hit.h, COLOR.accentDim, true);
    }
    const powered = sys.currentPower + sys.zoltanBonus > 0;
    const iconBottom = layout.iconY + POWER_COLUMN.icon;
    this.renderer.drawLine(col.cx, layout.conduitY, col.cx, iconBottom, powered ? COLOR.power : PIP.used.fill, powered ? LIT_W : TRENCH_W - 2);

    // Bar slots: a dark well as tall as the level, the bars inside it.
    const { pipW, pipH, step, icon } = POWER_COLUMN;
    const wellTop = layout.pipBottom - sys.level * step - 3;
    this.renderer.drawRect(col.cx - pipW / 2 - 3, wellTop, pipW + 6, layout.pipBottom - wellTop + 2, COLOR.inset, true);
    for (let k = 0; k < sys.level; k++) {
      const y   = layout.pipBottom - (k + 1) * step + (step - pipH);
      const pip = systemPipStyle(sys, k);
      this.renderer.drawRect(col.cx - pipW / 2, y, pipW, pipH, pip.fill, true);
      this.renderer.drawRect(col.cx - pipW / 2, y, pipW, pipH, pip.border, false);
    }
    drawSystemIcon(this.renderer, sys.type, this.iconColor(sys), Math.round(col.cx - icon / 2), layout.iconY, icon);
    if (sys.damageAmount > 0) {
      this.renderer.drawRect(col.cx - pipW / 2 - 3, wellTop - 4, pipW + 6, 2, withAlpha(COLOR.danger, 0.9), true);
    }
  }

  /** Sub-systems: their bars and icon, no conduit (they need no reactor power). */
  private drawSubColumn(layout: PowerConsoleLayout, col: PowerColumn, sys: SystemComponent): void {
    const { pipH, step, icon } = POWER_COLUMN;
    for (let k = 0; k < sys.level; k++) {
      const y   = layout.pipBottom - (k + 1) * step + (step - pipH);
      const pip = systemPipStyle(sys, k);
      this.renderer.drawRect(col.cx - SUB_PIP_W / 2, y, SUB_PIP_W, pipH, pip.fill, true);
      this.renderer.drawRect(col.cx - SUB_PIP_W / 2, y, SUB_PIP_W, pipH, pip.border, false);
    }
    drawSystemIcon(this.renderer, sys.type, sys.damageAmount > 0 ? COLOR.danger : COLOR.textMuted,
      Math.round(col.cx - icon / 2), layout.iconY, icon);
  }

  private iconColor(sys: SystemComponent): string {
    if (sys.ionDamage > 0)    return COLOR.ion;
    if (sys.damageAmount > 0) return COLOR.danger;
    return sys.currentPower + sys.zoltanBonus > 0 ? COLOR.power : COLOR.textDim;
  }
}
