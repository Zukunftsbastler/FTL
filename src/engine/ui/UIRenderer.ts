import { COLOR, CONTROL, PANEL, baselineOffset, font, type ControlStyle } from './Theme';
import { chamferedRect, drawPlate } from './SvgPlate';
import type { ComputedNode, SciFiPanelOptions } from './UITypes';

export type { SciFiPanelOptions } from './UITypes';

/**
 * Draws the shared panel language (dark glass, see Theme.ts) onto a CanvasRenderingContext2D.
 * Panels and buttons are SVG plates (engine/ui/SvgPlate); all methods are static.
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

    drawPlate(ctx, chamferedRect(x, y, width, height, { tl: noLeft ? 0 : chamfer, br: chamfer }), {
      border, borderWidth: PANEL.borderWidth, radius: Math.min(3, chamfer / 2),
      fillTop: options.fillTop ?? COLOR.panelTop, fillBottom: options.fillBottom ?? COLOR.panelBottom,
    });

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
    drawPlate(ctx, chamferedRect(x, y, width, height, { tl: noLeft ? 0 : chamfer, br: chamfer }), {
      hazard: true, radius: 0, fillTop: COLOR.panelBottom, fillBottom: COLOR.panelBottom,
    });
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

  /** Draws a small tag plate filled with `fillColor`, as a backdrop for a label. */
  static drawPill(
    ctx:       CanvasRenderingContext2D,
    x:         number,
    y:         number,
    w:         number,
    h:         number,
    fillColor: string,
  ): void {
    if (w <= 0 || h <= 0) return;
    const cut = Math.min(5, Math.floor(h / 3));
    drawPlate(ctx, chamferedRect(x, y, w, h, { tl: cut, br: cut }), {
      radius: 1.5, border: COLOR.divider, borderWidth: 1, fillTop: fillColor, fillBottom: fillColor, shadow: false,
    });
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
