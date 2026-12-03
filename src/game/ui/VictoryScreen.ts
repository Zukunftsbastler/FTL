import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, SPACE, font } from '../../engine/ui/Theme';
import { weaponDisplayName } from '../systems/render/WeaponName';
import { drawButton, inside } from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { Reward } from '../logic/RewardGenerator';

// ── Modal layout constants ─────────────────────────────────────────────────────
const MODAL_W = 440;
const MODAL_H = 340;
const BTN_W   = 200;
const BTN_H   = 40;
const LINE_H  = 24;
const ROW_FONT = font('md');
const VAL_FONT = font('md', 'semibold');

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
    const mx = Math.round((width  - MODAL_W) / 2);
    const my = Math.round((height - MODAL_H) / 2);

    UIRenderer.drawSciFiPanel(renderer.getContext(), mx, my, MODAL_W, MODAL_H, { borderColor: COLOR.positive });

    renderer.drawText('VICTORY', width / 2, my + 40, font('xl', 'bold'), COLOR.positive, 'center');
    const subText = crewKill ? 'Enemy crew eliminated  (+25% scrap)' : 'Enemy ship destroyed';
    renderer.drawText(subText, width / 2, my + 62, font('sm'), COLOR.textMuted, 'center');
    renderer.drawLine(mx + SPACE.md, my + 74, mx + MODAL_W - SPACE.md, my + 74, COLOR.divider, 1);

    let ly = my + 100;
    const lx = mx + SPACE.xl;
    const rx = mx + MODAL_W - SPACE.xl;
    const row = (label: string, value: string, labelColor: string = COLOR.textMuted, valueColor: string = COLOR.text): void => {
      renderer.drawText(label, lx, ly, ROW_FONT, labelColor, 'left');
      renderer.drawText(value, rx, ly, VAL_FONT, valueColor, 'right');
      ly += LINE_H;
    };

    row('Scrap', `${reward.scrap}`, COLOR.textMuted, COLOR.scrap);
    row('Fuel', `${reward.fuel}`);
    row('Missiles', `${reward.missiles}`);
    row('Drone parts', `${reward.droneParts}`);
    if (reward.weaponId !== undefined) row('Weapon', weaponDisplayName(reward.weaponId), COLOR.warning, COLOR.warning);
    if (reward.newCrew !== undefined) {
      row('New crew', `${reward.newCrew.name} (${reward.newCrew.race})`, COLOR.positive, COLOR.positive);
    }

    const button = { x: width / 2 - BTN_W / 2, y: my + MODAL_H - BTN_H - 20, w: BTN_W, h: BTN_H };
    const mouse  = input.getMousePosition();
    drawButton(renderer, 'Collect & Jump', button, inside(mouse, button) ? CONTROL.selected : CONTROL.confirm);

    return input.isMouseJustPressed(0) && inside(mouse, button) ? 'COLLECT' : null;
  }
}
