import { SPACE } from '../../../engine/ui/Theme';
import { LEFT_PANEL_W, TOP_BAR_H } from '../../logic/CombatLayout';

/**
 * Geometry of the crew column: the crew list in the top-left corner, as tall as the crew
 * needs, and the skill sheet of the selected crew member right below it.
 */
export const ROSTER = {
  x:        SPACE.xs,
  y:        TOP_BAR_H + SPACE.sm,
  w:        LEFT_PANEL_W - SPACE.xs * 2,
  headerH:  22,
  rowH:     30,
  rowGap:   4,
  rowPad:   6,
  barH:     4,
  /** The original caps a crew at eight. */
  maxRows:  8,
} as const;

/** Y of the bottom edge of the crew list for `rows` crew members. */
export function rosterBottom(rows: number): number {
  const shown = Math.min(rows, ROSTER.maxRows);
  return ROSTER.y + ROSTER.headerH + shown * (ROSTER.rowH + ROSTER.rowGap) + SPACE.xs;
}
