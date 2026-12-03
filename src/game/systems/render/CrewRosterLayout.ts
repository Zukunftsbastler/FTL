import { TOP_BAR_H } from '../../logic/CombatLayout';

/**
 * Geometry of the crew column: crew cards hanging from a rail at the left edge, one per crew
 * member, and the skill sheet of the selected crew member right below them.
 */
export const ROSTER = {
  /** The rail runs down at this x, from the status plate to the last card. */
  railX:    6,
  x:        14,
  y:        TOP_BAR_H + 14,
  w:        162,
  rowH:     40,
  rowGap:   6,
  /** Portrait box at the card's left. */
  portrait: 32,
  barH:     6,
  /** The original caps a crew at eight. */
  maxRows:  8,
} as const;

/** Top of card `i`. */
export function rosterRowY(i: number): number {
  return ROSTER.y + i * (ROSTER.rowH + ROSTER.rowGap);
}

/** Y of the bottom edge of the crew list for `rows` crew members. */
export function rosterBottom(rows: number): number {
  return rosterRowY(Math.min(rows, ROSTER.maxRows)) - ROSTER.rowGap;
}
