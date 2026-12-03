import { AssetLoader } from '../utils/AssetLoader';
import { COLOR, SPACE, font as themeFont, lineHeight as themeLineHeight } from './ui/Theme';
import type { IRenderer } from './IRenderer';

/** Tooltips wrap at this width (CSS px). */
const TOOLTIP_MAX_W = 320;

/** Canvas 2D implementation of IRenderer. Constructed once in main.ts and passed to UI/render systems. */
export class Renderer implements IRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** Logical size of the canvas (CSS pixels at view scale 1). All game coordinates use this space. */
  private cssWidth: number;
  private cssHeight: number;
  /** Backing-store pixels per CSS pixel (2 on Retina screens). */
  private pixelRatio = 1;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx       = ctx;
    this.cssWidth  = ctx.canvas.width;
    this.cssHeight = ctx.canvas.height;
  }

  /**
   * Sizes the canvas for the display. Game code works in a logical size (`logicalW × logicalH`)
   * that is shown at `viewScale` window CSS pixels per logical pixel (see engine/Viewport);
   * the backing store gets `dpr` device pixels per CSS pixel, so lines and text stay sharp on
   * HiDPI screens. Call on startup and on every window resize.
   * (Resizing a canvas resets its context state, so the transform is re-applied here.)
   */
  resize(logicalW: number, logicalH: number, dpr: number, viewScale: number = 1): void {
    const canvas = this.ctx.canvas;
    const cssW   = logicalW * viewScale;
    const cssH   = logicalH * viewScale;
    this.cssWidth   = logicalW;
    this.cssHeight  = logicalH;
    this.pixelRatio = dpr;
    canvas.width        = Math.round(cssW * dpr);
    canvas.height       = Math.round(cssH * dpr);
    canvas.style.width  = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const k = dpr * viewScale;
    this.ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  /** Backing-store pixels per CSS pixel currently in use. */
  getPixelRatio(): number {
    return this.pixelRatio;
  }

  clear(hexColor: string): void {
    this.ctx.fillStyle = hexColor;
    this.ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
  }

  drawRect(
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
    filled = true,
  ): void {
    if (filled) {
      this.ctx.fillStyle = color;
      this.ctx.fillRect(x, y, width, height);
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth   = 1;
      this.ctx.strokeRect(x, y, width, height);
    }
  }

  drawSprite(
    assetId: string,
    x: number,
    y: number,
    width?: number,
    height?: number,
    rotation?: number,
  ): void {
    const image = AssetLoader.getImage(assetId);
    if (image === undefined) {
      console.warn(`Renderer.drawSprite: asset '${assetId}' not found in registry.`);
      return;
    }

    const w = width ?? image.naturalWidth;
    const h = height ?? image.naturalHeight;

    if (rotation !== undefined && rotation !== 0) {
      this.ctx.save();
      this.ctx.translate(x + w / 2, y + h / 2);
      this.ctx.rotate(rotation);
      this.ctx.drawImage(image, -w / 2, -h / 2, w, h);
      this.ctx.restore();
    } else {
      this.ctx.drawImage(image, x, y, w, h);
    }
  }

  drawText(
    text: string,
    x: number,
    y: number,
    font: string,
    color: string,
    align: 'left' | 'center' | 'right' = 'left',
  ): void {
    this.ctx.font = font;
    this.ctx.fillStyle = color;
    this.ctx.textAlign = align;
    this.ctx.fillText(text, x, y);
  }

  drawCircle(
    x: number,
    y: number,
    radius: number,
    color: string,
    filled = true,
    lineWidth = 1,
  ): void {
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (filled) {
      this.ctx.fillStyle = color;
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = lineWidth;
      this.ctx.stroke();
    }
  }

  getCanvasSize(): { width: number; height: number } {
    return { width: this.cssWidth, height: this.cssHeight };
  }

  drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    lineWidth = 1,
  ): void {
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth   = lineWidth;
    this.ctx.stroke();
  }

  drawEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    filled = true,
    lineWidth = 1,
  ): void {
    this.ctx.beginPath();
    this.ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    if (filled) {
      this.ctx.fillStyle = color;
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth   = lineWidth;
      this.ctx.stroke();
    }
  }

  drawPolygon(
    points: ReadonlyArray<{ x: number; y: number }>,
    color: string,
    filled = true,
    lineWidth = 1,
  ): void {
    if (points.length < 2) return;
    this.ctx.beginPath();
    this.ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      this.ctx.lineTo(points[i].x, points[i].y);
    }
    this.ctx.closePath();
    if (filled) {
      this.ctx.fillStyle = color;
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth   = lineWidth;
      this.ctx.stroke();
    }
  }

  countWrappedLines(text: string, maxWidth: number, font: string): number {
    this.ctx.font = font;
    return this.wrapLines(text, maxWidth).length;
  }

  measureText(text: string, font: string): number {
    this.ctx.font = font;
    return this.ctx.measureText(text).width;
  }

  drawTextWrapped(
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    font: string,
    color: string,
    align: 'left' | 'center' | 'right' = 'left',
  ): number {
    this.ctx.font      = font;
    this.ctx.fillStyle = color;
    this.ctx.textAlign = align;

    let currentY = y;
    for (const line of this.wrapLines(text, maxWidth)) {
      this.ctx.fillText(line, x, currentY);
      currentY += lineHeight;
    }
    return currentY;
  }

  drawTooltipCard(x: number, y: number, title: string, lines: readonly string[]): void {
    const TITLE_FONT = themeFont('sm', 'bold');
    const LINE_FONT  = themeFont('sm');
    const PAD_X   = 10;
    const PAD_TOP = 8;
    const PAD_BOT = 8;
    const TITLE_H = 18;
    const SEP_GAP = 4;
    const LINE_H  = themeLineHeight('sm');

    // Long detail lines wrap at the tooltip width.
    this.ctx.font = LINE_FONT;
    const wrapped = lines.flatMap((line) => this.wrapLines(line, TOOLTIP_MAX_W));
    let maxW = Math.max(0, ...wrapped.map((line) => this.ctx.measureText(line).width));
    this.ctx.font = TITLE_FONT;
    maxW = Math.max(maxW, this.ctx.measureText(title).width);
    const boxH = PAD_TOP + TITLE_H + SEP_GAP + wrapped.length * LINE_H + PAD_BOT;
    const boxW = maxW + PAD_X * 2;

    const { bx, by } = this.placeTooltip(x, y, boxW, boxH);

    // Background.
    this.ctx.fillStyle = COLOR.panelBottom;
    this.ctx.fillRect(bx, by, boxW, boxH);
    // Border.
    this.ctx.strokeStyle = COLOR.border;
    this.ctx.lineWidth   = 1;
    this.ctx.strokeRect(bx, by, boxW, boxH);

    // Title.
    this.ctx.font      = TITLE_FONT;
    this.ctx.fillStyle = COLOR.text;
    this.ctx.textAlign = 'left';
    this.ctx.fillText(title, bx + PAD_X, by + PAD_TOP + TITLE_H - 3);

    // Separator.
    const sepY = by + PAD_TOP + TITLE_H + 2;
    this.ctx.beginPath();
    this.ctx.strokeStyle = COLOR.divider;
    this.ctx.moveTo(bx + 4, sepY);
    this.ctx.lineTo(bx + boxW - 4, sepY);
    this.ctx.stroke();

    // Detail lines.
    this.ctx.font      = LINE_FONT;
    this.ctx.fillStyle = COLOR.textMuted;
    for (let i = 0; i < wrapped.length; i++) {
      this.ctx.fillText(wrapped[i], bx + PAD_X, sepY + SEP_GAP + LINE_H * (i + 1) - 2);
    }
  }

  drawCanvas(canvas: HTMLCanvasElement, x: number, y: number, width?: number, height?: number): void {
    if (width === undefined || height === undefined) this.ctx.drawImage(canvas, x, y);
    else this.ctx.drawImage(canvas, x, y, width, height);
  }

  drawCanvasRotated(canvas: HTMLCanvasElement, cx: number, cy: number, width: number, height: number, angle: number): void {
    this.ctx.save();
    this.ctx.translate(cx, cy);
    this.ctx.rotate(angle);
    this.ctx.drawImage(canvas, -width / 2, -height / 2, width, height);
    this.ctx.restore();
  }

  getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  drawTooltip(x: number, y: number, text: string): void {
    const PAD_X  = SPACE.sm;
    const PAD_Y  = SPACE.xs + 2;
    const LINE_H = themeLineHeight('sm');

    this.ctx.font = themeFont('sm');
    const lines = this.wrapLines(text, TOOLTIP_MAX_W);
    if (lines.length === 0) return;
    const textW = Math.max(...lines.map((l) => this.ctx.measureText(l).width));
    const boxW  = textW + PAD_X * 2;
    const boxH  = lines.length * LINE_H + PAD_Y * 2;
    const { bx, by } = this.placeTooltip(x, y, boxW, boxH);

    this.ctx.fillStyle = COLOR.panelBottom;
    this.ctx.fillRect(bx, by, boxW, boxH);
    this.ctx.strokeStyle = COLOR.border;
    this.ctx.lineWidth   = 1;
    this.ctx.strokeRect(bx, by, boxW, boxH);

    this.ctx.fillStyle = COLOR.text;
    this.ctx.textAlign = 'left';
    lines.forEach((line, k) => {
      this.ctx.fillText(line, bx + PAD_X, by + PAD_Y + LINE_H * (k + 1) - 5);
    });
  }

  /**
   * Places a tooltip box next to the cursor: right of it and above, flipped left or below when
   * it would leave the canvas, and clamped inside the canvas.
   */
  private placeTooltip(x: number, y: number, boxW: number, boxH: number): { bx: number; by: number } {
    const MARGIN = 4;
    let bx = x + 14;
    if (bx + boxW > this.cssWidth - MARGIN) bx = x - boxW - 8;
    let by = y - boxH - MARGIN;
    if (by < MARGIN) by = y + 18;
    bx = Math.max(MARGIN, Math.min(bx, this.cssWidth  - boxW - MARGIN));
    by = Math.max(MARGIN, Math.min(by, this.cssHeight - boxH - MARGIN));
    return { bx, by };
  }

  /**
   * Splits text into lines no wider than maxWidth in the context's current font. Explicit
   * newlines always break.
   */
  private wrapLines(text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      for (const word of paragraph.split(' ')) {
        const testLine = line.length === 0 ? word : `${line} ${word}`;
        if (this.ctx.measureText(testLine).width > maxWidth && line.length > 0) {
          lines.push(line);
          line = word;
        } else {
          line = testLine;
        }
      }
      if (line.length > 0) lines.push(line);
    }
    return lines;
  }
}
