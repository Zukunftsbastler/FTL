import type { SectorTemplate } from './SectorTemplate';

export const HAZARD_TYPES = ['ASTEROIDS', 'SOLAR_FLARE', 'ION_STORM', 'NEBULA'] as const;
export type HazardType = typeof HAZARD_TYPES[number];

/**
 * Fog-of-war state of a beacon.
 *   HIDDEN   — unknown to the player.
 *   ADJACENT — known to exist (neighbour of a visited beacon), contents unknown.
 *   VISIBLE  — contents revealed (EXIT, DISTRESS, STORE when adjacent, or "reveal map").
 *   VISITED  — the player has been here.
 */
export type NodeVisibility = 'HIDDEN' | 'ADJACENT' | 'VISIBLE' | 'VISITED';

/** Pre-assigned category; decides what happens when the player jumps there. */
export type NodeType = 'COMBAT' | 'STORE' | 'DISTRESS' | 'EVENT';

/** One beacon. Coordinates are canvas pixels at generation time. */
export interface StarMapNode {
  id:         number;
  readonly x: number;
  readonly y: number;
  label:      string;
  isExit:     boolean;
  readonly hazard: HazardType | null;
  visibility: NodeVisibility;
  nodeType:   NodeType;
}

/** Beacon map of the current sector (part of RunState). */
export interface StarMap {
  readonly sector: SectorTemplate | null;
  readonly nodes:  StarMapNode[];
  /** Undirected edges as node id pairs. */
  readonly edges:  Array<[number, number]>;
  currentNodeId:   number;
  /** Right edge of the rebel fleet's red zone in pixels; starts off-screen (negative). */
  rebelFleetX:     number;
}
