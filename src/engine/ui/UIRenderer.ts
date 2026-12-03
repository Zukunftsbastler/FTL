import { COLOR, CONTROL, PANEL, baselineOffset, font, type ControlStyle } from './Theme';
import type { ComputedNode, SciFiPanelOptions } from './UITypes';

export type { SciFiPanelOptions } from './UITypes';

/**
 * Draws the shared panel language (dark glass, see Theme.ts) onto a CanvasRenderingContext2D.
 * All methods are static.
 *
 * Usage:
 *   UIRenderer.drawSciFiPanel(renderer.getContext(), x, y, w, h, { title: 'WEAPONS' });
 */
export class UIRenderer {
  /** Corner cut for a panel: PANEL.chamfer, less for small panels. */
  private static chamferFor(width: number, height: number, requested?: number): number {
    const shortSide = Math.max(0, Math.min(width, height));
    const wanted    = requested ?? Math.min(PANEL.chamfer, Math.floor(shortSide * 0.2));
    return Math.max(0, Math.min(wanted, Math.floor(shortSide / 2)));
  }

  /** Path of a panel with cut top-left (unless noLeft) and bottom-right corners. */
  private static panelPath(
    ctx: CanvasRenderingContext2D,
    x: number, y: number, w: number, h: number, chamfer: number, noLeft: boolean,
  ): void {
    ctx.beginPath();
    ctx.moveTo(noLeft ? x : x + chamfer, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - chamfer);
    ctx.lineTo(x + w - chamfer, y + h);
    ctx.lineTo(x, y + h);
    if (!noLeft) ctx.lineTo(x, y + chamfer);
    ctx.closePath();
  }

  /**
   * Draws a panel: dark gradient fill, thin border, chamfered corners and an optional header
   * bar with the title.
   */
  static drawSciFiPanel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    options: SciFiPanelOptions = {},
  ): void {
    const chamfer = UIRenderer.chamferFor(width, height, options.chamfer);
    const noLeft  = options.noLeftChamfer ?? false;
    const border  = options.borderColor ?? COLOR.border;

    if (width <= 0 || height <= 0) return;

    UIRenderer.panelPath(ctx, x, y, width, height, chamfer, noLeft);
    const top    = options.fillTop    ?? COLOR.panelTop;
    const bottom = options.fillBottom ?? COLOR.panelBottom;
    if (top === bottom) {
      ctx.fillStyle = top;
    } else {
      const grad = ctx.createLinearGradient(x, y, x, y + height);
      grad.addColorStop(0, top);
      grad.addColorStop(1, bottom);
      ctx.fillStyle = grad;
    }
    ctx.fill();

    if (options.title !== undefined && options.title.length > 0) {
      const headerH = PANEL.headerHeight;
      ctx.save();
      UIRenderer.panelPath(ctx, x, y, width, height, chamfer, noLeft);
      ctx.clip();
      ctx.fillStyle = COLOR.panelHeader;
      ctx.fillRect(x, y, width, headerH);
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(x, y + headerH);
      ctx.lineTo(x + width, y + headerH);
      ctx.strokeStyle = COLOR.divider;
      ctx.lineWidth   = 1;
      ctx.stroke();

      ctx.font      = font('sm', 'bold');
      ctx.fillStyle = COLOR.textMuted;
      ctx.textAlign = 'center';
      ctx.fillText(options.title.toUpperCase(), x + width / 2, y + headerH / 2 + baselineOffset('sm'));
    }

    UIRenderer.panelPath(ctx, x, y, width, height, chamfer, noLeft);
    ctx.strokeStyle = border;
    ctx.lineWidth   = PANEL.borderWidth;
    ctx.stroke();
  }

  /**
   * Draws a warning panel: dark fill with a striped hazard border in the warning colour.
   * Used for tutorial messages that warn about danger.
   */
  static drawHazardPanel(
    ctx:    CanvasRenderingContext2D,
    x:      number,
    y:      number,
    width:  number,
    height: number,
    options: Pick<SciFiPanelOptions, 'chamfer' | 'noLeftChamfer'> = {},
  ): void {
    const chamfer = UIRenderer.chamferFor(width, height, options.chamfer);
    const noLeft  = options.noLeftChamfer ?? false;
    const TAPE_W  = 8;

    UIRenderer.panelPath(ctx, x, y, width, height, chamfer, noLeft);
    ctx.fillStyle = COLOR.panelBottom;
    ctx.fill();

    UIRenderer.panelPath(ctx, x, y, width, height, chamfer, noLeft);
    ctx.strokeStyle = COLOR.warning;
    ctx.lineWidth   = TAPE_W;
    ctx.setLineDash([]);
    ctx.stroke();

    UIRenderer.panelPath(ctx, x, y, width, height, chamfer, noLeft);
    ctx.strokeStyle    = COLOR.backdrop;
    ctx.lineWidth      = TAPE_W;
    ctx.setLineDash([12, 12]);
    ctx.lineDashOffset = 0;
    ctx.stroke();

    ctx.setLineDash([]);
  }

  /** Draws a chamfered button in the given control style with a centred label. */
  static drawControl(
    ctx:    CanvasRenderingContext2D,
    x:      number,
    y:      number,
    width:  number,
    height: number,
    text:   string,
    style:  ControlStyle,
  ): void {
    UIRenderer.drawSciFiPanel(ctx, x, y, width, height, {
      fillTop: style.fill, fillBottom: style.fill, borderColor: style.border,
    });
    ctx.font      = font('sm', 'bold');
    ctx.fillStyle = style.text;
    ctx.textAlign = 'center';
    ctx.fillText(text, x + width / 2, y + height / 2 + baselineOffset('sm'));
  }

  /**
   * Draws a button: accent-filled when active, accent-bordered when hovered, plain otherwise.
   * Use this for every clickable button so they all look alike.
   */
  static drawBeveledButton(
    ctx:       CanvasRenderingContext2D,
    x:         number,
    y:         number,
    width:     number,
    height:    number,
    text:      string,
    isActive   = false,
    isHovered  = false,
  ): void {
    const style = isActive ? CONTROL.selected : isHovered ? CONTROL.hover : CONTROL.idle;
    UIRenderer.drawControl(ctx, x, y, width, height, text, style);
  }

  /** Draws a rounded rectangle filled with `fillColor`, as a backdrop for a label. */
  static drawPill(
    ctx:       CanvasRenderingContext2D,
    x:         number,
    y:         number,
    w:         number,
    h:         number,
    fillColor: string,
  ): void {
    if (w <= 0 || h <= 0) return;
    const r = Math.min(h / 2, w / 2, PANEL.pillRadius);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fillColor;
    ctx.fill();
  }

  /**
   * Recursively draws a solved `ComputedNode` tree:
   *   Panel  → drawSciFiPanel with the node's SciFiPanelOptions
   *   Text   → the node's string
   *   Row / Column / Spacer → only their children
   */
  static renderTree(ctx: CanvasRenderingContext2D, node: ComputedNode): void {
    const { type, content } = node.node;
    const { x, y, w, h } = node.bounds;

    if (type === 'Panel') {
      UIRenderer.drawSciFiPanel(ctx, x, y, w, h, typeof content === 'object' ? content : {});
    } else if (type === 'Text' && typeof content === 'string' && content.length > 0) {
      ctx.font      = font('sm');
      ctx.fillStyle = COLOR.textMuted;
      ctx.textAlign = 'left';
      ctx.fillText(content, x, y + h / 2 + baselineOffset('sm'));
    }

    for (const child of node.children) {
      UIRenderer.renderTree(ctx, child);
    }
  }
}
