import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { Reward } from '../logic/RewardGenerator';

// ── Modal layout constants ─────────────────────────────────────────────────────
const MODAL_W = 440;
const MODAL_H = 340;
const MODAL_BG      = 'rgba(4,10,20,0.96)';
const MODAL_BORDER  = '#44aaff';
const TITLE_COLOR   = '#88ddff';
const TEXT_COLOR    = '#aabbcc';
const VAL_COLOR     = '#eef';
const BTN_W         = 200;
const BTN_H         = 40;
const BTN_COLOR     = '#0a2a0a';
const BTN_BORDER    = '#44cc44';
const BTN_TEXT_COL  = '#44ff44';

/** Reward modal over the frozen combat scene. Returns 'COLLECT' when the button is clicked. */
export class VictoryScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(reward: Reward, crewKill: boolean): 'COLLECT' | null {
    const { renderer, input } = this;

    const { width, height } = renderer.getCanvasSize();
    const mx = (width  - MODAL_W) / 2;
    const my = (height - MODAL_H) / 2;

    // Modal background.
    renderer.drawRect(mx, my, MODAL_W, MODAL_H, MODAL_BG, true);
    renderer.drawRect(mx, my, MODAL_W, MODAL_H, MODAL_BORDER, false);

    // Title.
    renderer.drawText('VICTORY', width / 2, my + 36, '22px monospace', TITLE_COLOR, 'center');
    const subText = crewKill ? 'Enemy crew eliminated  (+25% scrap)' : 'Enemy ship destroyed';
    renderer.drawText(subText, width / 2, my + 58, '13px monospace', TEXT_COLOR, 'center');

    // Divider.
    renderer.drawLine(mx + 12, my + 66, mx + MODAL_W - 12, my + 66, '#334466', 1);

    // Loot list.
    let ly = my + 90;
    const lx = mx + 24;
    const LINE_H = 24;

    renderer.drawText('SCRAP:',      lx,           ly, '13px monospace', TEXT_COLOR, 'left');
    renderer.drawText(`${reward.scrap}`, mx + MODAL_W - 24, ly, '13px monospace', VAL_COLOR, 'right');
    ly += LINE_H;

    renderer.drawText('FUEL:',       lx, ly, '13px monospace', TEXT_COLOR, 'left');
    renderer.drawText(`${reward.fuel}`,  mx + MODAL_W - 24, ly, '13px monospace', VAL_COLOR, 'right');
    ly += LINE_H;

    renderer.drawText('MISSILES:',   lx, ly, '13px monospace', TEXT_COLOR, 'left');
    renderer.drawText(`${reward.missiles}`, mx + MODAL_W - 24, ly, '13px monospace', VAL_COLOR, 'right');
    ly += LINE_H;

    renderer.drawText('DRONE PARTS:', lx, ly, '13px monospace', TEXT_COLOR, 'left');
    renderer.drawText(`${reward.droneParts}`, mx + MODAL_W - 24, ly, '13px monospace', VAL_COLOR, 'right');
    ly += LINE_H;

    if (reward.weaponId !== undefined) {
      renderer.drawText('WEAPON:', lx, ly, '13px monospace', '#ffdd44', 'left');
      renderer.drawText(reward.weaponId, mx + MODAL_W - 24, ly, '13px monospace', '#ffee88', 'right');
      ly += LINE_H;
    }

    if (reward.newCrew !== undefined) {
      renderer.drawText('NEW CREW:', lx, ly, '13px monospace', '#44eeaa', 'left');
      renderer.drawText(
        `${reward.newCrew.name} (${reward.newCrew.race})`,
        mx + MODAL_W - 24, ly, '13px monospace', '#88ffcc', 'right',
      );
    }

    // "Collect & Jump" button.
    const bx = width / 2 - BTN_W / 2;
    const by = my + MODAL_H - BTN_H - 20;
    renderer.drawRect(bx, by, BTN_W, BTN_H, BTN_COLOR, true);
    renderer.drawRect(bx, by, BTN_W, BTN_H, BTN_BORDER, false);
    renderer.drawText('Collect & Jump', width / 2, by + BTN_H / 2 + 5, '14px monospace', BTN_TEXT_COL, 'center');

    if (input.isMouseJustPressed(0)) {
      const mouse = input.getMousePosition();
      if (
        mouse.x >= bx && mouse.x <= bx + BTN_W &&
        mouse.y >= by && mouse.y <= by + BTN_H
      ) {
        return 'COLLECT';
      }
    }
    return null;
  }
}
