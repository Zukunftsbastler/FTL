import type { UiRect } from '../resources/UiAnchors';

/** Modal panel and its dismiss button. */
export interface TutorialLayout {
  readonly panel:  UiRect;
  readonly button: UiRect;
}

const MAX_W       = 620;
/** Title and divider above the text; button and margins below it. */
const HEADER_H    = 58;
const TEXT_GAP    = 20;
const BUTTON_W    = 210;
const BUTTON_H    = 44;
const BUTTON_PAD  = 16;
/** Least distance to the screen edge and to the highlighted element (its glow included). */
const EDGE        = 20;
const ANCHOR_PAD  = 24;

/** Horizontal inset of the text inside the panel. */
export const TUTORIAL_TEXT_INSET = 22;
/** Y of the first text line, relative to the panel top. */
export const TUTORIAL_TEXT_TOP = HEADER_H;

/** The modal's width on a screen `screenW` wide. */
export function tutorialPanelWidth(screenW: number): number {
  return Math.min(MAX_W, screenW - EDGE * 2);
}

function overlaps(a: UiRect, b: UiRect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Size and place the tutorial modal: as tall as its text needs, centred on the screen
 * unless that would cover the element it explains; then beside it (below, above, right,
 * left — the first that fits on screen without covering it).
 */
export function computeTutorialLayout(
  screenW: number, screenH: number, textH: number, anchor: UiRect | null,
): TutorialLayout {
  const w = tutorialPanelWidth(screenW);
  const h = HEADER_H + textH + TEXT_GAP + BUTTON_H + BUTTON_PAD;
  const clampX = (x: number): number => Math.round(Math.max(EDGE, Math.min(screenW - EDGE - w, x)));
  const clampY = (y: number): number => Math.round(Math.max(EDGE, Math.min(screenH - EDGE - h, y)));

  const centred: UiRect = { x: clampX((screenW - w) / 2), y: clampY((screenH - h) / 2), w, h };
  let panel = centred;
  if (anchor !== null) {
    const keepOut: UiRect = {
      x: anchor.x - ANCHOR_PAD, y: anchor.y - ANCHOR_PAD, w: anchor.w + ANCHOR_PAD * 2, h: anchor.h + ANCHOR_PAD * 2,
    };
    const midX = anchor.x + anchor.w / 2 - w / 2;
    const midY = anchor.y + anchor.h / 2 - h / 2;
    const candidates: UiRect[] = [
      centred,
      { x: clampX(midX), y: clampY(keepOut.y + keepOut.h), w, h },
      { x: clampX(midX), y: clampY(keepOut.y - h), w, h },
      { x: clampX(keepOut.x + keepOut.w), y: clampY(midY), w, h },
      { x: clampX(keepOut.x - w), y: clampY(midY), w, h },
    ];
    panel = candidates.find((c) => !overlaps(c, keepOut)) ?? centred;
  }

  const button: UiRect = {
    x: Math.round(panel.x + panel.w / 2 - BUTTON_W / 2),
    y: panel.y + panel.h - BUTTON_H - BUTTON_PAD,
    w: BUTTON_W,
    h: BUTTON_H,
  };
  return { panel, button };
}
