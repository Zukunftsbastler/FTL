import { UIRenderer } from '../../engine/ui/UIRenderer';
import type { IRenderer } from '../../engine/IRenderer';

/** Shared widgets of the light "floating panel" screens (Store, Ship Overview). */

export const PILL_H   = 24;
export const PILL_GAP = 5;
const PILL_PAD = 9;
const PILL_FONT = '12px monospace';

export const TITLE_F  = '20px monospace';
export const HEADER_F = '13px monospace';
export const ROW_F    = '12px monospace';
export const DIM_COLOR = '#445566';

export interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export function inside(p: { x: number; y: number }, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

/** Label in a rounded pill, at most `maxW` wide. Returns the pill width. */
export function drawPill(r: IRenderer, label: string, x: number, y: number, maxW = 9999, color = '#00ccdd'): number {
  const ctx = r.getContext();
  ctx.font = PILL_FONT;
  const pw = Math.min(ctx.measureText(label).width + PILL_PAD * 2, maxW);
  UIRenderer.drawPill(ctx, x, y, pw, PILL_H, color);
  ctx.font = PILL_FONT; ctx.fillStyle = '#001820'; ctx.textAlign = 'left';
  ctx.fillText(label, x + PILL_PAD, y + PILL_H / 2 + 5);
  return pw;
}

/** Row of pills ending at the right edge `right`, at height `y`. */
export function drawPillsRightAligned(r: IRenderer, labels: string[], right: number, y: number): void {
  const ctx = r.getContext();
  ctx.font = PILL_FONT;
  const widths = labels.map((t) => ctx.measureText(t).width + PILL_PAD * 2);
  let x = right - widths.reduce((s, w) => s + w, 0) - (labels.length - 1) * PILL_GAP;
  labels.forEach((label, i) => { drawPill(r, label, x, y); x += widths[i] + PILL_GAP; });
}

export interface ButtonStyle { readonly bg: string; readonly border: string; readonly text: string }

export const BUTTON_DISABLED: ButtonStyle = { bg: '#141414', border: '#2a2a2a', text: '#444444' };

export function drawButton(r: IRenderer, label: string, rect: Rect, style: ButtonStyle): void {
  r.drawRect(rect.x, rect.y, rect.w, rect.h, style.bg, true);
  r.drawRect(rect.x, rect.y, rect.w, rect.h, style.border, false);
  r.drawText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 5, '12px monospace', style.text, 'center');
}

/** Light panel with a centred header and divider. */
export function drawPanel(r: IRenderer, title: string, x: number, y: number, w: number, h: number): void {
  UIRenderer.drawSciFiPanel(r.getContext(), x, y, w, h, { lightBg: true, borderColor: '#ffffff', alpha: 0.93 });
  r.drawText(title, x + w / 2, y + 18, HEADER_F, '#001830', 'center');
  r.drawLine(x + 6, y + 25, x + w - 6, y + 25, '#bbccdd', 1);
}

/** Big floating button at the bottom centre ("← Back to Map"). */
export function drawFooterButton(r: IRenderer, label: string): Rect {
  const { width, height } = r.getCanvasSize();
  const rect = { x: width / 2 - 90, y: height - 48, w: 180, h: 38 };
  UIRenderer.drawSciFiPanel(r.getContext(), rect.x, rect.y, rect.w, rect.h, { lightBg: true, borderColor: '#ffffff', alpha: 0.95 });
  r.drawText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 6, 'bold 12px monospace', '#001830', 'center');
  return rect;
}
