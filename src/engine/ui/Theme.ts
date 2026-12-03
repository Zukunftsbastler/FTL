/**
 * The one source of UI colours, type sizes, spacing and panel styles (P3-1).
 *
 * Every screen and HUD element draws with these tokens instead of literals, so a restyle is one
 * edit here and agents working on different screens stay visually consistent.
 *
 * Panel language: dark glass. Panels are a dark translucent fill with a thin blue border and a
 * small chamfer; the cyan accent marks what can be clicked or is selected.
 *
 * World art (hull sprites, planets, explosions, crew bodies) keeps its own palettes; this file is
 * for the interface on top of it.
 */

/** Interface colours by role, not by hue. */
export const COLOR = {
  // ── Surfaces ──
  /** Full-screen backdrop behind menus. */
  backdrop:     '#04070d',
  /** Panel fill, top and bottom of its vertical gradient. */
  panelTop:     'rgba(22,31,47,0.94)',
  panelBottom:  'rgba(11,16,26,0.94)',
  /** Header bar of a titled panel. */
  panelHeader:  'rgba(31,45,68,0.96)',
  /** Rows, cards and wells inside a panel. */
  inset:        'rgba(5,9,17,0.80)',
  insetHover:   'rgba(22,44,66,0.90)',
  /** Dims the scene behind a modal. */
  scrim:        'rgba(0,0,0,0.55)',
  /** Darker scrim around a tutorial spotlight, so the highlighted element stands out. */
  scrimStrong:  'rgba(0,0,0,0.72)',

  // ── Lines ──
  border:       '#3d5a80',
  borderStrong: '#79a8dc',
  divider:      '#22324a',

  // ── Text ──
  text:         '#e6eef8',
  textMuted:    '#9fb1c6',
  textDim:      '#5f7189',
  /** Text on an accent-filled surface (selected pill, lit button). */
  textOnAccent: '#03141d',

  // ── Accent & states ──
  accent:       '#2fd0e0',
  accentHover:  '#7ee6f0',
  accentDim:    'rgba(47,208,224,0.18)',
  positive:     '#4cd964',
  warning:      '#ffc83d',
  danger:       '#ff4d4d',
  /** Ion damage and ion-locked power. */
  ion:          '#4da6ff',
  /** Power bars (system and reactor). */
  power:        '#4cd964',
  powerEmpty:   '#2a3646',
  /** Hull bars and other health. */
  hull:         '#4cd964',
  shield:       '#4da6ff',
  scrap:        '#ffc83d',
  /** Nebula sectors and beacons. */
  nebula:       '#a970ff',
  /** Who something belongs to. */
  player:       '#4da6ff',
  enemy:        '#ff6b4d',

  // ── Disabled controls ──
  disabledFill:   'rgba(20,24,30,0.85)',
  disabledBorder: '#2b323c',
  disabledText:   '#4f5a68',
} as const;

/** Power bars (system and reactor pips) by state: fill and outline. */
export const PIP = {
  /** System bar powered from the reactor; free reactor bar. */
  powered: { fill: COLOR.power,      border: '#a6f0b4' },
  /** System bar powered by a Zoltan crew member. */
  zoltan:  { fill: COLOR.warning,    border: '#ffe08a' },
  /** Bar locked by ion damage or an ion storm. */
  ion:     { fill: COLOR.ion,        border: '#a6d0ff' },
  /** Bar destroyed by system damage. */
  damaged: { fill: COLOR.danger,     border: '#ff9a9a' },
  /** Unpowered system bar. */
  empty:   { fill: COLOR.powerEmpty, border: '#4c5866' },
  /** Reactor bar allocated to a system. */
  used:    { fill: '#1f3a26',        border: '#2f4a36' },
} as const;

/** Star-map beacon fills by what the beacon holds. */
export const BEACON = {
  event:    '#aaddff',
  combat:   '#cc4433',
  store:    '#44cc77',
  distress: '#ddaa22',
  exit:     '#ffdd44',
  visited:  '#1a2e3e',
  unknown:  '#4a3c10',
} as const;

/** Type scale. Nothing smaller than `xs` is readable on a 1× screen. */
export const FONT_SIZE = {
  xs:  11,
  sm:  13,
  md:  15,
  lg:  20,
  xl:  28,
  xxl: 44,
} as const;

export type FontSize = keyof typeof FONT_SIZE;
export type FontWeight = 'regular' | 'semibold' | 'bold';

/** Self-hosted (see main.ts), so it works under the CSP's `font-src 'self'`. */
export const FONT_FAMILY = "'Barlow', 'Segoe UI', system-ui, sans-serif";

const WEIGHT: Record<FontWeight, number> = { regular: 400, semibold: 600, bold: 700 };

/** CSS font string for a canvas context, e.g. `font('sm', 'bold')`. */
export function font(size: FontSize, weight: FontWeight = 'regular'): string {
  return `${WEIGHT[weight]} ${FONT_SIZE[size]}px ${FONT_FAMILY}`;
}

/** Baseline distance for wrapped text of a given size. */
export function lineHeight(size: FontSize): number {
  return Math.round(FONT_SIZE[size] * 1.4);
}

/** Offset from a box's vertical centre to the text baseline, for text of a given size. */
export function baselineOffset(size: FontSize): number {
  return Math.round(FONT_SIZE[size] * 0.36);
}

/** Spacing scale for padding, gaps and margins. */
export const SPACE = {
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  24,
  xxl: 32,
} as const;

/** Shape of panels, buttons and pills. */
export const PANEL = {
  borderWidth:  2,
  /** Largest corner cut; small panels cut less (see UIRenderer). */
  chamfer:      14,
  headerHeight: 30,
  pillHeight:   24,
  pillRadius:   6,
  buttonHeight: 36,
} as const;

/** Colours of a clickable control in one state. */
export interface ControlStyle {
  readonly fill:   string;
  readonly border: string;
  readonly text:   string;
}

/** Button and row states, shared by every screen. */
export const CONTROL = {
  idle:     { fill: COLOR.inset,        border: COLOR.border,         text: COLOR.text },
  hover:    { fill: COLOR.insetHover,   border: COLOR.accent,         text: COLOR.text },
  selected: { fill: COLOR.accent,       border: COLOR.accentHover,    text: COLOR.textOnAccent },
  disabled: { fill: COLOR.disabledFill, border: COLOR.disabledBorder, text: COLOR.disabledText },
  /** Buy, equip, upgrade: a positive action that is available. */
  confirm:  { fill: 'rgba(14,46,24,0.9)', border: COLOR.positive,     text: COLOR.positive },
  /** Unequip, sell, abandon: an action that takes something away. */
  danger:   { fill: 'rgba(60,14,14,0.9)', border: COLOR.danger,       text: COLOR.danger },
} as const satisfies Record<string, ControlStyle>;

/** Health bar colour: green above half, amber above a quarter, red below. */
export function healthColor(fraction: number): string {
  return fraction > 0.5 ? COLOR.positive : fraction > 0.25 ? COLOR.warning : COLOR.danger;
}

/** `#rrggbb` plus an alpha in 0–1 as `rgba(...)`, for tints derived from a token. */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (m === null) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}
