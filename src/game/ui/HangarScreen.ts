import { AssetLoader } from '../../utils/AssetLoader';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, PANEL, SPACE, baselineOffset, font } from '../../engine/ui/Theme';
import { BackgroundGenerator } from '../world/BackgroundGenerator';
import { drawAugmentIcon, drawCrewFigure, drawShipMiniature, drawSystemIcon, drawWeaponSprite } from '../art/ArtSprites';
import { drawConfiguredShip } from '../art/ConfiguredShip';
import { hullSpecOf } from '../art/HullStyle';
import { ResizeSettle } from '../../engine/ui/ResizeSettle';
import { ACHIEVEMENTS } from '../meta/Achievements';
import {
  FLEET_PERKS, isPerkEnabled, nextPerkCost, purchasedPerkLevel, type FleetPerkId,
} from '../meta/FleetPerks';
import { isShipUnlocked, shipUnlockHint } from '../meta/ShipUnlocks';
import type { Difficulty } from '../../engine/GameState';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { AugmentTemplate } from '../data/AugmentTemplate';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { WeaponTemplate } from '../data/WeaponTemplate';
import type { MetaProfile } from '../meta/MetaProfile';
import type { SavedRunSnapshot } from '../meta/RunPersistence';
import type { GameSettings } from '../resources/Settings';

/** What the player chose on the Hangar screen; HangarScene executes it. */
export type HangarAction =
  | { readonly kind: 'LAUNCH'; readonly shipId: string }
  | { readonly kind: 'CONTINUE' }
  | { readonly kind: 'SET_DIFFICULTY'; readonly difficulty: Difficulty }
  | { readonly kind: 'TOGGLE_TUTORIAL' }
  | { readonly kind: 'TOGGLE_MUTE' }
  | { readonly kind: 'BUY_PERK'; readonly perkId: FleetPerkId }
  | { readonly kind: 'TOGGLE_PERK'; readonly perkId: FleetPerkId }
  | { readonly kind: 'TOGGLE_PURIST' };

type RightPanelMode = 'SHIP' | 'PERKS' | 'STATS';
type HitAction = HangarAction | { readonly kind: 'SELECT_SHIP'; readonly shipId: string } | { readonly kind: 'SET_MODE'; readonly mode: RightPanelMode };

interface Hitbox { x: number; y: number; w: number; h: number; action: HitAction }

/**
 * The Hangar (main menu): ship fleet with unlock progression, live ship preview,
 * Continue Run (permadeath auto-save), difficulty/tutorial toggles, and Stats & Achievements view.
 */
