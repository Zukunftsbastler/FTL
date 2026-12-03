import type { IInput } from '../../src/engine/IInput.ts';

/** IInput for tests: keys in `pressed` count as just pressed until `release()` is called. */
export class InputStub implements IInput {
  private readonly pressed = new Set<string>();

  press(code: string): this { this.pressed.add(code); return this; }
  release(): void { this.pressed.clear(); }

  isKeyDown(code: string): boolean { return this.pressed.has(code); }
  isKeyJustPressed(code: string): boolean { return this.pressed.has(code); }
  getMousePosition(): { x: number; y: number } { return { x: -1, y: -1 }; }
  isMouseDown(): boolean { return false; }
  isMouseJustPressed(): boolean { return false; }
  consumeMouse(): void {}
  setCursor(): void {}
}
