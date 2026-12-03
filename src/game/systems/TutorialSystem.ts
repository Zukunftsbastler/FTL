import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, font, lineHeight, withAlpha } from '../../engine/ui/Theme';
import { dismissTutorial } from '../logic/Tutorials';
import { Tutorial } from '../resources/TutorialState';
import { UiAnchors } from '../resources/UiAnchors';
import { TUTORIAL_TEXT_INSET, TUTORIAL_TEXT_TOP, computeTutorialLayout, tutorialPanelWidth, type TutorialLayout } from './TutorialLayout';
import type { TutorialModal } from '../resources/TutorialState';
import type { UiRect } from '../resources/UiAnchors';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

/**
 * Shows the open tutorial modal (the `Tutorial` resource) and handles its button.
 * Systems open tutorials with `showTutorial` / `enqueueTutorial` from logic/Tutorials.ts.
 *
 * Per frame:
 *   1. `handleInput(world)` first, before any other system reads the mouse: an open modal
 *      swallows all clicks.
 *   2. `draw(world)` after the scene, before `input.update()`, so the overlay stays on top.
 */
export class TutorialSystem {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  /**
   * Draw the tutorial overlay if active.  Must be called every frame
   * AFTER all game-state rendering and BEFORE `input.update()`.
   */
  draw(world: IWorld): void {
    const modal = world.resource(Tutorial).open;
    if (modal === null) return;

    const { renderer, input } = this;
    const { width, height } = renderer.getCanvasSize();
    const ctx               = renderer.getContext();

    // Resolve the anchor bounding box (may be null if not registered yet).
    const anchor = modal.anchorId !== null
      ? (world.resource(UiAnchors)[modal.anchorId] ?? null)
      : null;

    // ── Darkening overlay with optional spotlight hole ─────────────────────
    const OV = COLOR.scrimStrong;
    if (anchor !== null) {
      const PAD = 12;
      const ax = anchor.x - PAD, ay = anchor.y - PAD;
      const aw = anchor.w + PAD * 2, ah = anchor.h + PAD * 2;
      // Four rects surrounding the spotlight hole.
      renderer.drawRect(0, 0, width, ay, OV, true);
      renderer.drawRect(0, ay + ah, width, Math.max(0, height - ay - ah), OV, true);
      renderer.drawRect(0, ay, ax, ah, OV, true);
      renderer.drawRect(ax + aw, ay, Math.max(0, width - ax - aw), ah, OV, true);
      // Glowing yellow highlight border.
      ctx.save();
      ctx.strokeStyle  = COLOR.warning;
      ctx.lineWidth    = 3;
      ctx.shadowColor  = COLOR.warning;
      ctx.shadowBlur   = 14;
      ctx.strokeRect(ax, ay, aw, ah);
      ctx.restore();
    } else {
      renderer.drawRect(0, 0, width, height, OV, true);
    }

    // ── Modal dimensions ───────────────────────────────────────────────────
    const layout = this.layout(modal, anchor);
    const { x: MX, y: MY, w: MW, h: MH } = layout.panel;
    const { x: BX, y: BY, w: BW, h: BH } = layout.button;

    // ── Arrow line from modal to anchor ────────────────────────────────────
    if (anchor !== null) {
      const anchorCX = anchor.x + anchor.w / 2;
      const anchorCY = anchor.y + anchor.h / 2;
      const modalCX  = MX + MW / 2;
      const modalCY  = MY + MH / 2;

      ctx.save();
      ctx.setLineDash([8, 5]);
      ctx.strokeStyle = withAlpha(COLOR.warning, 0.55);
      ctx.lineWidth   = 2;
      ctx.beginPath();
      ctx.moveTo(modalCX, modalCY);
      ctx.lineTo(anchorCX, anchorCY);
      ctx.stroke();

      // Arrowhead at the anchor end.
      const angle = Math.atan2(anchorCY - modalCY, anchorCX - modalCX);
      const AL = 10; const AA = Math.PI / 6;
      ctx.setLineDash([]);
      ctx.strokeStyle = COLOR.warning;
      ctx.beginPath();
      ctx.moveTo(anchorCX, anchorCY);
      ctx.lineTo(anchorCX - AL * Math.cos(angle - AA), anchorCY - AL * Math.sin(angle - AA));
      ctx.moveTo(anchorCX, anchorCY);
      ctx.lineTo(anchorCX - AL * Math.cos(angle + AA), anchorCY - AL * Math.sin(angle + AA));
      ctx.stroke();
      ctx.restore();
    }

    // ── Panel styled by type ───────────────────────────────────────────────
    if (modal.type === 'CRITICAL') {
      UIRenderer.drawHazardPanel(ctx, MX, MY, MW, MH);
    } else {
      const borderColor = modal.type === 'WARNING' ? COLOR.danger : COLOR.accent;
      UIRenderer.drawSciFiPanel(ctx, MX, MY, MW, MH, { borderColor });
    }

    // ── Type badge ─────────────────────────────────────────────────────────
    const typeColor = modal.type === 'CRITICAL' ? COLOR.warning
                    : modal.type === 'WARNING'  ? COLOR.danger
                    :                             COLOR.accent;
    renderer.drawText(modal.type, MX + MW / 2, MY + 30,
      font('md', 'bold'), typeColor, 'center');
    renderer.drawLine(MX + 16, MY + 40, MX + MW - 16, MY + 40, withAlpha(typeColor, 0.35), 1);

    // ── Tutorial text (word-wrapped) ───────────────────────────────────────
    renderer.drawTextWrapped(
      modal.text,
      MX + TUTORIAL_TEXT_INSET, MY + TUTORIAL_TEXT_TOP,
      MW - TUTORIAL_TEXT_INSET * 2, lineHeight('md'),
      font('md'), COLOR.text,
    );

    // ── "UNDERSTOOD" dismiss button (clicks are handled in handleInput) ───
    const mouse   = input.getMousePosition();
    const hovered =
      mouse.x >= BX && mouse.x <= BX + BW &&
      mouse.y >= BY && mouse.y <= BY + BH;

    UIRenderer.drawBeveledButton(ctx, BX, BY, BW, BH, 'UNDERSTOOD', hovered);
  }

  /**
   * Handles clicks for the open modal. Call once at the START of every frame, before any
   * other system reads the mouse. While a modal is open it is blocking: its button is the only
   * thing that reacts, and every click is consumed so nothing underneath sees it.
   */
  handleInput(world: IWorld): void {
    const state = world.resource(Tutorial);
    if (state.open === null) return;

    const anchor = state.open.anchorId !== null ? (world.resource(UiAnchors)[state.open.anchorId] ?? null) : null;
    const { x: BX, y: BY, w: BW, h: BH } = this.layout(state.open, anchor).button;
    const mouse = this.input.getMousePosition();
    const hovered =
      mouse.x >= BX && mouse.x <= BX + BW &&
      mouse.y >= BY && mouse.y <= BY + BH;

    if (this.input.isMouseJustPressed(0) && hovered) dismissTutorial(state);
    this.input.consumeMouse(0);
    this.input.consumeMouse(2);
  }

  /** Modal panel and dismiss-button rectangles, shared by draw() and handleInput(). */
  private layout(modal: TutorialModal, anchor: UiRect | null): TutorialLayout {
    const { width, height } = this.renderer.getCanvasSize();
    const textW = tutorialPanelWidth(width) - TUTORIAL_TEXT_INSET * 2;
    const lines = this.renderer.countWrappedLines(modal.text, textW, font('md'));
    return computeTutorialLayout(width, height, lines * lineHeight('md'), anchor);
  }
}
