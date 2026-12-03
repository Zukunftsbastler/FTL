import type { FactionComponent } from '../components/FactionComponent';

/**
 * Colours of the world art (ships, crew, icons). The interface uses engine/ui/Theme; world art
 * keeps its own palette, here in one place so every art builder agrees.
 */

/** Hull colours of one faction. */
export interface HullPalette {
  /** Plating, top (lit) and bottom (shaded). */
  readonly plateLight: string;
  readonly plateDark: string;
  /** Outline and seams. */
  readonly edge: string;
  readonly seam: string;
  /** Stripe and trim colour that identifies the faction. */
  readonly accent: string;
  /** Deck frame around the rooms. */
  readonly deck: string;
  /** Engine glow core and halo. */
  readonly glowCore: string;
  readonly glowHalo: string;
}

export const HULL: Record<FactionComponent['id'], HullPalette> = {
  PLAYER: {
    plateLight: '#d9dee4', plateDark: '#8e98a4', edge: '#2b323b', seam: '#77818d',
    accent: '#2fa7b8', deck: '#3a424c', glowCore: '#e9fbff', glowHalo: '#3fd0ff',
  },
  ENEMY: {
    plateLight: '#7d6e6a', plateDark: '#3e3433', edge: '#1a1414', seam: '#5a4b48',
    accent: '#c8452f', deck: '#2c2524', glowCore: '#fff1d6', glowHalo: '#ff8a3d',
  },
};

/** Room interiors (shared by every ship). */
export const ROOM = {
  floor:     '#b9c1c9',
  floorTile: '#a7b0ba',
  wall:      '#1c2229',
  door:      '#d79a3a',
  doorEdge:  '#6b4a16',
} as const;

/** Cockpit glass. */
export const GLASS = {
  dark:  '#163844',
  light: '#7fd6e6',
} as const;

/** Space backdrop of the mock-up and previews. */
export const SPACE_ART = {
  top:    '#070b14',
  bottom: '#0d1424',
  star:   '#cdd8ff',
} as const;
