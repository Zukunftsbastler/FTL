import { GameStateData } from '../../../engine/GameState';
import { UIRenderer } from '../../../engine/ui/UIRenderer';
import {
  WEAPON_BOX_H,
  WEAPON_BOX_W,
  computeWeaponBar,
  weaponBoxX,
} from '../../logic/CombatLayout';
import { findPlayerShip } from '../../logic/ShipQueries';
import { SYSPANEL_X, SYSTEM_COL_W } from '../PowerSystem';
import { weaponDisplayName } from './WeaponName';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { PowerSystem } from '../PowerSystem';
import type { TargetingSystem } from '../TargetingSystem';

const NAME_FONT        = '11px monospace';
const NAME_COLOR       = '#ccddff';
const CHARGE_FILL      = '#33aaff';
const CHARGE_EMPTY     = '#223344';
const CHARGE_H         = 6;
const POWERED_COLOR    = '#44ee44';
const UNPOWERED_COLOR  = '#555566';
const PAD              = 8;

/**
 * Weapon boxes at the bottom centre (name, power, charge bar, selection highlight) and the
 * power lines from the WEAPONS system column to each box. Clicks: TargetingSystem.
 */
export class WeaponBarRenderSystem {
  private readonly renderer: IRenderer;
  private readonly targetingSystem: TargetingSystem;
  private readonly powerSystem: PowerSystem;

  constructor(renderer: IRenderer, targetingSystem: TargetingSystem, powerSystem: PowerSystem) {
    this.renderer        = renderer;
    this.targetingSystem = targetingSystem;
    this.powerSystem     = powerSystem;
  }

  update(world: IWorld): void {
    const weapons = this.targetingSystem.getPlayerWeapons(world);
    if (weapons.length === 0) return;

    const { width, height } = this.renderer.getCanvasSize();
    const bar = computeWeaponBar(weapons.length, width, height);
    GameStateData.uiAnchors['weapons'] = { x: bar.startX, y: bar.y, w: bar.totalW, h: WEAPON_BOX_H };

    const selected   = this.targetingSystem.getSelectedWeaponEntity();
    const chargeBarY = bar.y + WEAPON_BOX_H - PAD - CHARGE_H;
    const chargeBarW = WEAPON_BOX_W - PAD * 2;
    const ctx        = this.renderer.getContext();

    for (let i = 0; i < weapons.length; i++) {
      const [entity, weapon] = weapons[i];
      const bx = weaponBoxX(bar.startX, i);
      const by = bar.y;
      GameStateData.uiAnchors[`weapon_${weapon.templateId}`] = { x: bx, y: by, w: WEAPON_BOX_W, h: WEAPON_BOX_H };

      UIRenderer.drawSciFiPanel(ctx, bx, by, WEAPON_BOX_W, WEAPON_BOX_H, {
        lightBg:     weapon.isPowered,
        borderColor: entity === selected ? '#00ddff' : '#ffffff',
        alpha:       weapon.isPowered ? 0.95 : 0.80,
      });

      const textColor = weapon.isPowered ? '#001830' : NAME_COLOR;
      this.renderer.drawText(weaponDisplayName(weapon.templateId), bx + PAD, by + 16, NAME_FONT, textColor, 'left');

      // Power toggle indicator, top-right.
      const pipSize = 10;
      const pipX = bx + WEAPON_BOX_W - PAD - pipSize;
      const pipY = by + PAD;
      this.renderer.drawRect(pipX, pipY, pipSize, pipSize, weapon.userPowered ? POWERED_COLOR : '#442222', true);
      this.renderer.drawRect(pipX, pipY, pipSize, pipSize, weapon.userPowered ? '#aaffaa' : '#664444', false);

      const powColor = weapon.isPowered ? POWERED_COLOR : UNPOWERED_COLOR;
      this.renderer.drawText('●'.repeat(weapon.powerRequired), bx + PAD, by + 32, NAME_FONT, powColor, 'left');

      this.renderer.drawRect(bx + PAD, chargeBarY, chargeBarW, CHARGE_H, CHARGE_EMPTY, true);
      if (weapon.maxCharge > 0) {
        const fillW = Math.round((weapon.charge / weapon.maxCharge) * chargeBarW);
        if (fillW > 0) this.renderer.drawRect(bx + PAD, chargeBarY, fillW, CHARGE_H, CHARGE_FILL, true);
      }
    }

    this.drawPowerLines(world, weapons.map(([, w]) => w.isPowered), bar.startX, bar.y, height);
  }

  /** Lines from the bottom of the WEAPONS system column to each weapon box. */
  private drawPowerLines(world: IWorld, powered: boolean[], startX: number, boxY: number, canvasH: number): void {
    const player = findPlayerShip(world);
    if (player === null) return;
    const wSysIdx = this.powerSystem.getPlayerSystems(world, player.entity).findIndex((s) => s.type === 'WEAPONS');
    if (wSysIdx < 0) return;

    const colX   = SYSPANEL_X + wSysIdx * SYSTEM_COL_W + Math.round(SYSTEM_COL_W / 2);
    const colBot = canvasH;    // the system columns reach down to the canvas bottom
    const ctx    = this.renderer.getContext();

    for (let i = 0; i < powered.length; i++) {
      const boxCX = weaponBoxX(startX, i) + Math.round(WEAPON_BOX_W / 2);
      ctx.save();
      ctx.strokeStyle = powered[i] ? 'rgba(51,255,20,0.75)' : 'rgba(30,60,30,0.5)';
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
