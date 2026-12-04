import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, SPACE, baselineOffset, font } from '../../engine/ui/Theme';
import { drawCrewFigure, drawResourcePack, drawWeaponSprite } from '../art/ArtSprites';
import type { ResourcePackKind } from '../art/ItemArt';
import { weaponDisplayName } from '../systems/render/WeaponName';
import { drawButton, inside } from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { Reward } from '../logic/RewardGenerator';

// ── Modal layout constants ─────────────────────────────────────────────────────
const MODAL_W = 480;
const MODAL_H = 396;
const BTN_W   = 210;
const BTN_H   = 40;
const ROW_FONT = font('md');
const VAL_FONT = font('md', 'semibold');

/** Illustrated reward modal over the frozen combat scene. Returns 'COLLECT' on click. */
export class VictoryScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(reward: Reward, crewKill: boolean): 'COLLECT' | null {
    const { renderer, input } = this;
    const ctx = renderer.getContext();

    const { width, height } = renderer.getCanvasSize();
    const mx = Math.round((width  - MODAL_W) / 2);
    const my = Math.round((height - MODAL_H) / 2);

    UIRenderer.drawSciFiPanel(ctx, mx, my, MODAL_W, MODAL_H, { borderColor: COLOR.positive });

    renderer.drawText('VICTORY', width / 2, my + 38, font('xl', 'bold'), COLOR.positive, 'center');
    const subText = crewKill ? 'Enemy crew eliminated  (+25% scrap)' : 'Enemy ship destroyed';
    renderer.drawText(subText, width / 2, my + 60, font('sm'), COLOR.textMuted, 'center');
    renderer.drawLine(mx + SPACE.md, my + 72, mx + MODAL_W - SPACE.md, my + 72, COLOR.divider, 1);

    // ── Resource loot tiles (2×2 grid with full-colour item SVGs) ────────────
    const tileW = (MODAL_W - SPACE.xl * 2 - SPACE.sm) / 2;
    const tileH = 42;
    const resItems: ReadonlyArray<[ResourcePackKind, string, number, string]> = [
      ['scrap',      'Scrap',       reward.scrap,      COLOR.scrap],
      ['fuel',       'Fuel',        reward.fuel,       COLOR.text],
      ['missiles',   'Missiles',    reward.missiles,   COLOR.text],
      ['droneParts', 'Drone Parts', reward.droneParts, COLOR.text],
    ];
    let ly = my + 86;
    resItems.forEach(([kind, label, amount, valCol], i) => {
      const tx = mx + SPACE.xl + (i % 2) * (tileW + SPACE.sm);
      const ty = ly + Math.floor(i / 2) * (tileH + SPACE.sm);
      renderer.drawRect(tx, ty, tileW, tileH, COLOR.inset, true);
      renderer.drawRect(tx, ty, tileW, tileH, COLOR.divider, false);
      drawResourcePack(renderer, kind, Math.max(1, amount), tx + 6, ty + 7, 28);
      renderer.drawText(label, tx + 42, ty + tileH / 2 + baselineOffset('sm'), ROW_FONT, COLOR.textMuted, 'left');
      renderer.drawText(`+${amount}`, tx + tileW - 10, ty + tileH / 2 + baselineOffset('md'), VAL_FONT, valCol, 'right');
    });
    ly += 2 * (tileH + SPACE.sm) + SPACE.sm;

    // ── Bonus weapon loot card ───────────────────────────────────────────────
    if (reward.weaponId !== undefined) {
      const cardW = MODAL_W - SPACE.xl * 2;
      const cardH = 48;
      const cx = mx + SPACE.xl;
      renderer.drawRect(cx, ly, cardW, cardH, COLOR.inset, true);
      renderer.drawRect(cx, ly, cardW, cardH, COLOR.warning, false);
      drawWeaponSprite(renderer, reward.weaponId, 'ready', cx + 10, ly + 12, 48, 24);
      renderer.drawText('SALVAGED WEAPON', cx + 70, ly + 18, font('xs', 'bold'), COLOR.warning, 'left');
      renderer.drawText(weaponDisplayName(reward.weaponId), cx + 70, ly + 36, VAL_FONT, COLOR.text, 'left');
      ly += cardH + SPACE.sm;
    }

    // ── Bonus rescued crew card ──────────────────────────────────────────────
    if (reward.newCrew !== undefined) {
      const cardW = MODAL_W - SPACE.xl * 2;
      const cardH = 48;
      const cx = mx + SPACE.xl;
      renderer.drawRect(cx, ly, cardW, cardH, COLOR.inset, true);
      renderer.drawRect(cx, ly, cardW, cardH, COLOR.positive, false);
      const px = cx + 8, py = ly + 7, ps = 34;
      renderer.drawRect(px, py, ps, ps, COLOR.panelBottom, true);
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, ps, ps);
      ctx.clip();
      drawCrewFigure(renderer, reward.newCrew.race, 'PLAYER', 0, px + ps / 2, py + 56, 1.45);
      ctx.restore();
      renderer.drawText('NEW CREW MEMBER', cx + 54, ly + 18, font('xs', 'bold'), COLOR.positive, 'left');
      renderer.drawText(`${reward.newCrew.name} (${reward.newCrew.race})`, cx + 54, ly + 36, VAL_FONT, COLOR.text, 'left');
    }

    const button = { x: width / 2 - BTN_W / 2, y: my + MODAL_H - BTN_H - 18, w: BTN_W, h: BTN_H };
    const mouse  = input.getMousePosition();
    drawButton(renderer, 'Collect & Jump', button, inside(mouse, button) ? CONTROL.selected : CONTROL.confirm);

    return input.isMouseJustPressed(0) && inside(mouse, button) ? 'COLLECT' : null;
  }
}
