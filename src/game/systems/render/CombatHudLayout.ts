import { LayoutEngine } from '../../../engine/ui/LayoutEngine';
import { findComputedNodeById } from '../../../engine/ui/UITypes';
import { BOTTOM_HUD_H, ENEMY_PANEL_W, LEFT_PANEL_W, TOP_BAR_H } from '../../logic/CombatLayout';
import type { ComputedBounds, ComputedNode, UINode } from '../../../engine/ui/UITypes';

/** Border colour shared by all anchored HUD panels. */
export const UI_PANEL_BORDER = '#334455';

/**
 * Declarative combat HUD frame. Solved by LayoutEngine each frame and drawn by
 * UIRenderer.renderTree; HUD content systems look up their panel bounds by id.
 *
 *   Column (full canvas)
 *     ├── Row    — top bar: player-panel | spacer | enemy-panel
 *     ├── Row    — left-pillar | safe-zone (ships)
 *     └── Panel  — bottom-bar (reactor, systems, weapons)
 */
const COMBAT_HUD: UINode = {
  type: 'Column',
  width: '100%',
  height: '100%',
  children: [
    {
      type:   'Row',
      id:     'top-bar',
      height: TOP_BAR_H,
      children: [
        {
          type:    'Panel',
          id:      'player-panel',
          width:   400,
          content: { chamfer: 8, borderColor: UI_PANEL_BORDER, alpha: 0.92 },
        },
        { type: 'Spacer', flexGrow: 1 },
        {
          type:    'Panel',
          id:      'enemy-panel',
          width:   ENEMY_PANEL_W,
          content: { chamfer: 8, borderColor: UI_PANEL_BORDER, alpha: 0.92 },
        },
      ],
    },
    {
      type:     'Row',
      flexGrow: 1,
      children: [
        {
          type:    'Panel',
          id:      'left-pillar',
          width:   LEFT_PANEL_W,
          content: { chamfer: 10, borderColor: UI_PANEL_BORDER, alpha: 0.92 },
        },
        { type: 'Spacer', id: 'safe-zone', flexGrow: 1 },
      ],
    },
    {
      type:    'Panel',
      id:      'bottom-bar',
      height:  BOTTOM_HUD_H,
      content: { chamfer: 8, borderColor: UI_PANEL_BORDER, alpha: 0.92 },
    },
  ],
};

/** Holds the HUD layout solved for the current frame. */
export class CombatHudLayout {
  private result: ComputedNode | null = null;

  /** Solves the HUD tree for the given canvas size. Call once per frame before drawing. */
  solve(width: number, height: number): ComputedNode {
    this.result = LayoutEngine.computeLayout(COMBAT_HUD, { x: 0, y: 0, w: width, h: height });
    return this.result;
  }

  /** Bounds of a panel from the last solve, or undefined before the first solve. */
  getBounds(id: string): ComputedBounds | undefined {
    return this.result !== null ? findComputedNodeById(this.result, id)?.bounds : undefined;
  }
}
