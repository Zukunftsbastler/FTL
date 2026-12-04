import { el, g, linearGradient, polyD, svgDoc } from '../../engine/svg/Svg';
import { WEAPON_ART } from './ArtPalette';
import type { WeaponType } from '../data/WeaponType';

/** Logical canvas size of one weapon illustration (pointing right, +x). */
export const WEAPON_ART_W = 48;
export const WEAPON_ART_H = 24;

/** Discrete visual state cached by SvgRaster (continuous charge glow is painted on top). */
export type WeaponArtState = 'off' | 'lit' | 'ready';

interface DrawCtx {
  readonly accent: string;
  readonly glow: number;
  readonly bodyFill: string;
  readonly darkFill: string;
  readonly barrelStroke: string;
}

type WeaponDrawer = (ctx: DrawCtx) => string;

const O = WEAPON_ART.outline;
const SW = 1.2;

function glowDot(cx: number, cy: number, r: number, ctx: DrawCtx): string {
  return g({},
    ctx.glow > 0.3 ? el('circle', { cx, cy, r: r * 1.9, fill: ctx.accent, opacity: ctx.glow * 0.35 }) : '',
    el('circle', { cx, cy, r, fill: ctx.glow > 0 ? ctx.accent : WEAPON_ART.offTint, stroke: O, 'stroke-width': 0.7 }),
  );
}

function glowBar(x: number, y: number, w: number, h: number, ctx: DrawCtx): string {
  return g({},
    ctx.glow > 0.3 ? el('rect', { x: x - 1, y: y - 1, width: w + 2, height: h + 2, rx: 1.5, fill: ctx.accent, opacity: ctx.glow * 0.3 }) : '',
    el('rect', { x, y, width: w, height: h, rx: 1, fill: ctx.glow > 0 ? ctx.accent : WEAPON_ART.offTint, stroke: O, 'stroke-width': 0.6 }),
  );
}

// ── Laser family ──────────────────────────────────────────────────────────────

