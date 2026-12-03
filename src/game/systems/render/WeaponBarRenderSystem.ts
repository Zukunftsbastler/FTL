import { COLOR, PIP, font } from '../../../engine/ui/Theme';
import { chamferedRect, drawPlate } from '../../art/HudArt';
import { playerConsole, playerRack } from '../../logic/PlayerHud';
import { Targeting } from '../../resources/TargetingState';
import { weaponDisplayName } from './WeaponName';
import { UiAnchors } from '../../resources/UiAnchors';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const NAME_FONT = font('xs', 'bold');
const CHARGE_H  = 6;
const PAD       = 10;
const BAR_SIZE  = 11;
const TRENCH_W  = 6;
const LIT_W     = 3;

/**
 * Weapon rack attached to the power console (geometry: logic/CombatHud). A bus runs from the
 * WEAPONS column along the bottom into the rack and up to every slot; it is lit as far as the
 * last powered weapon. Each slot shows name, power bars, charge and the selection.
 * Clicks: TargetingSystem.
 */
export class WeaponBarRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const { height } = this.renderer.getCanvasSize();
    const console = playerConsole(world, height);
    const { layout, weapons } = playerRack(world, height, console);
    if (weapons.length === 0) return;

    const anchors = world.resource(UiAnchors);
    const p = layout.plate;
    anchors['weapons'] = p;
    drawPlate(this.renderer, [
      { x: p.x, y: p.y }, { x: p.x + p.w - 20, y: p.y }, { x: p.x + p.w, y: p.y + 20 }, { x: p.x + p.w, y: height + 10 }, { x: p.x, y: height + 10 },
    ]);

    this.drawBus(console.layout.busY, console.layout.conduitY, console, layout.slots.map((s) => s.x + s.w / 2), weapons.map((w) => w.weapon.isPowered));

    const selected = world.resource(Targeting).selectedWeapon;
    weapons.forEach(({ entity, weapon }, i) => {
      const s = layout.slots[i];
      anchors[`weapon_${weapon.templateId}`] = s;
      const isSelected = entity === selected;
      const lit = weapon.isPowered;
      drawPlate(this.renderer, chamferedRect(s.x, s.y, s.w, s.h, { tl: 6, br: 6 }), {
        radius: 2,
        border: isSelected ? COLOR.accent : lit ? COLOR.power : COLOR.divider,
        fillTop: isSelected ? COLOR.insetHover : COLOR.inset, fillBottom: COLOR.inset,
      });
      this.renderer.drawText(weaponDisplayName(weapon.templateId).toUpperCase(), s.x + PAD, s.y + 19, NAME_FONT,
        lit ? COLOR.text : COLOR.textMuted, 'left');

      // One bar per power the weapon needs, right-aligned; lit while the weapon is powered.
      const style = weapon.userPowered ? (lit ? PIP.powered : PIP.empty) : PIP.empty;
      for (let b = 0; b < weapon.powerRequired; b++) {
        const bx = s.x + s.w - PAD - BAR_SIZE - b * (BAR_SIZE + 3);
        this.renderer.drawRect(bx, s.y + 9, BAR_SIZE, BAR_SIZE, style.fill, true);
        this.renderer.drawRect(bx, s.y + 9, BAR_SIZE, BAR_SIZE, style.border, false);
      }

      const barX = s.x + PAD, barW = s.w - PAD * 2, barY = s.y + s.h - PAD - CHARGE_H;
      this.renderer.drawRect(barX, barY, barW, CHARGE_H, COLOR.powerEmpty, true);
      if (weapon.maxCharge > 0) {
        const frac = Math.min(1, weapon.charge / weapon.maxCharge);
        const fillW = Math.round(frac * barW);
        if (fillW > 0) this.renderer.drawRect(barX, barY, fillW, CHARGE_H, frac >= 1 ? COLOR.positive : COLOR.accent, true);
      }
    });
  }

  /**
   * From the WEAPONS column's riser down to the bus line, along the bottom into the rack and up
   * into each slot. Lit as far as the last powered weapon.
   */
  private drawBus(
    busY: number, conduitY: number, console: ReturnType<typeof playerConsole>,
    slotCx: readonly number[], powered: readonly boolean[],
  ): void {
    const wi  = console.systems.findIndex(({ system }) => system.type === 'WEAPONS');
    const col = wi >= 0 ? console.layout.columns[wi] : undefined;
    if (col === undefined || slotCx.length === 0) return;
    const ctx = this.renderer.getContext();
    const slotBottom = this.renderer.getCanvasSize().height - 30;
    const litLast = powered.lastIndexOf(true);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const run = (toIndex: number, width: number, color: string): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(col.cx, conduitY);
      ctx.lineTo(col.cx, busY);
      ctx.lineTo(slotCx[toIndex], busY);
      ctx.stroke();
      for (let i = 0; i <= toIndex; i++) {
        if (color === COLOR.power && !powered[i]) continue;
        ctx.beginPath();
        ctx.moveTo(slotCx[i], busY);
        ctx.lineTo(slotCx[i], slotBottom);
        ctx.stroke();
      }
    };
    run(slotCx.length - 1, TRENCH_W, PIP.used.fill);
    if (litLast >= 0) run(litLast, LIT_W, COLOR.power);
    ctx.restore();
  }
}