export class HangarScreen {
  private readonly renderer: IRenderer;
  private readonly input:    IInput;
  private selectedShipId: string | null = null;
  private panelMode: RightPanelMode = 'SHIP';
  private bgCanvas: HTMLCanvasElement | null = null;
  private readonly bgSettle = new ResizeSettle();

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(
    settings: Readonly<GameSettings>,
    profile: Readonly<MetaProfile>,
    savedRun: Readonly<SavedRunSnapshot> | null,
  ): HangarAction | null {
    const { renderer, input } = this;
    const { width, height } = renderer.getCanvasSize();
    const ctx = renderer.getContext();
    const hitboxes: Hitbox[] = [];
    let tooltip: { x: number; y: number; text: string } | null = null;

    // ── Atmospheric background ─────────────────────────────────────────────
    if (this.bgSettle.shouldRebuild(width, height) || this.bgCanvas === null) {
      this.bgCanvas = BackgroundGenerator.generate('STANDARD', width, height, 54321);
    }
    ctx.drawImage(this.bgCanvas, 0, 0, width, height);
    renderer.drawRect(0, 0, width, height, COLOR.scrim, true);

    // ── Title ──────────────────────────────────────────────────────────────
    renderer.drawText('THE HANGAR', width / 2, 40, font('xl', 'bold'), COLOR.text, 'center');
    renderer.drawText(
      `Ships: ${profile.unlockedShipIds.length}  ·  ★ Commendations: ${profile.commendations}  ·  Achievements: ${profile.achievements.length}/${ACHIEVEMENTS.length}  ·  Best: ${profile.stats.bestScore.toLocaleString()}`,
      width / 2, 62, font('xs'), COLOR.textMuted, 'center',
    );

    const allShips    = AssetLoader.getJSON<ShipTemplate[]>('ships') ?? [];
    const playerShips = allShips.filter((s) => s.isPlayerShip === true);
    if (playerShips.length > 0 && this.selectedShipId === null) {
      this.selectedShipId = playerShips[0].id;
    }
    const selectedShip = playerShips.find((s) => s.id === this.selectedShipId) ?? playerShips[0];

    // ── Top controls: Difficulty, Tutorial, Stats/Achievements toggle ──────
    const mouse = input.getMousePosition();
    {
      const levels: Difficulty[] = ['EASY', 'NORMAL', 'HARD'];
      const PILL_W = 86; const PILL_H = 30; const GAP = 8;
      const totalW = levels.length * PILL_W + (levels.length - 1) * GAP;
      let dx = Math.round(width / 2 - totalW / 2);
      const dy = 74;
      const diffTips: Record<Difficulty, string> = {
        EASY:   'More starting resources. Increased scrap rewards. Slower Rebel Fleet. Weaker enemies.',
        NORMAL: 'The standard experience. A balanced challenge.',
        HARD:   'Zero starting scrap. Reduced rewards. Faster Rebel pursuit. Enemies are heavily armed.',
      };
      for (const lvl of levels) {
        const isActive = settings.difficulty === lvl;
        const pillColor = isActive
          ? (lvl === 'EASY' ? COLOR.positive : lvl === 'HARD' ? COLOR.danger : COLOR.accent)
          : CONTROL.idle.fill;
        UIRenderer.drawPill(ctx, dx, dy, PILL_W, PILL_H, pillColor);
        renderer.drawText(lvl, dx + PILL_W / 2, dy + PILL_H / 2 + baselineOffset('sm'),
          font('sm', 'bold'), isActive ? COLOR.textOnAccent : COLOR.textMuted, 'center');
        hitboxes.push({ x: dx, y: dy, w: PILL_W, h: PILL_H, action: { kind: 'SET_DIFFICULTY', difficulty: lvl } });
        if (mouse.x >= dx && mouse.x <= dx + PILL_W && mouse.y >= dy && mouse.y <= dy + PILL_H) {
          tooltip = { x: dx + PILL_W / 2, y: dy, text: diffTips[lvl] };
        }
        dx += PILL_W + GAP;
      }

      // Tutorial, Sound, Fleet Perks & Stats/Achievements pills in a centred row
      const TW = 132; const MW = 128; const FW = 166; const SW = 176; const TH = 26; const PG = 8;
      const rowW = TW + MW + FW + SW + PG * 3;
      const TX = Math.round(width / 2 - rowW / 2); const TY = 112;
      const tutOn = settings.tutorialEnabled;
      UIRenderer.drawPill(ctx, TX, TY, TW, TH, tutOn ? COLOR.positive : CONTROL.idle.fill);
      renderer.drawText(`TUTORIAL: ${tutOn ? 'ON' : 'OFF'}`,
        TX + TW / 2, TY + TH / 2 + baselineOffset('xs'), font('xs', 'bold'), tutOn ? COLOR.textOnAccent : COLOR.textMuted, 'center');
      hitboxes.push({ x: TX, y: TY, w: TW, h: TH, action: { kind: 'TOGGLE_TUTORIAL' } });

      // Sound mute toggle pill (also hotkey 'M')
      const MX = TX + TW + PG;
      const soundOn = !profile.settings.muted;
      UIRenderer.drawPill(ctx, MX, TY, MW, TH, soundOn ? COLOR.positive : CONTROL.idle.fill);
      renderer.drawText(soundOn ? '🔊 SOUND: ON' : '🔇 SOUND: OFF',
        MX + MW / 2, TY + TH / 2 + baselineOffset('xs'), font('xs', 'bold'), soundOn ? COLOR.textOnAccent : COLOR.textMuted, 'center');
      hitboxes.push({ x: MX, y: TY, w: MW, h: TH, action: { kind: 'TOGGLE_MUTE' } });
      if (mouse.x >= MX && mouse.x <= MX + MW && mouse.y >= TY && mouse.y <= TY + TH) {
        tooltip = { x: MX + MW / 2, y: TY, text: 'Toggle SFX & music (hotkey: M).' };
      }

      // Fleet Perks (Roguelite Handreichung) toggle pill
      const FX = MX + MW + PG;
      const perksOpen = this.panelMode === 'PERKS';
      UIRenderer.drawPill(ctx, FX, TY, FW, TH, perksOpen ? COLOR.warning : CONTROL.idle.fill);
      renderer.drawText(perksOpen ? '← SHIP BAY' : `★ FLEET PERKS (${profile.commendations})`,
        FX + FW / 2, TY + TH / 2 + baselineOffset('xs'), font('xs', 'bold'), perksOpen ? COLOR.textOnAccent : COLOR.warning, 'center');
      hitboxes.push({ x: FX, y: TY, w: FW, h: TH, action: { kind: 'SET_MODE', mode: perksOpen ? 'SHIP' : 'PERKS' } });

      // Stats & Achievements toggle pill
      const SX = FX + FW + PG;
      const statsOpen = this.panelMode === 'STATS';
      UIRenderer.drawPill(ctx, SX, TY, SW, TH, statsOpen ? COLOR.accent : CONTROL.idle.fill);
      renderer.drawText(statsOpen ? '← SHIP BAY' : '★ STATS & ACHIEVEMENTS',
        SX + SW / 2, TY + TH / 2 + baselineOffset('xs'), font('xs', 'bold'), statsOpen ? COLOR.textOnAccent : COLOR.text, 'center');
      hitboxes.push({ x: SX, y: TY, w: SW, h: TH, action: { kind: 'SET_MODE', mode: statsOpen ? 'SHIP' : 'STATS' } });
    }

    // ── Left panel: Ship Fleet List ────────────────────────────────────────
    const LP_X = 10; const LP_W = 268;
    const LP_Y = 148; const LP_H = height - LP_Y - 68;
    UIRenderer.drawSciFiPanel(ctx, LP_X, LP_Y, LP_W, LP_H, { title: 'Fleet' });

    const count = Math.max(1, playerShips.length);
    const rowH  = Math.min(54, Math.max(40, Math.floor((LP_H - 44 - (count - 1) * 5) / count)));
    let listY = LP_Y + 34;
    for (const ship of playerShips) {
      const unlocked   = isShipUnlocked(profile, ship.id);
      const isSelected = ship.id === this.selectedShipId;
      const wins       = profile.stats.victoriesByShip[ship.id] ?? 0;
      const row        = isSelected ? CONTROL.selected : unlocked ? CONTROL.idle : CONTROL.disabled;

      UIRenderer.drawSciFiPanel(ctx, LP_X + 8, listY, LP_W - 16, rowH,
        { fillTop: row.fill, fillBottom: row.fill, borderColor: row.border });

      ctx.save();
      if (!unlocked) ctx.globalAlpha = 0.35;
      drawShipMiniature(renderer, ship.rooms, hullSpecOf(ship.id, 'PLAYER'),
        LP_X + LP_W - 44, listY + rowH / 2, 52, rowH - 10);
      ctx.restore();

      const prefix = unlocked ? (wins > 0 ? '★ ' : '') : '🔒 ';
      renderer.drawText(`${prefix}${ship.name}`, LP_X + 14, listY + Math.round(rowH * 0.42),
        font('sm', 'bold'), unlocked ? row.text : COLOR.textDim, 'left');
      const sub = unlocked
        ? `Hull ${ship.maxHull} · ${ship.startingWeapons.length} Wpn${wins > 0 ? ` · ${wins}W` : ''}`
        : 'LOCKED — click for unlock rule';
      renderer.drawText(sub, LP_X + 14, listY + Math.round(rowH * 0.78),
        font('xs'), isSelected ? row.text : COLOR.textMuted, 'left');

      hitboxes.push({ x: LP_X + 8, y: listY, w: LP_W - 16, h: rowH, action: { kind: 'SELECT_SHIP', shipId: ship.id } });
      listY += rowH + 5;
    }

    // ── Right panel: either Stats & Achievements OR Selected Ship Details ──
    const RP_X = LP_X + LP_W + 10;
    const RP_W = width - RP_X - 10;
    const RP_Y = LP_Y; const RP_H = LP_H;

    if (this.panelMode === 'STATS') {
      this.drawStatsPanel(ctx, RP_X, RP_Y, RP_W, RP_H, profile);
    } else if (this.panelMode === 'PERKS') {
      this.drawPerksPanel(ctx, RP_X, RP_Y, RP_W, RP_H, profile, hitboxes);
    } else if (selectedShip !== undefined) {
      this.drawShipBayPanel(ctx, RP_X, RP_Y, RP_W, RP_H, selectedShip, isShipUnlocked(profile, selectedShip.id));
    }

    // ── Bottom Action Bar: CONTINUE RUN (if saved) + LAUNCH ────────────────
    const BW = 216; const BH = 46; const BY = height - BH - 12;
    const selectedUnlocked = selectedShip !== undefined && isShipUnlocked(profile, selectedShip.id);
    const launchId = selectedUnlocked ? this.selectedShipId : null;

    if (savedRun !== null) {
      const CW = 264;
      const total = CW + 14 + BW;
      const cx = Math.round(width / 2 - total / 2);
      const bx = cx + CW + 14;

      const contHover = mouse.x >= cx && mouse.x <= cx + CW && mouse.y >= BY && mouse.y <= BY + BH;
      const contStyle = contHover ? CONTROL.hover : CONTROL.confirm;
      UIRenderer.drawSciFiPanel(ctx, cx, BY, CW, BH,
        { fillTop: contStyle.fill, fillBottom: contStyle.fill, borderColor: contStyle.border });
      renderer.drawText('▶  CONTINUE RUN', cx + CW / 2, BY + 20, font('md', 'bold'), contStyle.text, 'center');
      const savedName = allShips.find((s) => s.id === savedRun.ship.templateId)?.name ?? savedRun.ship.templateId;
      renderer.drawText(`Sector ${savedRun.sectorNumber} · ${savedName} · Hull ${savedRun.ship.currentHull}/${savedRun.ship.maxHull}`,
        cx + CW / 2, BY + 36, font('xs'), COLOR.textMuted, 'center');
      hitboxes.push({ x: cx, y: BY, w: CW, h: BH, action: { kind: 'CONTINUE' } });

      const launch = launchId !== null ? CONTROL.selected : CONTROL.disabled;
      UIRenderer.drawSciFiPanel(ctx, bx, BY, BW, BH,
        { fillTop: launch.fill, fillBottom: launch.fill, borderColor: launch.border });
      renderer.drawText(launchId !== null ? '▶  NEW RUN' : '🔒  LOCKED', bx + BW / 2, BY + BH / 2 + baselineOffset('md'),
        font('md', 'bold'), launch.text, 'center');
      if (launchId !== null) hitboxes.push({ x: bx, y: BY, w: BW, h: BH, action: { kind: 'LAUNCH', shipId: launchId } });
    } else {
      const bx = Math.round(width / 2 - BW / 2);
      const launch = launchId !== null ? CONTROL.selected : CONTROL.disabled;
      UIRenderer.drawSciFiPanel(ctx, bx, BY, BW, BH,
        { fillTop: launch.fill, fillBottom: launch.fill, borderColor: launch.border });
      renderer.drawText(launchId !== null ? '▶  LAUNCH' : '🔒  LOCKED', bx + BW / 2, BY + BH / 2 + baselineOffset('lg'),
        font('lg', 'bold'), launch.text, 'center');
      if (launchId !== null) hitboxes.push({ x: bx, y: BY, w: BW, h: BH, action: { kind: 'LAUNCH', shipId: launchId } });
    }

    if (tooltip !== null) renderer.drawTooltip(tooltip.x, tooltip.y, tooltip.text);

    // ── Click handling ─────────────────────────────────────────────────────
    if (!input.isMouseJustPressed(0)) return null;
    const hit = hitboxes.find((hb) =>
      mouse.x >= hb.x && mouse.x <= hb.x + hb.w && mouse.y >= hb.y && mouse.y <= hb.y + hb.h);
    if (hit === undefined) return null;
    if (hit.action.kind === 'SELECT_SHIP') {
      this.selectedShipId = hit.action.shipId;
      this.panelMode = 'SHIP';
      return null;
    }
    if (hit.action.kind === 'SET_MODE') {
      this.panelMode = hit.action.mode;
      return null;
    }
    return hit.action;
  }