const burstLaser1: WeaponDrawer = (c) => g({},
  // Twin barrels
  el('rect', { x: 24, y: 7,  width: 17, height: 3.4, rx: 1, fill: c.darkFill, stroke: O, 'stroke-width': SW }),
  el('rect', { x: 24, y: 13.6, width: 17, height: 3.4, rx: 1, fill: c.darkFill, stroke: O, 'stroke-width': SW }),
  // Housing
  el('path', { d: 'M5 6 H25 L28 9 V15 L25 18 H5 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('rect', { x: 9, y: 8.5, width: 12, height: 7, rx: 1.5, fill: c.darkFill }),
  glowBar(12, 10.5, 9, 3, c),
  glowDot(41, 8.7, 1.5, c),
  glowDot(41, 15.3, 1.5, c),
);

const burstLaser2: WeaponDrawer = (c) => g({},
  // Triple barrel cluster
  el('rect', { x: 25, y: 5.5,  width: 18, height: 2.8, rx: 1, fill: c.darkFill, stroke: O, 'stroke-width': 1 }),
  el('rect', { x: 26, y: 10.6, width: 19, height: 2.8, rx: 1, fill: c.darkFill, stroke: O, 'stroke-width': 1 }),
  el('rect', { x: 25, y: 15.7, width: 18, height: 2.8, rx: 1, fill: c.darkFill, stroke: O, 'stroke-width': 1 }),
  // Barrel clamp + cooling ribs
  el('rect', { x: 31, y: 4.5, width: 4, height: 15, rx: 1, fill: c.bodyFill, stroke: O, 'stroke-width': 1 }),
  // Main chassis
  el('path', { d: 'M4 5 H24 L28 7.5 V16.5 L24 19 H4 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('line', { x1: 9, y1: 5, x2: 9, y2: 19, stroke: O, 'stroke-width': 1 }),
  glowBar(12, 8.2, 10, 2.4, c),
  glowBar(12, 13.4, 10, 2.4, c),
  glowDot(44.5, 12, 1.8, c),
);

const burstLaser3: WeaponDrawer = (c) => g({},
  // Heavy 5-barrel battery
  ...[4, 7.6, 11.2, 14.8, 18.4].map((y) =>
    el('rect', { x: 26, y, width: 18, height: 2.2, rx: 0.8, fill: c.darkFill, stroke: O, 'stroke-width': 0.9 })),
  el('rect', { x: 33, y: 3, width: 4.5, height: 18, rx: 1, fill: c.bodyFill, stroke: O, 'stroke-width': 1 }),
  // Bulky battery housing
  el('path', { d: 'M3 3.5 H24 L28 6 V18 L24 20.5 H3 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('rect', { x: 6, y: 6.5, width: 16, height: 11, rx: 2, fill: c.darkFill, stroke: O, 'stroke-width': 0.9 }),
  glowBar(8.5, 8.5, 11, 2.5, c),
  glowBar(8.5, 13, 11, 2.5, c),
  glowDot(44.5, 12, 2.1, c),
);

const heavyLaser1: WeaponDrawer = (c) => g({},
  // Thick single cannon with muzzle brake
  el('rect', { x: 22, y: 8, width: 18, height: 8, rx: 1.5, fill: c.darkFill, stroke: O, 'stroke-width': SW }),
  el('path', { d: 'M38 6.5 H44 L45 9 V15 L44 17.5 H38 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('line', { x1: 41, y1: 6.5, x2: 41, y2: 17.5, stroke: O, 'stroke-width': 1.2 }),
  // Compact armoured breech
  el('path', { d: 'M5 5.5 H22 L25 8 V16 L22 18.5 H5 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  glowBar(9, 9.5, 12, 5, c),
  glowDot(44.5, 12, 2, c),
);

const flak1: WeaponDrawer = (c) => g({},
  // Wide mortar funnel
  el('path', { d: 'M24 7 L43 4 V20 L24 17 Z', fill: c.darkFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('path', { d: 'M40 4.5 V19.5', stroke: WEAPON_ART.hazard, 'stroke-width': 2 }),
  // Scrap drum magazine + receiver
  el('path', { d: 'M4 5 H25 V19 H4 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('circle', { cx: 14, cy: 12, r: 5.5, fill: c.darkFill, stroke: O, 'stroke-width': 1 }),
  el('circle', { cx: 12.5, cy: 10.8, r: 1.3, fill: WEAPON_ART.flakAccent }),
  el('circle', { cx: 15.8, cy: 11.4, r: 1.4, fill: WEAPON_ART.bodyLight }),
  el('circle', { cx: 13.8, cy: 13.8, r: 1.3, fill: WEAPON_ART.flakAccent }),
  glowDot(29, 12, 1.8, c),
);

// ── Missile family ────────────────────────────────────────────────────────────

const letoMissile: WeaponDrawer = (c) => g({},
  // Single compact launch tube
  el('rect', { x: 6, y: 7.5, width: 32, height: 9, rx: 2, fill: c.bodyFill, stroke: O, 'stroke-width': SW }),
  el('rect', { x: 26, y: 7.5, width: 4, height: 9, fill: c.accent }),
  // Protruding warhead nose
  el('path', { d: 'M38 9 L45 12 L38 15 Z', fill: WEAPON_ART.bodyLight, stroke: O, 'stroke-width': 1 }),
  glowDot(13, 12, 1.8, c),
);

const artemisMissile: WeaponDrawer = (c) => g({},
  // Dual-cell box launcher
  el('rect', { x: 5, y: 5, width: 33, height: 14, rx: 2, fill: c.bodyFill, stroke: O, 'stroke-width': SW }),
  el('line', { x1: 5, y1: 12, x2: 38, y2: 12, stroke: O, 'stroke-width': 1.2 }),
  el('rect', { x: 27, y: 5.6, width: 4, height: 12.8, fill: WEAPON_ART.hazard }),
  el('path', { d: 'M38 6.4 L44.5 8.8 L38 11.2 Z', fill: c.accent, stroke: O, 'stroke-width': 1 }),
  el('path', { d: 'M38 12.8 L44.5 15.2 L38 17.6 Z', fill: c.accent, stroke: O, 'stroke-width': 1 }),
  glowDot(12, 8.8, 1.5, c),
  glowDot(12, 15.2, 1.5, c),
);

const hermesMissile: WeaponDrawer = (c) => g({},
  // Heavy armoured missile pod + targeting fin
  el('path', { d: 'M4 4.5 H34 L39 7 V17 L34 19.5 H4 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('rect', { x: 8, y: 8, width: 22, height: 8, rx: 1.5, fill: c.darkFill, stroke: O, 'stroke-width': 0.9 }),
  el('path', { d: 'M39 7.5 L46 12 L39 16.5 Z', fill: c.accent, stroke: O, 'stroke-width': 1.1 }),
  el('rect', { x: 25, y: 4.5, width: 5, height: 15, fill: c.darkFill, opacity: 0.75 }),
  glowBar(11, 10.5, 12, 3, c),
);

const pegasusMissile: WeaponDrawer = (c) => g({},
  // Twin side-by-side heavy pods
  el('rect', { x: 5, y: 3.5, width: 33, height: 7.2, rx: 2, fill: c.bodyFill, stroke: O, 'stroke-width': SW }),
  el('rect', { x: 5, y: 13.3, width: 33, height: 7.2, rx: 2, fill: c.bodyFill, stroke: O, 'stroke-width': SW }),
  el('rect', { x: 14, y: 10.7, width: 12, height: 2.6, fill: c.darkFill, stroke: O, 'stroke-width': 0.8 }),
  el('path', { d: 'M38 4.6 L45.5 7.1 L38 9.6 Z', fill: c.accent, stroke: O, 'stroke-width': 1 }),
  el('path', { d: 'M38 14.4 L45.5 16.9 L38 19.4 Z', fill: c.accent, stroke: O, 'stroke-width': 1 }),
  glowDot(11, 7.1, 1.5, c),
  glowDot(11, 16.9, 1.5, c),
);

const breachMissile: WeaponDrawer = (c) => g({},
  // Armoured siege pod with hazard stripes & drill-tip warhead
  el('path', { d: 'M3 4 H33 L36 6.5 V17.5 L33 20 H3 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('rect', { x: 24, y: 4.6, width: 7, height: 14.8, fill: WEAPON_ART.hazard }),
  el('path', { d: 'M24 9 L31 5 M24 14 L31 10 M24 19 L31 15', stroke: WEAPON_ART.hazardDark, 'stroke-width': 1.8 }),
  el('path', { d: polyD([{ x: 36, y: 7 }, { x: 46, y: 12 }, { x: 36, y: 17 }]), fill: c.darkFill, stroke: O, 'stroke-width': SW }),
  el('line', { x1: 39, y1: 8.6, x2: 39, y2: 15.4, stroke: c.accent, 'stroke-width': 1.4 }),
  el('line', { x1: 42, y1: 10.1, x2: 42, y2: 13.9, stroke: c.accent, 'stroke-width': 1.4 }),
  glowBar(8, 9.5, 11, 5, c),
);

// ── Beam family ───────────────────────────────────────────────────────────────

const miniBeam: WeaponDrawer = (c) => g({},
  // Compact focusing emitter
  el('path', { d: 'M6 7 H24 L31 9.5 V14.5 L24 17 H6 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('path', { d: 'M31 8.5 L40 6.5 V17.5 L31 15.5 Z', fill: c.darkFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  glowBar(11, 10.5, 12, 3, c),
  glowDot(40.5, 12, 2.4, c),
);

const halberdBeam: WeaponDrawer = (c) => g({},
  // Long open focus rail + twin capacitor coils
  el('rect', { x: 20, y: 7, width: 22, height: 2.6, rx: 1, fill: c.darkFill, stroke: O, 'stroke-width': 1 }),
  el('rect', { x: 20, y: 14.4, width: 22, height: 2.6, rx: 1, fill: c.darkFill, stroke: O, 'stroke-width': 1 }),
  glowBar(22, 10.6, 20, 2.8, c),
  el('rect', { x: 27, y: 5.5, width: 3.5, height: 13, rx: 1, fill: c.bodyFill, stroke: O, 'stroke-width': 1 }),
  el('rect', { x: 35, y: 5.5, width: 3.5, height: 13, rx: 1, fill: c.bodyFill, stroke: O, 'stroke-width': 1 }),
  el('path', { d: 'M4 5.5 H21 V18.5 H4 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  glowDot(43.5, 12, 2.4, c),
);

const glaiveBeam: WeaponDrawer = (c) => g({},
  // Heavy triple-coil projector + wide focusing prism
  el('path', { d: 'M19 5 L43 3.5 V20.5 L19 19 Z', fill: c.darkFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  glowBar(20, 9.5, 22, 5, c),
  ...[24, 30, 36].map((x) =>
    el('rect', { x, y: 4, width: 3, height: 16, rx: 1, fill: c.bodyFill, stroke: O, 'stroke-width': 1 })),
  el('path', { d: 'M3 4 H20 V20 H3 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('path', { d: 'M43 6 L46.5 12 L43 18 Z', fill: c.glow > 0 ? c.accent : WEAPON_ART.offTint, stroke: O, 'stroke-width': 1 }),
  glowBar(6.5, 8.5, 9, 7, c),
);

// ── Ion family ────────────────────────────────────────────────────────────────

const ionBlast1: WeaponDrawer = (c) => g({},
  // Open induction prongs with glowing orb core
  el('path', { d: 'M6 7 H24 V17 H6 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('path', { d: 'M24 7 H38 L42 9.5 M24 17 H38 L42 14.5', fill: 'none', stroke: c.darkFill, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
  el('path', { d: 'M24 7 H38 L42 9.5 M24 17 H38 L42 14.5', fill: 'none', stroke: O, 'stroke-width': 0.9, 'stroke-linecap': 'round' }),
  glowDot(35, 12, 3.4, c),
  glowBar(10, 10.5, 10, 3, c),
);

const ionBlast2: WeaponDrawer = (c) => g({},
  // Large twin-ring Tesla emitter
  el('path', { d: 'M4 5 H22 V19 H4 Z', fill: c.bodyFill, stroke: O, 'stroke-width': SW, 'stroke-linejoin': 'round' }),
  el('rect', { x: 22, y: 10.5, width: 20, height: 3, fill: c.darkFill, stroke: O, 'stroke-width': 1 }),
  el('ellipse', { cx: 29, cy: 12, rx: 2.6, ry: 7.5, fill: 'none', stroke: c.glow > 0 ? c.accent : WEAPON_ART.offTint, 'stroke-width': 2 }),
  el('ellipse', { cx: 36, cy: 12, rx: 2.4, ry: 6.5, fill: 'none', stroke: c.glow > 0 ? c.accent : WEAPON_ART.offTint, 'stroke-width': 2 }),
  glowDot(43, 12, 3.2, c),
  glowBar(8, 8.5, 10, 7, c),
);

// ── Modular registry (swappable per setting/mod) ──────────────────────────────

const WEAPON_BUILDERS: Record<string, { type: WeaponType; draw: WeaponDrawer; accent?: string }> = {
  burst_laser_1:   { type: 'LASER',   draw: burstLaser1 },
  burst_laser_2:   { type: 'LASER',   draw: burstLaser2 },
  burst_laser_3:   { type: 'LASER',   draw: burstLaser3 },
  heavy_laser_1:   { type: 'LASER',   draw: heavyLaser1 },
  flak_1:          { type: 'LASER',   draw: flak1, accent: WEAPON_ART.flakAccent },
  leto_missile:    { type: 'MISSILE', draw: letoMissile },
  artemis_missile: { type: 'MISSILE', draw: artemisMissile },
  hermes_missile:  { type: 'MISSILE', draw: hermesMissile },
  pegasus_missile: { type: 'MISSILE', draw: pegasusMissile },
  breach_missile:  { type: 'MISSILE', draw: breachMissile },
  mini_beam:       { type: 'BEAM',    draw: miniBeam },
  halberd_beam:    { type: 'BEAM',    draw: halberdBeam },
  glaive_beam:     { type: 'BEAM',    draw: glaiveBeam },
  ion_blast_1:     { type: 'ION',     draw: ionBlast1 },
  ion_blast_2:     { type: 'ION',     draw: ionBlast2 },
};

const FALLBACK_BY_TYPE: Record<WeaponType, WeaponDrawer> = {
  LASER:   burstLaser1,
  MISSILE: artemisMissile,
  BEAM:    miniBeam,
  ION:     ionBlast1,
};

/** Returns the accent colour of a weapon id or family (for UI badges & glow). */
export function weaponAccentColor(templateId: string, fallbackType: WeaponType = 'LASER'): string {
  const entry = WEAPON_BUILDERS[templateId];
  return entry?.accent ?? WEAPON_ART.family[entry?.type ?? fallbackType];
}

/**
 * Builds an SVG illustration of a weapon pointing right (+x).
 * Unknown IDs (e.g. from a future mod) fall back cleanly by `fallbackType`.
 */
export function buildWeaponArt(
  templateId: string,
  state: WeaponArtState = 'lit',
  fallbackType: WeaponType = 'LASER',
): string {
  const entry  = WEAPON_BUILDERS[templateId];
  const draw   = entry?.draw ?? FALLBACK_BY_TYPE[fallbackType];
  const accent = weaponAccentColor(templateId, fallbackType);
  const glow   = state === 'ready' ? 1 : state === 'lit' ? 0.55 : 0;
  const bodyTop = state === 'off' ? WEAPON_ART.bodyMid : WEAPON_ART.bodyLight;
  const bodyBot = state === 'off' ? WEAPON_ART.bodyDark : WEAPON_ART.bodyMid;

  const ctx: DrawCtx = {
    accent,
    glow,
    bodyFill:     'url(#w-body)',
    darkFill:     WEAPON_ART.bodyDark,
    barrelStroke: WEAPON_ART.outline,
  };

  return svgDoc(WEAPON_ART_W, WEAPON_ART_H,
    el('defs', {}, linearGradient('w-body', [[0, bodyTop], [1, bodyBot]])),
    draw(ctx),
  );
}
