import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';

// ── Game-Over layout constants ─────────────────────────────────────────────────
const GO_BTN_W = 180;
const GO_BTN_H = 44;
const GO_BTN_BG     = '#200000';
const GO_BTN_BORDER = '#cc2222';
const GO_BTN_TEXT   = '#ff4444';

/** Game Over screen. Returns 'RESTART' when the button is clicked. */
export class GameOverScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(): 'RESTART' | null {
    const { renderer, input } = this;
    const { width, height } = renderer.getCanvasSize();

    renderer.clear('#000000');
    renderer.drawText(
      'GAME OVER',
      width / 2, height / 2 - 40,
      '36px monospace', '#cc2222', 'center',
    );
    renderer.drawText(
      'Your ship was destroyed.',
      width / 2, height / 2,
      '16px monospace', '#885555', 'center',
    );

    const bx = width  / 2 - GO_BTN_W / 2;
    const by = height / 2 + 30;
    renderer.drawRect(bx, by, GO_BTN_W, GO_BTN_H, GO_BTN_BG, true);
    renderer.drawRect(bx, by, GO_BTN_W, GO_BTN_H, GO_BTN_BORDER, false);
    renderer.drawText('Restart', width / 2, by + GO_BTN_H / 2 + 6, '16px monospace', GO_BTN_TEXT, 'center');

    if (input.isMouseJustPressed(0)) {
      const mouse = input.getMousePosition();
      if (
        mouse.x >= bx && mouse.x <= bx + GO_BTN_W &&
        mouse.y >= by && mouse.y <= by + GO_BTN_H
      ) {
        return 'RESTART';
      }
    }
    return null;
  }
}
