import { AssetLoader }         from '../../utils/AssetLoader';
import { UIRenderer }          from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, SPACE, baselineOffset, font } from '../../engine/ui/Theme';
import { BackgroundGenerator } from '../world/BackgroundGenerator';
import { drawShipIcon }        from '../world/ShipIconRenderer';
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
    if (this.bgCanvas === null ||
        this.bgCanvas.width !== width || this.bgCanvas.height !== height) {
      this.bgCanvas = BackgroundGenerator.generate('STANDARD', width, height, 54321);
    }
    renderer.drawCanvas(this.bgCanvas, 0, 0);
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

      // ── Ship preview (centred in upper portion of detail panel) ────────────
      const maxTX2 = selectedShip.rooms.reduce((m, r) => Math.max(m, r.x + r.width),  0);
      const maxTY2 = selectedShip.rooms.reduce((m, r) => Math.max(m, r.y + r.height), 0);
      const availW  = RP_W - 40;
      const availH  = Math.round(RP_H * 0.38) - 10;
      const scaleW  = availW / (maxTX2 * TILE_SIZE);
      const scaleH  = availH / (maxTY2 * TILE_SIZE);
      const previewScale = Math.max(0.1, Math.min(scaleW, scaleH, 0.85));
      const previewH     = maxTY2 * TILE_SIZE * previewScale;
      const previewCY    = RP_Y + 44 + previewH / 2;
      drawShipIcon(ctx, selectedShip, RP_X + RP_W / 2, previewCY, previewScale, COLOR.player);
      const statsStartY = RP_Y + 50 + previewH + 14;
      renderer.drawLine(RP_X + 8, statsStartY - 8, RP_X + RP_W - 8, statsStartY - 8, COLOR.divider, 1);

      const allWeapons = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
      const PILL_H = 22; const PILL_PAD = SPACE.sm; const PILL_GAP = SPACE.xs;
      const FONT = font('sm');
      const VALUE_FONT = font('sm', 'semibold');
      const HEAD_FONT = font('xs', 'bold');
      const COL = RP_X + 14;
      let dy = statsStartY;

      const drawStat = (label: string, value: string): void => {
        const pw = renderer.measureText(value, VALUE_FONT) + PILL_PAD * 2;
        UIRenderer.drawPill(ctx, COL, dy, pw, PILL_H, COLOR.accentDim);
        renderer.drawText(value, COL + PILL_PAD, dy + PILL_H / 2 + baselineOffset('sm'),
          VALUE_FONT, COLOR.text, 'left');
        renderer.drawText(label, COL + pw + SPACE.sm, dy + PILL_H / 2 + baselineOffset('sm'),
          FONT, COLOR.textMuted, 'left');
        dy += PILL_H + PILL_GAP;
      };

      drawStat('Max Hull',   String(selectedShip.maxHull));
      drawStat('Reactor',    String(selectedShip.startingReactorPower) + ' power');
      dy += 4;

      renderer.drawText('SYSTEMS', COL, dy + 12, HEAD_FONT, COLOR.textDim, 'left'); dy += 20;
      for (const sys of selectedShip.systems) {
        drawStat(sys.type, `Lv ${sys.level}`);
      }

      dy += 4;
      renderer.drawText('WEAPONS', COL, dy + 12, HEAD_FONT, COLOR.textDim, 'left'); dy += 20;
      if (selectedShip.startingWeapons.length === 0) {
        renderer.drawText('(none)', COL, dy + 12, FONT, COLOR.textDim, 'left'); dy += 20;
      } else {
        for (const wId of selectedShip.startingWeapons) {
          const name = allWeapons.find((w) => w.id === wId)?.name ?? wId;
          drawStat('', name);
        }
      }

      dy += 4;
      renderer.drawText('CREW', COL, dy + 12, HEAD_FONT, COLOR.textDim, 'left'); dy += 20;
      if (selectedShip.startingCrew.length === 0) {
        renderer.drawText('(none)', COL, dy + 12, FONT, COLOR.textDim, 'left');
      } else {
        for (const crew of selectedShip.startingCrew) {
          drawStat(crew.race, crew.name);
        }
      }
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
