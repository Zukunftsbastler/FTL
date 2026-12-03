import type { IInput } from '../../src/engine/IInput.ts';

/**
 * IInput for tests: keys in `pressed` count as just pressed, and a `click` as just clicked,
 * until `release()` is called. A consumed click is no longer reported.
 */
export class InputStub implements IInput {
  private readonly pressed = new Set<string>();
  private readonly clicked = new Set<number>();
  private mouse = { x: -1, y: -1 };

  press(code: string): this { this.pressed.add(code); return this; }
  /** Moves the mouse to (x, y) and clicks `button` (0 = left, 2 = right). */
  click(x: number, y: number, button = 0): this {
    this.mouse = { x, y };
    this.clicked.add(button);
    return this;
  }
  /** Moves the mouse without clicking (hover). */
  move(x: number, y: number): this { this.mouse = { x, y }; return this; }
  release(): void { this.pressed.clear(); this.clicked.clear(); }

  isKeyDown(code: string): boolean { return this.pressed.has(code); }
  isKeyJustPressed(code: string): boolean { return this.pressed.has(code); }
  getMousePosition(): { x: number; y: number } { return { ...this.mouse }; }
  isMouseDown(button: number): boolean { return this.clicked.has(button); }
  isMouseJustPressed(button: number): boolean { return this.clicked.has(button); }
  consumeMouse(button: number): void { this.clicked.delete(button); }
  setCursor(): void {}
}
