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

/** System icon colour in a room, by state (drawn on the light floor). */
export const SYSTEM_STATE_ART = {
  powered: '#2f8f4a',
  off:     '#76818d',
  damaged: '#c8352a',
  ion:     '#2f7fd8',
} as const;

/** Fire and hull breach. */
export const HAZARD_ART = {
  flameOuter: '#ff7a1f',
  flameMid:   '#ffb52e',
  flameCore:  '#fff0a8',
  breachRim:  '#3a3f46',
  breachHole: '#05070c',
  star:       '#cdd8ff',
} as const;

/** Shield bubble tint per faction. */
export const SHIELD_ART: Record<FactionComponent['id'], string> = {
  PLAYER: '#59b8ff',
  ENEMY:  '#ff7a52',
};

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

/** Weapon fire: bolt colours per faction, ion and missile parts. */
export const SHOT_ART = {
  laser:       { PLAYER: '#5dff6a', ENEMY: '#ff4a3d' } as Record<FactionComponent['id'], string>,
  boltCore:    '#ffffff',
  ion:         '#5ff4ff',
  ionCore:     '#e8ffff',
  missileBody: '#c9cfd6',
  missileDark: '#5d6670',
  exhaust:     '#ffb347',
  exhaustCore: '#fff3c4',
} as const;
