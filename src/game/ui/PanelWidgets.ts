import { UIRenderer } from '../../engine/ui/UIRenderer';
import {
  COLOR, CONTROL, PANEL, SPACE, baselineOffset, font, type ControlStyle,
} from '../../engine/ui/Theme';
import { drawResourceIcon, RESOURCE_ICON_SIZE, type ResourceIcon } from '../art/HudArt';
import type { IRenderer } from '../../engine/IRenderer';

/** Shared widgets of the full-screen panels (Store, Ship Overview, Star Map). */

export const PILL_H   = PANEL.pillHeight;
export const PILL_GAP = SPACE.xs + 1;
const PILL_PAD  = SPACE.sm + 1;
const PILL_FONT = font('sm', 'semibold');

/** Accent pills mark values and items; muted ones mark sold or unavailable things. */
export type PillTone = 'accent' | 'muted';

const PILL_COLORS: Record<PillTone, { fill: string; text: string }> = {
  accent: { fill: COLOR.accentDim, text: COLOR.text },
  muted:  { fill: COLOR.inset,     text: COLOR.textDim },
};

export interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export function inside(p: { x: number; y: number }, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

/** Width of the pill `drawPill` draws for this label. */
export function pillWidth(r: IRenderer, label: string): number {
  return r.measureText(label, PILL_FONT) + PILL_PAD * 2;
}

/** Label in a rounded pill, at most `maxW` wide. Returns the pill width. */
export function drawPill(
  r: IRenderer, label: string, x: number, y: number, maxW = 9999, tone: PillTone = 'accent',
): number {
  const ctx = r.getContext();
  const pw = Math.min(pillWidth(r, label), maxW);
  const colors = PILL_COLORS[tone];
  UIRenderer.drawPill(ctx, x, y, pw, PILL_H, colors.fill);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, pw - PILL_PAD / 2, PILL_H);
  ctx.clip();
  ctx.font = PILL_FONT; ctx.fillStyle = colors.text; ctx.textAlign = 'left';
  ctx.fillText(label, x + PILL_PAD, y + PILL_H / 2 + baselineOffset('sm'));
  ctx.restore();
  return pw;
}

// ── Resource tabs (pictogram + value), as in the combat HUD ──────────────────

export type ResourceItem = readonly [ResourceIcon, string];
const RES_PAD  = 6;
const RES_FONT = font('sm', 'bold');

export function resourceTabWidth(r: IRenderer, value: string): number {
  return RES_PAD * 3 + RESOURCE_ICON_SIZE + Math.max(22, r.measureText(value, RES_FONT));
}

/** One resource tab at (x, y); returns its rect. */
export function drawResourceTab(r: IRenderer, [icon, value]: ResourceItem, x: number, y: number): Rect {
  const w = resourceTabWidth(r, value);
  UIRenderer.drawPill(r.getContext(), x, y, w, PILL_H, COLOR.inset);
  drawResourceIcon(r, icon, x + RES_PAD, y + (PILL_H - RESOURCE_ICON_SIZE) / 2);
  r.drawText(value, x + RES_PAD * 2 + RESOURCE_ICON_SIZE, y + PILL_H / 2 + baselineOffset('sm'), RES_FONT, COLOR.text, 'left');
  return { x, y, w, h: PILL_H };
}

/** Row of resource tabs from `x`; returns their rects. */
export function drawResourceTabs(r: IRenderer, items: readonly ResourceItem[], x: number, y: number): Rect[] {
  return items.map((item) => {
    const rect = drawResourceTab(r, item, x, y);
    x += rect.w + PILL_GAP;
    return rect;
  });
}

/** Width of the row `drawResourceTabs` draws. */
export function resourceTabsWidth(r: IRenderer, items: readonly ResourceItem[]): number {
  return items.reduce((sum, [, v]) => sum + resourceTabWidth(r, v), 0) + Math.max(0, items.length - 1) * PILL_GAP;
}

/** Row of resource tabs ending at the right edge `right`. */
export function drawResourceTabsRight(r: IRenderer, items: readonly ResourceItem[], right: number, y: number): Rect[] {
  return drawResourceTabs(r, items, right - resourceTabsWidth(r, items), y);
}

/** Button in one of the Theme's control styles. */
export function drawButton(r: IRenderer, label: string, rect: Rect, style: ControlStyle): void {
  UIRenderer.drawControl(r.getContext(), rect.x, rect.y, rect.w, rect.h, label, style);
}

/** Panel with a title header. Content starts at `y + PANEL.headerHeight`. */
export function drawPanel(r: IRenderer, title: string, x: number, y: number, w: number, h: number): void {
  UIRenderer.drawSciFiPanel(r.getContext(), x, y, w, h, { title });
}

/** Screen title and optional subtitle, centred at the top. */
export function drawScreenTitle(r: IRenderer, title: string, subtitle?: string): void {
  const { width } = r.getCanvasSize();
  r.drawText(title, width / 2, 36, font('xl', 'bold'), COLOR.text, 'center');
  if (subtitle !== undefined) r.drawText(subtitle, width / 2, 60, font('sm'), COLOR.textMuted, 'center');
}

/** Big button at the bottom centre ("← Back to Map"), lit while the mouse is over it. */
export function drawFooterButton(r: IRenderer, label: string, mouse: { x: number; y: number }): Rect {
  const { width, height } = r.getCanvasSize();
  const rect = { x: width / 2 - 100, y: height - 52, w: 200, h: 40 };
  drawButton(r, label, rect, inside(mouse, rect) ? CONTROL.hover : CONTROL.idle);
  return rect;
}
