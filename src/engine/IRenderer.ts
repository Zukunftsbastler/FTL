/** Rendering contract. Must only be called from Render Systems or UI Systems — never from gameplay logic. */
export interface IRenderer {
  /** Fills the entire canvas with the given hex colour. Called once at the start of each frame. */
  clear(hexColor: string): void;

  /** Draws a filled or stroked rectangle. Useful for UI, health bars, and debug overlays. */
  drawRect(
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
    filled?: boolean,
  ): void;

  /** Draws a pre-loaded sprite at the given position. Rotation is in radians. */
  drawSprite(
    assetId: string,
    x: number,
    y: number,
    width?: number,
    height?: number,
    rotation?: number,
  ): void;

  /** Draws text onto the canvas. */
  drawText(
    text: string,
    x: number,
    y: number,
    font: string,
    color: string,
    align?: 'left' | 'center' | 'right',
  ): void;

  /** Draws a filled or stroked circle centred at (x, y). lineWidth only applies when filled=false. */
  drawCircle(
    x: number,
    y: number,
    radius: number,
    color: string,
    filled?: boolean,
    lineWidth?: number,
  ): void;

  /**
   * Returns the logical size of the rendering surface in CSS pixels. Used for HUD layout.
   * On HiDPI screens the backing store is larger; drawing coordinates stay in CSS pixels.
   */
  getCanvasSize(): { width: number; height: number };

  /** Draws a straight line between two points. */
  drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    lineWidth?: number,
  ): void;

  /**
   * Draws a small floating tooltip box near (x, y).
   * Automatically flips left if the box would overflow the right edge of the canvas.
   */
  drawTooltip(x: number, y: number, text: string): void;

  /**
   * Draws a rich "Card" tooltip with a bold title and multiple detail lines.
   * Automatically repositions to stay within canvas bounds.
   */
  drawTooltipCard(x: number, y: number, title: string, lines: readonly string[]): void;

  /**
   * Draws multi-line text, automatically wrapping at word boundaries within `maxWidth`.
   *
   * @param text       The string to render (spaces are used as word boundaries).
   * @param x          Left edge of the text block (for left-align) or centre x (for centre-align).
   * @param y          Baseline of the first line.
   * @param maxWidth   Maximum pixel width before a line break is forced.
   * @param lineHeight Pixel distance between successive baselines.
   * @param font       CSS font string, e.g. font('sm') from ui/Theme.
   * @param color      CSS colour string.
   * @param align      Text alignment within each line.
   * @returns          The y-coordinate of the baseline immediately after the last line drawn.
   *                   Callers use this to position content below the wrapped block.
   */
  drawTextWrapped(
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    font: string,
    color: string,
    align?: 'left' | 'center' | 'right',
  ): number;

  /** Number of lines `drawTextWrapped` would use for this text, width and font. */
  countWrappedLines(text: string, maxWidth: number, font: string): number;

  /** Width of a single line of text in the given font. */
  measureText(text: string, font: string): number;

  /**
   * Draws a filled or stroked ellipse centred at (cx, cy).
   * @param cx      Centre X.
   * @param cy      Centre Y.
   * @param rx      Horizontal radius.
   * @param ry      Vertical radius.
   * @param color   Fill or stroke colour (may include alpha, e.g. 'rgba(...)').
   * @param filled  True to fill, false to stroke.
   * @param lineWidth  Only used when filled=false.
   */
  drawEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    filled?: boolean,
    lineWidth?: number,
  ): void;

  /**
   * Draws a closed polygon defined by an array of {x, y} vertices.
   * @param points  Two or more vertices in drawing order.
   * @param color   Fill or stroke colour.
   * @param filled  True to fill, false to stroke.
   * @param lineWidth  Only used when filled=false.
   */
  drawPolygon(
    points: ReadonlyArray<{ x: number; y: number }>,
    color: string,
    filled?: boolean,
    lineWidth?: number,
  ): void;

  /**
   * Draws a pre-rendered HTMLCanvasElement (a cached background, a rasterized SVG picture)
   * at (x, y). With width and height it is scaled to that logical size; rasterized art is
   * stored at a higher pixel density and always drawn this way.
   */
  drawCanvas(canvas: HTMLCanvasElement, x: number, y: number, width?: number, height?: number): void;

  /** Draws a canvas `width` × `height` centred on (cx, cy), rotated by `angle` radians. */
  drawCanvasRotated(canvas: HTMLCanvasElement, cx: number, cy: number, width: number, height: number, angle: number): void;

  /**
   * Returns the underlying raw Canvas 2D context.
   * Required by UIRenderer for gradient fills and custom clipped paths.
   * Must only be passed to trusted rendering utilities — never to game logic.
   */
  getContext(): CanvasRenderingContext2D;
}