  private drawPerksPanel(
    ctx: CanvasRenderingContext2D,
    RP_X: number, RP_Y: number, RP_W: number, RP_H: number,
    profile: Readonly<MetaProfile>,
    hitboxes: Hitbox[],
  ): void {
    const { renderer } = this;
    UIRenderer.drawSciFiPanel(ctx, RP_X, RP_Y, RP_W, RP_H, { title: 'Fleet Command Perks  ·  Optional Roguelite Assistance' });
    const top = RP_Y + PANEL.headerHeight + SPACE.sm;

    // Header banner: Commendations balance + Purist Mode toggle
    UIRenderer.drawPill(ctx, RP_X + 14, top, RP_W - 28, 36, COLOR.inset);
    renderer.drawText(`★ ${profile.commendations} COMMENDATIONS AVAILABLE`, RP_X + 26, top + 18 + baselineOffset('sm'),
      font('sm', 'bold'), COLOR.warning, 'left');
    renderer.drawText('Earned after every run — toggle any perk or use Purist Mode for classic unassisted runs.',
      RP_X + 260, top + 18 + baselineOffset('xs'), font('xs'), COLOR.textMuted, 'left');

    const puristW = 166;
    const puristX = RP_X + RP_W - 14 - puristW - 6;
    const puristY = top + 5;
    UIRenderer.drawPill(ctx, puristX, puristY, puristW, 26, profile.puristMode ? COLOR.accent : CONTROL.idle.fill);
    renderer.drawText(profile.puristMode ? 'PURIST MODE: ON' : 'PURIST MODE: OFF',
      puristX + puristW / 2, puristY + 13 + baselineOffset('xs'), font('xs', 'bold'),
      profile.puristMode ? COLOR.textOnAccent : COLOR.textMuted, 'center');
    hitboxes.push({ x: puristX, y: puristY, w: puristW, h: 26, action: { kind: 'TOGGLE_PURIST' } });

    // Perk cards (6 rows)
    const listTop = top + 46;
    const rowH = Math.min(62, Math.max(46, Math.floor((RP_Y + RP_H - listTop - 16 - (FLEET_PERKS.length - 1) * 6) / FLEET_PERKS.length)));
    let y = listTop;
    for (const def of FLEET_PERKS) {
      const lv      = purchasedPerkLevel(profile, def.id);
      const cost    = nextPerkCost(profile, def.id);
      const enabled = isPerkEnabled(profile, def.id);
      const canBuy  = cost !== null && profile.commendations >= cost;

      UIRenderer.drawSciFiPanel(ctx, RP_X + 14, y, RP_W - 28, rowH, {
        fillTop: COLOR.inset, fillBottom: COLOR.inset,
        borderColor: lv > 0 && enabled ? COLOR.accent : COLOR.divider,
      });

      // Name + level pips + bonus
      renderer.drawText(def.name, RP_X + 26, y + Math.round(rowH * 0.36), font('sm', 'bold'), COLOR.text, 'left');
      const pipX0 = RP_X + 220;
      for (let i = 0; i < def.maxLevel; i++) {
        renderer.drawRect(pipX0 + i * 16, y + Math.round(rowH * 0.24), 12, 8,
          i < lv ? (enabled ? COLOR.positive : COLOR.textDim) : COLOR.powerEmpty, true);
      }
      const bonusText = lv > 0 ? `${def.formatBonus(lv)}${enabled ? '' : ' (OFF)'}` : `Next: ${def.formatBonus(1)}`;
      renderer.drawText(`${def.description}  ·  ${bonusText}`,
        RP_X + 26, y + Math.round(rowH * 0.74), font('xs'), lv > 0 && enabled ? COLOR.positive : COLOR.textMuted, 'left');

      // Right buttons: ON/OFF toggle (when purchased) + Upgrade button
      const upgW = 112; const btnH = 26;
      const upgX = RP_X + RP_W - 24 - upgW;
      const btnY = y + Math.round((rowH - btnH) / 2);

      if (lv > 0 && !profile.puristMode) {
        const togW = 68;
        const togX = upgX - togW - 8;
        UIRenderer.drawPill(ctx, togX, btnY, togW, btnH, enabled ? COLOR.positive : CONTROL.idle.fill);
        renderer.drawText(enabled ? 'ACTIVE' : 'OFF', togX + togW / 2, btnY + btnH / 2 + baselineOffset('xs'),
          font('xs', 'bold'), enabled ? COLOR.textOnAccent : COLOR.textMuted, 'center');
        hitboxes.push({ x: togX, y: btnY, w: togW, h: btnH, action: { kind: 'TOGGLE_PERK', perkId: def.id } });
      }

      const upgStyle = cost === null ? CONTROL.disabled : canBuy ? CONTROL.confirm : CONTROL.disabled;
      UIRenderer.drawPill(ctx, upgX, btnY, upgW, btnH, upgStyle.fill);
      const upgLabel = cost === null ? 'MAXED' : `UPGRADE ★${cost}`;
      renderer.drawText(upgLabel, upgX + upgW / 2, btnY + btnH / 2 + baselineOffset('xs'),
        font('xs', 'bold'), upgStyle.text, 'center');
      if (canBuy) {
        hitboxes.push({ x: upgX, y: btnY, w: upgW, h: btnH, action: { kind: 'BUY_PERK', perkId: def.id } });
      }
      y += rowH + 6;
    }
  }

