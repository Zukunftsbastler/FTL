import { UIRenderer } from '../../../engine/ui/UIRenderer';
import { COLOR, PIP, font, withAlpha } from '../../../engine/ui/Theme';
import {
  WEAPON_BOX_H,
  WEAPON_BOX_W,
  computeWeaponBar,
  weaponBoxX,
} from '../../logic/CombatLayout';
import { playerWeapons } from '../../logic/PlayerWeapons';
import { SYSPANEL_X, SYSTEM_COL_W, playerPanelSystems } from '../../logic/PowerPanel';
import { Targeting } from '../../resources/TargetingState';
import { weaponDisplayName } from './WeaponName';
import { UiAnchors } from '../../resources/UiAnchors';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const NAME_FONT = font('sm', 'semibold');
const CHARGE_H  = 6;
const PAD       = 8;

/**
 * Weapon boxes at the bottom centre (name, power, charge bar, selection highlight) and the
 * power lines from the WEAPONS system column to each box. Clicks: TargetingSystem.
 */
export class WeaponBarRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const weapons = playerWeapons(world).map(({ entity, weapon }) => [entity, weapon] as const);
    if (weapons.length === 0) return;

    const { width, height } = this.renderer.getCanvasSize();
    const bar = computeWeaponBar(weapons.length, width, height);
    world.resource(UiAnchors)['weapons'] = { x: bar.startX, y: bar.y, w: bar.totalW, h: WEAPON_BOX_H };

    const selected   = world.resource(Targeting).selectedWeapon;
    const chargeBarY = bar.y + WEAPON_BOX_H - PAD - CHARGE_H;
    const chargeBarW = WEAPON_BOX_W - PAD * 2;
    const ctx        = this.renderer.getContext();

    for (let i = 0; i < weapons.length; i++) {
      const [entity, weapon] = weapons[i];
      const bx = weaponBoxX(bar.startX, i);
      const by = bar.y;
      world.resource(UiAnchors)[`weapon_${weapon.templateId}`] = { x: bx, y: by, w: WEAPON_BOX_W, h: WEAPON_BOX_H };

      const isSelected = entity === selected;
      const fill = isSelected ? COLOR.insetHover : COLOR.inset;
      UIRenderer.drawSciFiPanel(ctx, bx, by, WEAPON_BOX_W, WEAPON_BOX_H, {
        fillTop: fill, fillBottom: fill,
        borderColor: isSelected ? COLOR.accent : weapon.isPowered ? COLOR.positive : COLOR.border,
      });

      const textColor = weapon.isPowered ? COLOR.text : COLOR.textDim;
      this.renderer.drawText(weaponDisplayName(weapon.templateId), bx + PAD, by + 18, NAME_FONT, textColor, 'left');

      // Power toggle indicator, top-right.
      const pipSize = 10;
      const pipX = bx + WEAPON_BOX_W - PAD - pipSize;
      const pipY = by + PAD;
      const toggle = weapon.userPowered ? PIP.powered : PIP.empty;
      this.renderer.drawRect(pipX, pipY, pipSize, pipSize, toggle.fill, true);
      this.renderer.drawRect(pipX, pipY, pipSize, pipSize, toggle.border, false);

      const powColor = weapon.isPowered ? COLOR.power : COLOR.textDim;
      this.renderer.drawText('●'.repeat(weapon.powerRequired), bx + PAD, by + 34, font('xs'), powColor, 'left');

      this.renderer.drawRect(bx + PAD, chargeBarY, chargeBarW, CHARGE_H, COLOR.powerEmpty, true);
      if (weapon.maxCharge > 0) {
        const fillW = Math.round(Math.min(1, weapon.charge / weapon.maxCharge) * chargeBarW);
        const full  = weapon.charge >= weapon.maxCharge;
        if (fillW > 0) this.renderer.drawRect(bx + PAD, chargeBarY, fillW, CHARGE_H, full ? COLOR.positive : COLOR.accent, true);
      }
    }

    this.drawPowerLines(world, weapons.map(([, w]) => w.isPowered), bar.startX, bar.y, height);
  }

  /** Lines from the bottom of the WEAPONS system column to each weapon box. */
  private drawPowerLines(world: IWorld, powered: boolean[], startX: number, boxY: number, canvasH: number): void {
    const wSysIdx = playerPanelSystems(world).findIndex(({ system }) => system.type === 'WEAPONS');
    if (wSysIdx < 0) return;

    const colX   = SYSPANEL_X + wSysIdx * SYSTEM_COL_W + Math.round(SYSTEM_COL_W / 2);
    const colBot = canvasH;    // the system columns reach down to the canvas bottom
    const ctx    = this.renderer.getContext();

    for (let i = 0; i < powered.length; i++) {
      const boxCX = weaponBoxX(startX, i) + Math.round(WEAPON_BOX_W / 2);
      ctx.save();
      ctx.strokeStyle = powered[i] ? withAlpha(COLOR.power, 0.75) : withAlpha(COLOR.power, 0.25);
      ctx.lineWidth   = powered[i] ? 2 : 1;
      ctx.setLineDash(powered[i] ? [] : [4, 4]);
      ctx.beginPath();
      ctx.moveTo(colX, colBot);
      ctx.lineTo(boxCX, boxY + WEAPON_BOX_H);
      ctx.stroke();
      ctx.restore();
    }
  }
}
