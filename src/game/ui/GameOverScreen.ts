import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, font } from '../../engine/ui/Theme';
import { drawButton, inside } from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';

const GO_BTN_W = 180;
const GO_BTN_H = 44;
const PLATE_W  = 560;

/** How a run ended: the ship or crew was lost, or the flagship was destroyed. */
export type RunEnd = 'LOST' | 'WON';

/** End-of-run screen (lost or won). Returns 'RESTART' when the button is clicked. */
export class GameOverScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(end: RunEnd): 'RESTART' | null {
    const { renderer, input } = this;
    const { width, height } = renderer.getCanvasSize();

    renderer.clear(COLOR.backdrop);
    const won = end === 'WON';
    UIRenderer.drawSciFiPanel(renderer.getContext(), width / 2 - PLATE_W / 2, height / 2 - 110, PLATE_W, 220,
      { borderColor: won ? COLOR.positive : COLOR.danger });
    renderer.drawText(won ? 'VICTORY' : 'GAME OVER', width / 2, height / 2 - 40, font('xxl', 'bold'),
      won ? COLOR.positive : COLOR.danger, 'center');
    renderer.drawText(won ? 'The flagship is destroyed. Your crew made it through.' : 'Your ship was destroyed.',
      width / 2, height / 2, font('md'), COLOR.textMuted, 'center');

    const button = { x: width / 2 - GO_BTN_W / 2, y: height / 2 + 30, w: GO_BTN_W, h: GO_BTN_H };
    const mouse  = input.getMousePosition();
    const idle = won ? CONTROL.confirm : CONTROL.danger;
    drawButton(renderer, won ? 'New run' : 'Restart', button, inside(mouse, button) ? CONTROL.hover : idle);

    return input.isMouseJustPressed(0) && inside(mouse, button) ? 'RESTART' : null;
  }
}
