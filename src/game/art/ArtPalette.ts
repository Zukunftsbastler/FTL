import type { FactionComponent } from '../components/FactionComponent';
import type { HullSpec, HullStyle } from './HullStyle';
import type { WeaponType } from '../data/WeaponType';

/**
 * Colours of the world art (ships, weapons, interiors, crew, items, icons).
 * The interface uses engine/ui/Theme; world art keeps its own palette in this one file so
 * reskinning the game for a different setting (e.g. Shadowrun, Fantasy) is a single-place swap.
 */

/** Hull colours of one faction / ship class. */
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

/** Per-style enemy hull palettes so raiders, scouts, drones and flagships read differently at a glance. */
const ENEMY_STYLE_HULL: Partial<Record<HullStyle, HullPalette>> = {
  RAIDER: {
    plateLight: '#6e7075', plateDark: '#383a40', edge: '#16181c', seam: '#4f525a',
    accent: '#d97828', deck: '#282a30', glowCore: '#fff1d6', glowHalo: '#ff9638',
  },
  SCOUT: {
    plateLight: '#758268', plateDark: '#3e4736', edge: '#181d14', seam: '#546149',
    accent: '#b83c3c', deck: '#293024', glowCore: '#fff4d4', glowHalo: '#ff7d38',
  },
  DRONE: {
    plateLight: '#68717c', plateDark: '#323840', edge: '#14171c', seam: '#4b525c',
    accent: '#e03c31', deck: '#23282e', glowCore: '#ffd6d0', glowHalo: '#ff4a3d',
  },
  FLAGSHIP: {
    plateLight: '#8c756c', plateDark: '#473632', edge: '#1a1210', seam: '#634f48',
    accent: '#e6522e', deck: '#302320', glowCore: '#fff5dc', glowHalo: '#ff6e2e',
  },
};

/** Resolves the hull palette for a ship spec (faction + hull style). */
export function hullPalette(spec: HullSpec): HullPalette {
  if (spec.faction === 'ENEMY') return ENEMY_STYLE_HULL[spec.style] ?? HULL.ENEMY;
  return HULL.PLAYER;
}

/** Room interiors (shared by every ship). */
export const ROOM = {
  floor:     '#b9c1c9',
  floorTile: '#a7b0ba',
  wall:      '#1c2229',
  door:      '#d79a3a',
  doorEdge:  '#6b4a16',
} as const;

/** Low-contrast top-down room hardware colours (readable under crew, icons and pips). */
export const INTERIOR_ART = {
  chassis:     '#68727d',
  chassisDark: '#434b54',
  edge:        '#272d34',
  screen:      '#233544',
  screenGlow:  '#6ad0e8',
  shieldGlow:  '#5eb4ff',
  medGlow:     '#57d67a',
  padRim:      '#4a5562',
  padGlow:     '#5be2f5',
  o2Tank:      '#7e95a8',
  engineCore:  '#d98b3c',
  cloakGlow:   '#7f9bff',
  crate:       '#8c959f',
} as const;

/** System icon colour in a room, by state (drawn on the light floor). */
export const SYSTEM_STATE_ART = {
  powered: '#2f8f4a',
  off:     '#76818d',
  damaged: '#c8352a',
  ion:     '#2f7fd8',
} as const;

/** Weapon module art colours (shared by hull mounts, shop cards, HUD slots and loot). */
export const WEAPON_ART = {
  bodyLight:  '#adb6c0',
  bodyMid:    '#747e8a',
  bodyDark:   '#404852',
  outline:    '#181d24',
  socketFill: '#2c333c',
  hazard:     '#e6b83a',
  hazardDark: '#23262b',
  offTint:    '#5c6672',
  muzzleCore: '#ffffff',
  family: {
    LASER:   '#5dff6a',
    MISSILE: '#ff6b4a',
    BEAM:    '#ffc947',
    ION:     '#5ff4ff',
  } as Record<WeaponType, string>,
  flakAccent: '#d99a4e',
} as const;

/** Shop & loot item illustration colours. */
export const ITEM_ART = {
  outline:     '#181d24',
  metalLight:  '#bcc5cf',
  metalDark:   '#57616d',
  fuelBody:    '#e0a22e',
  fuelDark:    '#9c6814',
  missileRed:  '#d94a38',
  droneCyan:   '#38c9db',
  repairGreen: '#48c768',
  scrapGold:   '#f2be3d',
  scrapCopper: '#b87638',
  chipBoard:   '#28495c',
  chipGold:    '#f2c95c',
  zoltanGlow:  '#8df078',
} as const;

/** Fire, hull breach and hull damage scorch colours. */
export const HAZARD_ART = {
  flameOuter: '#ff7a1f',
  flameMid:   '#ffb52e',
  flameCore:  '#fff0a8',
  breachRim:  '#3a3f46',
  breachHole: '#05070c',
  star:       '#cdd8ff',
  scorch:     '#1b1715',
  crack:      '#101318',
  spark:      '#ffd86b',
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
  flak:        '#d49d5a',
  flakDark:    '#6b4c28',
  asteroid:    '#8a7d72',
  asteroidDark:'#4a423b',
} as const;