  private drawShipBayPanel(
    ctx: CanvasRenderingContext2D,
    RP_X: number, RP_Y: number, RP_W: number, RP_H: number,
    ship: ShipTemplate, unlocked: boolean,
  ): void {
    const { renderer } = this;
    UIRenderer.drawSciFiPanel(ctx, RP_X, RP_Y, RP_W, RP_H, { title: unlocked ? ship.name : `🔒 ${ship.name} (LOCKED)` });

    const allWeapons  = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
    const allAugments = AssetLoader.getJSON<AugmentTemplate[]>('augments') ?? [];
    const PILL_H = 22; const PILL_PAD = SPACE.sm; const PILL_GAP = SPACE.xs;
    const FONT = font('sm');
    const VALUE_FONT = font('sm', 'semibold');
    const HEAD_FONT = font('xs', 'bold');
    const STATS_W = Math.round(Math.max(360, Math.min(500, RP_W * 0.42)));
    const statsX  = RP_X + RP_W - STATS_W;
    const COL = statsX + 14;
    const COL_END = RP_X + RP_W - 14;

    const contentTop = RP_Y + PANEL.headerHeight + SPACE.md;
    const contentBot = RP_Y + RP_H - SPACE.md;
    const availW     = statsX - RP_X - SPACE.xl * 2;
    const availH     = Math.max(0, contentBot - contentTop - SPACE.xl * 2);
    const installedSet = new Set(ship.systems.map((s) => s.type));

    ctx.save();
    if (!unlocked) ctx.globalAlpha = 0.4;
    drawConfiguredShip(renderer, {
      spec: hullSpecOf(ship.id, 'PLAYER'),
      rooms: ship.rooms.map((rm) => ({
        roomId: rm.roomId, x: rm.x, y: rm.y, width: rm.width, height: rm.height, system: rm.system,
        installedSystem: rm.system !== undefined && installedSet.has(rm.system) ? rm.system : undefined,
      })),
      weapons: ship.startingWeapons,
      augments: ship.startingAugments,
      crew: ship.startingCrew.map((c) => ({ race: c.race, roomId: c.roomId })),
    }, (RP_X + statsX) / 2, (contentTop + contentBot) / 2, availW, availH);
    ctx.restore();

    if (!unlocked) {
      const boxW = Math.min(availW + 24, 380);
      const boxH = 64;
      const bx = Math.round((RP_X + statsX) / 2 - boxW / 2);
      const by = Math.round((contentTop + contentBot) / 2 - boxH / 2);
      UIRenderer.drawSciFiPanel(ctx, bx, by, boxW, boxH, { borderColor: COLOR.warning });
      renderer.drawText('UNLOCK CONDITION', bx + boxW / 2, by + 22, font('xs', 'bold'), COLOR.warning, 'center');
      renderer.drawText(shipUnlockHint(ship.id), bx + boxW / 2, by + 44, font('sm'), COLOR.text, 'center');
    }

    renderer.drawLine(statsX, contentTop, statsX, contentBot, COLOR.divider, 1);

    let dy = contentTop + SPACE.xs;
    let x  = COL;
    const newRow = (): void => { if (x > COL) { dy += PILL_H + PILL_GAP; x = COL; } };
    const stat = (label: string, value: string): void => {
      const pw = renderer.measureText(value, VALUE_FONT) + PILL_PAD * 2;
      const w  = pw + (label === '' ? 0 : SPACE.sm + renderer.measureText(label, FONT));
      if (x > COL && x + w > COL_END) newRow();
      UIRenderer.drawPill(ctx, x, dy, pw, PILL_H, COLOR.accentDim);
      renderer.drawText(value, x + PILL_PAD, dy + PILL_H / 2 + baselineOffset('sm'), VALUE_FONT, COLOR.text, 'left');
      if (label !== '') renderer.drawText(label, x + pw + SPACE.sm, dy + PILL_H / 2 + baselineOffset('sm'), FONT, COLOR.textMuted, 'left');
      x += w + SPACE.md;
    };
    const heading = (text: string): void => {
      newRow(); dy += 4;
      renderer.drawText(text, COL, dy + 12, HEAD_FONT, COLOR.textDim, 'left');
      dy += 18;
    };

    stat('Hull', String(ship.maxHull));
    stat('Reactor', `${ship.startingReactorPower}⚡`);
    heading('SYSTEMS');
    for (const sys of ship.systems) {
      const pw = 24 + renderer.measureText(`Lv ${sys.level}`, VALUE_FONT) + PILL_PAD * 2;
      const w  = pw + SPACE.sm + renderer.measureText(sys.type, FONT);
      if (x > COL && x + w > COL_END) newRow();
      UIRenderer.drawPill(ctx, x, dy, pw, PILL_H, COLOR.accentDim);
      drawSystemIcon(renderer, sys.type, COLOR.accent, x + 5, dy + 3, 16);
      renderer.drawText(`Lv ${sys.level}`, x + 24, dy + PILL_H / 2 + baselineOffset('sm'), VALUE_FONT, COLOR.text, 'left');
      renderer.drawText(sys.type, x + pw + SPACE.sm, dy + PILL_H / 2 + baselineOffset('sm'), FONT, COLOR.textMuted, 'left');
      x += w + SPACE.md;
    }

    heading('WEAPONS');
    for (const wId of ship.startingWeapons) {
      newRow();
      const tpl = allWeapons.find((w) => w.id === wId);
      UIRenderer.drawPill(ctx, COL, dy, COL_END - COL, 26, COLOR.inset);
      drawWeaponSprite(renderer, wId, 'lit', COL + 6, dy + 4, 34, 18);
      renderer.drawText(tpl?.name ?? wId, COL + 48, dy + 13 + baselineOffset('sm'), VALUE_FONT, COLOR.text, 'left');
      if (tpl !== undefined) {
        renderer.drawText(`${tpl.powerCost}⚡ · ${tpl.projectiles}×${tpl.damage.hull}`,
          COL_END - 8, dy + 13 + baselineOffset('xs'), font('xs'), COLOR.textMuted, 'right');
      }
      dy += 29;
    }

    if ((ship.startingAugments?.length ?? 0) > 0) {
      heading('AUGMENTS');
      for (const augId of ship.startingAugments ?? []) {
        newRow();
        const tpl = allAugments.find((a) => a.id === augId);
        UIRenderer.drawPill(ctx, COL, dy, COL_END - COL, 24, COLOR.inset);
        drawAugmentIcon(renderer, augId, COL + 6, dy + 3, 18);
        renderer.drawText(tpl?.name ?? augId, COL + 30, dy + 12 + baselineOffset('xs'), font('xs', 'semibold'), COLOR.accent, 'left');
        dy += 27;
      }
    }

    heading('CREW');
    for (const crew of ship.startingCrew) {
      const itemW = 136;
      if (x > COL && x + itemW > COL_END) { dy += 32; x = COL; }
      UIRenderer.drawPill(ctx, x, dy, itemW, 28, COLOR.inset);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 4, dy + 2, 24, 24);
      ctx.clip();
      drawCrewFigure(renderer, crew.race, 'PLAYER', 0, x + 16, dy + 42, 1.0);
      ctx.restore();
      renderer.drawText(crew.name, x + 32, dy + 12, font('xs', 'bold'), COLOR.text, 'left');
      renderer.drawText(crew.race, x + 32, dy + 23, font('xs'), COLOR.textMuted, 'left');
      x += itemW + SPACE.xs;
    }
  }

  private drawStatsPanel(
    ctx: CanvasRenderingContext2D,
    RP_X: number, RP_Y: number, RP_W: number, RP_H: number,
    profile: Readonly<MetaProfile>,
  ): void {
    const { renderer } = this;
    UIRenderer.drawSciFiPanel(ctx, RP_X, RP_Y, RP_W, RP_H, { title: 'Career Stats, High Scores & Achievements' });
    const top = RP_Y + PANEL.headerHeight + SPACE.md;
    const midX = RP_X + Math.round(RP_W * 0.48);

    // ── Left column: Lifetime stats + Top High Scores ──────────────────────
    const lw = midX - RP_X - 24;
    let ly = top;
    renderer.drawText('CAREER SUMMARY', RP_X + 14, ly + 10, font('xs', 'bold'), COLOR.textDim, 'left');
    ly += 20;
    const summaryRows: ReadonlyArray<readonly [string, string]> = [
      ['Total Runs / Victories', `${profile.stats.totalRuns}  /  ${profile.stats.totalVictories}`],
      ['Best Score',             profile.stats.bestScore.toLocaleString()],
      ['Furthest Sector',        profile.stats.bestSector > 0 ? `Sector ${profile.stats.bestSector}` : '—'],
      ['Ships Defeated',         String(profile.stats.totalShipsDefeated)],
      ['Beacons Explored',       String(profile.stats.totalBeacons)],
      ['Total Scrap Collected',  profile.stats.totalScrap.toLocaleString()],
    ];
    for (const [k, v] of summaryRows) {
      UIRenderer.drawPill(ctx, RP_X + 14, ly, lw, 24, COLOR.inset);
      renderer.drawText(k, RP_X + 24, ly + 12 + baselineOffset('xs'), font('xs'), COLOR.textMuted, 'left');
      renderer.drawText(v, RP_X + 14 + lw - 10, ly + 12 + baselineOffset('xs'), font('xs', 'bold'), COLOR.text, 'right');
      ly += 27;
    }

    ly += 10;
    renderer.drawText('TOP RUNS', RP_X + 14, ly + 10, font('xs', 'bold'), COLOR.textDim, 'left');
    ly += 20;
    if (profile.highScores.length === 0) {
      renderer.drawText('Complete a run to record your first high score.', RP_X + 14, ly + 14, font('sm'), COLOR.textMuted, 'left');
    } else {
      const maxRows = Math.min(profile.highScores.length, Math.max(1, Math.floor((RP_Y + RP_H - ly - 16) / 26)));
      for (let i = 0; i < maxRows; i++) {
        const hs = profile.highScores[i];
        UIRenderer.drawPill(ctx, RP_X + 14, ly, lw, 23, COLOR.inset);
        const badge = hs.won ? '★' : '·';
        renderer.drawText(`${i + 1}. ${badge} ${hs.shipName}`, RP_X + 22, ly + 12 + baselineOffset('xs'),
          font('xs', 'semibold'), hs.won ? COLOR.positive : COLOR.text, 'left');
        renderer.drawText(`S${hs.sectorReached} · ${hs.difficulty} · ${hs.score.toLocaleString()}`,
          RP_X + 14 + lw - 10, ly + 12 + baselineOffset('xs'), font('xs', 'bold'), COLOR.accent, 'right');
        ly += 26;
      }
    }

    // ── Right column: Achievements ─────────────────────────────────────────
    renderer.drawLine(midX, top, midX, RP_Y + RP_H - 14, COLOR.divider, 1);
    const rx = midX + 14;
    const rw = RP_X + RP_W - rx - 14;
    let ry = top;
    renderer.drawText(`ACHIEVEMENTS (${profile.achievements.length}/${ACHIEVEMENTS.length})`,
      rx, ry + 10, font('xs', 'bold'), COLOR.textDim, 'left');
    ry += 20;

    const achH = Math.min(34, Math.max(24, Math.floor((RP_Y + RP_H - ry - 14) / ACHIEVEMENTS.length) - 3));
    for (const ach of ACHIEVEMENTS) {
      const earned = profile.achievements.includes(ach.id);
      UIRenderer.drawPill(ctx, rx, ry, rw, achH, earned ? COLOR.accentDim : COLOR.inset);
      renderer.drawText(earned ? `🏆 ${ach.name}` : `○ ${ach.name}`,
        rx + 10, ry + Math.round(achH * 0.44), font('xs', 'bold'), earned ? COLOR.positive : COLOR.textDim, 'left');
      renderer.drawText(ach.description,
        rx + 10, ry + Math.round(achH * 0.84), font('xs'), earned ? COLOR.text : COLOR.textMuted, 'left');
      ry += achH + 3;
    }
  }
}
