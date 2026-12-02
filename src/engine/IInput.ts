/** Public contract for the Input system. Poll this each frame — do not attach DOM listeners in game logic. */
export interface IInput {
  /** Returns true every frame the key is held down. Key codes follow the KeyboardEvent.code spec (e.g. 'Space', 'KeyW'). */
  isKeyDown(keyCode: string): boolean;

  /** Returns true ONLY on the single frame the key first went down. */
  isKeyJustPressed(keyCode: string): boolean;

  /** Returns the current mouse position relative to the canvas top-left corner. */
  getMousePosition(): { x: number; y: number };

  /** Returns true every frame the given mouse button is held. 0 = left, 2 = right. */
  isMouseDown(button: number): boolean;

  /**
   * Returns true ONLY on the single frame the mouse button was first pressed,
   * and only until some system has claimed the click via `consumeMouse`.
   */
  isMouseJustPressed(button: number): boolean;

  /**
   * Claims this frame's click of the given button. Afterwards `isMouseJustPressed(button)`
   * returns false for every later reader in the same frame. A system that handles a click
   * (a HUD button, a modal) calls this so systems further down the frame do not react too.
   */
  consumeMouse(button: number): void;

  /** Sets the CSS cursor on the game canvas. Call every frame from systems; reset to 'default' at frame start. */
  setCursor(type: string): void;
}
