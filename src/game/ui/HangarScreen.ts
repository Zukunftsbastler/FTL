import { AssetLoader }         from '../../utils/AssetLoader';
import { UIRenderer }          from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, PANEL, SPACE, baselineOffset, font } from '../../engine/ui/Theme';
import { BackgroundGenerator } from '../world/BackgroundGenerator';
import { drawShipIcon, iconExtent } from '../world/ShipIconRenderer';
import { ResizeSettle } from '../../engine/ui/ResizeSettle';
import { TILE_SIZE }           from '../constants';
import type { Difficulty }     from '../../engine/GameState';
import type { IInput }         from '../../engine/IInput';
import type { IRenderer }      from '../../engine/IRenderer';
import type { ShipTemplate }   from '../data/ShipTemplate';
import type { WeaponTemplate } from '../data/WeaponTemplate';
import type { GameSettings } from '../resources/Settings';

/** What the player chose on the Hangar screen; HangarScene executes it. */
export type HangarAction =
  | { readonly kind: 'LAUNCH'; readonly shipId: string }
  | { readonly kind: 'SET_DIFFICULTY'; readonly difficulty: Difficulty }
  | { readonly kind: 'TOGGLE_TUTORIAL' };

/** Ship selection is local UI state and never leaves the screen. */
type HitAction = HangarAction | { readonly kind: 'SELECT_SHIP'; readonly shipId: string };

interface Hitbox { x: number; y: number; w: number; h: number; action: HitAction }

/**
 * The Hangar (main menu): ship list and preview, difficulty, tutorial switch and LAUNCH.
 * `draw(settings)` draws one frame and returns the player's choice, or null.
 */
