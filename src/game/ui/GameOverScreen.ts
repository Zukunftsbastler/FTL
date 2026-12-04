import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, SPACE, baselineOffset, font } from '../../engine/ui/Theme';
import { drawRunEndArt } from '../art/ArtSprites';
import { drawButton, inside } from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { RunEndSummary } from '../meta/RunSummary';

const GO_BTN_W = 210;
const GO_BTN_H = 44;
const PLATE_W  = 640;

/** How a run ended: the ship or crew was lost, or the flagship was destroyed. */
export type RunEnd = 'LOST' | 'WON';

/** End-of-run screen (lost or won) with score, run breakdown, and newly earned unlocks. */
export class GameOverScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(end: RunEnd, summary: RunEndSummary | null = null): 'RESTART' | null {
    const { renderer, input } = this;
    const { width, height } = renderer.getCanvasSize();
    const ctx = renderer.getContext();

    renderer.clear(COLOR.backdrop);
    const won = end === 'WON';
    const hasUnlocks = summary !== null && (summary.newlyUnlockedShips.length > 0 || summary.newlyUnlockedAchievements.length > 0);
    const plateH = summary === null ? 330 : (hasUnlocks ? 530 : 450);
    const px = Math.round(width / 2 - PLATE_W / 2);
    const py = Math.max(SPACE.md, Math.round(height / 2 - plateH / 2));

    UIRenderer.drawSciFiPanel(ctx, px, py, PLATE_W, plateH, { borderColor: won ? COLOR.positive : COLOR.danger });
    drawRunEndArt(renderer, won, width / 2, py + 62);
    renderer.drawText(won ? 'VICTORY' : 'GAME OVER', width / 2, py + 132, font('xxl', 'bold'),
      won ? COLOR.positive : COLOR.danger, 'center');

    const subtitle = summary !== null
      ? `${summary.shipName}  ·  ${summary.difficulty}  ·  Sector ${summary.sectorReached}`
      : (won ? 'The flagship is destroyed. Your crew made it through.' : 'Your ship was destroyed.');
    renderer.drawText(subtitle, width / 2, py + 160, font('sm'), COLOR.textMuted, 'center');

    if (summary !== null) {
      // Score & Fleet Commendations banner
      const scoreY = py + 178;
      UIRenderer.drawPill(ctx, px + 28, scoreY, PLATE_W - 56, 38, COLOR.inset);
      renderer.drawText(`+${summary.commendationsEarned} ★ COMMENDATIONS`, px + 42, scoreY + 19 + baselineOffset('xs'),
        font('xs', 'bold'), COLOR.positive, 'left');
      renderer.drawText(`SCORE:  ${summary.score.toLocaleString()}`, width / 2, scoreY + 19 + baselineOffset('lg'),
        font('lg', 'bold'), summary.isNewBest ? COLOR.warning : COLOR.accent, 'center');
      if (summary.isNewBest) {
        renderer.drawText('★ NEW HIGH SCORE', px + PLATE_W - 42, scoreY + 19 + baselineOffset('xs'),
          font('xs', 'bold'), COLOR.warning, 'right');
      }

      // 2-column run statistics grid
      const stats: ReadonlyArray<readonly [string, string]> = [
        ['Sector Reached',  String(summary.sectorReached)],
        ['Beacons Visited', String(summary.metrics.beaconsVisited)],
        ['Ships Defeated',  String(summary.metrics.shipsDefeated)],
        ['Scrap Collected', String(summary.metrics.scrapCollected)],
        ['Crew Kills',      String(summary.metrics.crewKills)],
        ['Upgrades Bought', String(summary.metrics.upgradesBought)],
      ];
      const colW = (PLATE_W - 72) / 2;
      const gridTop = scoreY + 50;
      stats.forEach(([label, val], i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const sx = px + 28 + col * (colW + 16);
        const sy = gridTop + row * 34;
        UIRenderer.drawPill(ctx, sx, sy, colW, 28, COLOR.inset);
        renderer.drawText(label, sx + 12, sy + 14 + baselineOffset('sm'), font('sm'), COLOR.textMuted, 'left');
        renderer.drawText(val, sx + colW - 12, sy + 14 + baselineOffset('sm'), font('sm', 'bold'), COLOR.text, 'right');
      });

      // Newly earned ships & achievements
      if (hasUnlocks) {
        let uy = gridTop + 114;
        UIRenderer.drawPill(ctx, px + 28, uy, PLATE_W - 56, 68, COLOR.accentDim);
        let lineY = uy + 20;
        if (summary.newlyUnlockedShips.length > 0) {
          const names = summary.newlyUnlockedShips.map((s) => s.name).join(', ');
          renderer.drawText(`★ SHIP UNLOCKED: ${names}`, width / 2, lineY, font('sm', 'bold'), COLOR.warning, 'center');
          lineY += 24;
        }
        if (summary.newlyUnlockedAchievements.length > 0) {
          const names = summary.newlyUnlockedAchievements.slice(0, 3).map((a) => a.name).join(' · ');
          const extra = summary.newlyUnlockedAchievements.length > 3 ? ` (+${summary.newlyUnlockedAchievements.length - 3})` : '';
          renderer.drawText(`🏆 ACHIEVEMENT: ${names}${extra}`, width / 2, lineY, font('sm', 'semibold'), COLOR.positive, 'center');
        }
      }
    }

    const button = { x: Math.round(width / 2 - GO_BTN_W / 2), y: py + plateH - GO_BTN_H - 22, w: GO_BTN_W, h: GO_BTN_H };
    const mouse  = input.getMousePosition();
    const idle   = won ? CONTROL.confirm : CONTROL.danger;
    drawButton(renderer, won ? 'Return to Hangar' : 'Return to Hangar', button, inside(mouse, button) ? CONTROL.hover : idle);

    return input.isMouseJustPressed(0) && inside(mouse, button) ? 'RESTART' : null;
  }
}