export class HangarScreen {
  private readonly renderer: IRenderer;
  private readonly input:    IInput;
  private selectedShipId: string | null = null;
  private bgCanvas:       HTMLCanvasElement | null = null;
  /** Rebuilds the background once a resize has settled, not on every frame of it. */
  private readonly bgSettle = new ResizeSettle();

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(settings: Readonly<GameSettings>): HangarAction | null {
    const { renderer, input } = this;
    const { width, height } = renderer.getCanvasSize();
    const ctx               = renderer.getContext();
    const hitboxes: Hitbox[] = [];
    /** Drawn last, so no later panel paints over it. */
    let tooltip: { x: number; y: number; text: string } | null = null;

    // ── Atmospheric background ─────────────────────────────────────────────
    if (this.bgSettle.shouldRebuild(width, height) || this.bgCanvas === null) {
      this.bgCanvas = BackgroundGenerator.generate('STANDARD', width, height, 54321);
    }
    ctx.drawImage(this.bgCanvas, 0, 0, width, height); // stretched while a resize settles
    renderer.drawRect(0, 0, width, height, COLOR.scrim, true);

    // ── Title ──────────────────────────────────────────────────────────────
    renderer.drawText('THE HANGAR', width / 2, 42, font('xl', 'bold'), COLOR.text, 'center');
    renderer.drawText('Select your ship and begin the run.',
      width / 2, 66, font('sm'), COLOR.textMuted, 'center');

    // ── Collect player ships ───────────────────────────────────────────────
    const allShips    = AssetLoader.getJSON<ShipTemplate[]>('ships') ?? [];
    const playerShips = allShips.filter((s) => s.isPlayerShip === true);

    if (playerShips.length > 0 && this.selectedShipId === null) {
      this.selectedShipId = playerShips[0].id;
    }

    const selectedShip = playerShips.find((s) => s.id === this.selectedShipId) ?? playerShips[0];

    // ── Difficulty selector ────────────────────────────────────────────────
    {
      const levels: Difficulty[] = ['EASY', 'NORMAL', 'HARD'];
      const PILL_W = 90; const PILL_H = 32; const GAP = 8;
      const totalW = levels.length * PILL_W + (levels.length - 1) * GAP;
      let dx = width / 2 - totalW / 2;
      const dy = 78;

      const diffTips: Record<Difficulty, string> = {
        EASY:   'More starting resources. Increased scrap rewards. Slower Rebel Fleet. Weaker enemies.',
        NORMAL: 'The standard experience. A balanced challenge.',
        HARD:   'Zero starting scrap. Reduced rewards. Faster Rebel pursuit. Enemies are heavily armed.',
      };
      const mouse = input.getMousePosition();

      for (const lvl of levels) {
        const isActive = settings.difficulty === lvl;
        const pillColor = isActive
          ? (lvl === 'EASY' ? COLOR.positive : lvl === 'HARD' ? COLOR.danger : COLOR.accent)
          : CONTROL.idle.fill;
        UIRenderer.drawPill(ctx, dx, dy, PILL_W, PILL_H, pillColor);
        renderer.drawText(lvl, dx + PILL_W / 2, dy + PILL_H / 2 + baselineOffset('sm'),
          font('sm', 'bold'), isActive ? COLOR.textOnAccent : COLOR.textMuted, 'center');
        const capLvl = lvl;
        hitboxes.push({ x: dx, y: dy, w: PILL_W, h: PILL_H,
          action: { kind: 'SET_DIFFICULTY', difficulty: capLvl } });

        // Tooltip on hover.
        if (mouse.x >= dx && mouse.x <= dx + PILL_W &&
            mouse.y >= dy && mouse.y <= dy + PILL_H) {
          tooltip = { x: dx + PILL_W / 2, y: dy, text: diffTips[lvl] };
        }

        dx += PILL_W + GAP;
      }
    }

    // ── Tutorial toggle ────────────────────────────────────────────────────
    {
      const TW  = 170; const TH = 28;
      const TX  = width / 2 - TW / 2;
      const TY  = 118;
      const tutOn  = settings.tutorialEnabled;
      const tutMouse = input.getMousePosition();
      UIRenderer.drawPill(ctx, TX, TY, TW, TH, tutOn ? COLOR.positive : CONTROL.idle.fill);
      renderer.drawText(`TUTORIAL: ${tutOn ? 'ON' : 'OFF'}`,
        TX + TW / 2, TY + TH / 2 + baselineOffset('sm'),
        font('sm', 'bold'), tutOn ? COLOR.textOnAccent : COLOR.textMuted, 'center');
      hitboxes.push({ x: TX, y: TY, w: TW, h: TH,
        action: { kind: 'TOGGLE_TUTORIAL' } });
      if (tutMouse.x >= TX && tutMouse.x <= TX + TW && tutMouse.y >= TY && tutMouse.y <= TY + TH) {
        tooltip = { x: TX + TW / 2, y: TY, text: tutOn
          ? 'Click to disable in-game tutorial pop-ups.'
          : 'Click to enable in-game tutorial pop-ups.' };
      }
    }

    // ── Left panel: Ship list ──────────────────────────────────────────────
    const LP_X = 10; const LP_W = 260;
    const LP_Y = 155; const LP_H = height - LP_Y - 70;
    UIRenderer.drawSciFiPanel(ctx, LP_X, LP_Y, LP_W, LP_H, { title: 'Ships' });

    let listY = LP_Y + 38;
    for (const ship of playerShips) {
      const isSelected = ship.id === this.selectedShipId;
      const rowH = 44;
      const row = isSelected ? CONTROL.selected : CONTROL.idle;

      UIRenderer.drawSciFiPanel(ctx, LP_X + 8, listY, LP_W - 16, rowH,
        { fillTop: row.fill, fillBottom: row.fill, borderColor: row.border });

      renderer.drawText(ship.name, LP_X + 18, listY + 19,
        font('md', 'bold'), row.text, 'left');
      renderer.drawText(`Hull: ${ship.maxHull}`, LP_X + 18, listY + 35,
        font('xs'), isSelected ? row.text : COLOR.textMuted, 'left');

      const capturedId = ship.id;
      hitboxes.push({ x: LP_X + 8, y: listY, w: LP_W - 16, h: rowH,
        action: { kind: 'SELECT_SHIP', shipId: capturedId } });

      listY += rowH + 6;
    }

    // ── Right panel: Ship details ──────────────────────────────────────────
    const RP_X = LP_X + LP_W + 10;
    const RP_W = Math.min(500, width - RP_X - 10);
    const RP_Y = LP_Y; const RP_H = LP_H;

    UIRenderer.drawSciFiPanel(ctx, RP_X, RP_Y, RP_W, RP_H, { title: selectedShip?.name ?? '' });

    if (selectedShip !== undefined) {

      const allWeapons = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
      const PILL_H = 22; const PILL_PAD = SPACE.sm; const PILL_GAP = SPACE.xs;
      const FONT = font('sm');
      const VALUE_FONT = font('sm', 'semibold');
      const HEAD_FONT = font('xs', 'bold');
      const COL = RP_X + 14;
      const COL_END = RP_X + RP_W - 14;
      const ship = selectedShip;

      /**
       * Stats below the preview: value pills with labels, flowing into rows. Returns the height
       * used; with draw = false it only measures, so the preview can take the space left.
       */
      const layoutStats = (top: number, draw: boolean): number => {
        let dy = top;
        let x  = COL;
        const newRow = (): void => { if (x > COL) { dy += PILL_H + PILL_GAP; x = COL; } };
        const stat = (label: string, value: string): void => {
          const pw = renderer.measureText(value, VALUE_FONT) + PILL_PAD * 2;
          const w  = pw + (label === '' ? 0 : SPACE.sm + renderer.measureText(label, FONT));
          if (x > COL && x + w > COL_END) newRow();
          if (draw) {
            UIRenderer.drawPill(ctx, x, dy, pw, PILL_H, COLOR.accentDim);
            renderer.drawText(value, x + PILL_PAD, dy + PILL_H / 2 + baselineOffset('sm'), VALUE_FONT, COLOR.text, 'left');
            if (label !== '') {
              renderer.drawText(label, x + pw + SPACE.sm, dy + PILL_H / 2 + baselineOffset('sm'), FONT, COLOR.textMuted, 'left');
            }
          }
          x += w + SPACE.md;
        };
        const heading = (text: string): void => {
          newRow();
          dy += 4;
          if (draw) renderer.drawText(text, COL, dy + 12, HEAD_FONT, COLOR.textDim, 'left');
          dy += 20;
        };
        const none = (): void => {
          if (draw) renderer.drawText('(none)', COL, dy + 12, FONT, COLOR.textDim, 'left');
          dy += 20;
        };

        stat('Max Hull', String(ship.maxHull));
        stat('Reactor',  `${ship.startingReactorPower} power`);
        heading('SYSTEMS');
        for (const sys of ship.systems) stat(sys.type, `Lv ${sys.level}`);
        heading('WEAPONS');
        if (ship.startingWeapons.length === 0) none();
        for (const wId of ship.startingWeapons) stat('', allWeapons.find((w) => w.id === wId)?.name ?? wId);
        heading('CREW');
        if (ship.startingCrew.length === 0) none();
        for (const crew of ship.startingCrew) stat(crew.race, crew.name);
        newRow();
        return dy - top;
      };

      // ── Ship preview: the whole icon (wings, nose, nacelles) in the space the stats leave ──
      const statsH     = layoutStats(0, false);
      const previewTop = RP_Y + PANEL.headerHeight + SPACE.md;
      const extent     = iconExtent(ship);
      const availW     = RP_W - 40;
      const availH     = Math.min(Math.round(RP_H * 0.38), RP_Y + RP_H - previewTop - statsH - SPACE.lg - SPACE.md);
      const scaleW     = availW / Math.max(1, extent.w * TILE_SIZE);
      const scaleH     = Math.max(0, availH) / Math.max(1, extent.h * TILE_SIZE);
      const previewScale = Math.max(0.1, Math.min(scaleW, scaleH, 0.85));
      const tilePx     = TILE_SIZE * previewScale;
      const previewH   = extent.h * tilePx;
      const iconLeft   = RP_X + (RP_W - extent.w * tilePx) / 2;
      drawShipIcon(ctx, ship, iconLeft + extent.roomsCentreX * tilePx, previewTop + previewH / 2, previewScale, COLOR.player);

      const statsStartY = previewTop + previewH + SPACE.lg;
      renderer.drawLine(RP_X + 8, statsStartY - 8, RP_X + RP_W - 8, statsStartY - 8, COLOR.divider, 1);
      layoutStats(statsStartY, true);
    }

    // ── LAUNCH button ──────────────────────────────────────────────────────
    const BW = 220; const BH = 48;
    const BX = width / 2 - BW / 2; const BY = height - BH - 12;
    const launchId  = this.selectedShipId;
    const canLaunch = launchId !== null;

    const launch = canLaunch ? CONTROL.selected : CONTROL.disabled;
    UIRenderer.drawSciFiPanel(ctx, BX, BY, BW, BH,
      { fillTop: launch.fill, fillBottom: launch.fill, borderColor: launch.border });
    renderer.drawText('▶  LAUNCH', BX + BW / 2, BY + BH / 2 + baselineOffset('lg'),
      font('lg', 'bold'), launch.text, 'center');

    if (tooltip !== null) renderer.drawTooltip(tooltip.x, tooltip.y, tooltip.text);

    if (launchId !== null) {
      hitboxes.push({ x: BX, y: BY, w: BW, h: BH, action: { kind: 'LAUNCH', shipId: launchId } });
    }

    // ── Click handling ─────────────────────────────────────────────────────
    if (!input.isMouseJustPressed(0)) return null;
    const mouse = input.getMousePosition();
    const hit = hitboxes.find((hb) =>
      mouse.x >= hb.x && mouse.x <= hb.x + hb.w && mouse.y >= hb.y && mouse.y <= hb.y + hb.h);
    if (hit === undefined) return null;
    if (hit.action.kind === 'SELECT_SHIP') {
      this.selectedShipId = hit.action.shipId;
      return null;
    }
    return hit.action;
  }
}
