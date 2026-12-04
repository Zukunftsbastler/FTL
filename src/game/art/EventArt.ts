import { el, g, linearGradient, radialGradient, svgDoc } from '../../engine/svg/Svg';
import { HAZARD_ART, HULL, ITEM_ART, SHOT_ART, SPACE_ART } from './ArtPalette';
import type { EventTemplate } from '../data/EventTemplate';

export const EVENT_BANNER_W = 616;
export const EVENT_BANNER_H = 104;
export const RUN_END_ART_W  = 280;
export const RUN_END_ART_H  = 92;

/** Modular scene backdrop categories for EventScreen (easily reskinned per setting/mod). */
export type EventBannerKind =
  | 'STATION'
  | 'DERELICT'
  | 'DISTRESS'
  | 'SOLAR_FLARE'
  | 'ASTEROIDS'
  | 'ION_STORM'
  | 'STORY'
  | 'SPACE';

/** Picks the best thematic banner for an event automatically from its metadata. */
export function eventBannerKind(event: EventTemplate): EventBannerKind {
  if (event.hazard === 'SOLAR_FLARE') return 'SOLAR_FLARE';
  if (event.hazard === 'ASTEROIDS')   return 'ASTEROIDS';
  if (event.hazard === 'ION_STORM')   return 'ION_STORM';
  if (event.choices.some((c) => c.openStore === true) || event.id.includes('merchant') || event.id.includes('trader')) {
    return 'STATION';
  }
  if (event.id.includes('derelict') || event.id.includes('abandoned') || event.id.includes('wreck') || event.id.includes('puzzle')) {
    return 'DERELICT';
  }
  if (event.type === 'DISTRESS' || event.id.includes('distress') || event.id.includes('fire_station')) {
    return 'DISTRESS';
  }
  if (event.type === 'STORY' || event.type === 'QUEST') return 'STORY';
  return 'SPACE';
}

const STARS = Array.from({ length: 28 }, (_, i) => {
  const x = ((i * 97 + 23) % (EVENT_BANNER_W - 20)) + 10;
  const y = ((i * 53 + 11) % (EVENT_BANNER_H - 16)) + 8;
  const r = (i % 3 === 0 ? 1.3 : 0.8);
  return el('circle', { cx: x, cy: y, r, fill: SPACE_ART.star, opacity: 0.35 + (i % 4) * 0.15 });
}).join('');

/** Builds a wide atmospheric SVG vignette for an Event modal header. */
export function buildEventBannerArt(kind: EventBannerKind): string {
  const w = EVENT_BANNER_W;
  const h = EVENT_BANNER_H;
  const baseDefs = [
    linearGradient('eb-bg', [[0, SPACE_ART.top], [1, SPACE_ART.bottom]]),
  ];
  let scene = '';

  switch (kind) {
    case 'STATION':
      scene = g({},
        // Orbital trading ring & docking spires
        el('ellipse', { cx: w * 0.5, cy: h * 0.6, rx: 140, ry: 22, fill: 'none', stroke: HULL.PLAYER.plateDark, 'stroke-width': 6 }),
        el('ellipse', { cx: w * 0.5, cy: h * 0.6, rx: 140, ry: 22, fill: 'none', stroke: HULL.PLAYER.accent, 'stroke-width': 1.5, 'stroke-dasharray': '10 6' }),
        el('rect', { x: w * 0.5 - 24, y: 18, width: 48, height: 64, rx: 6, fill: HULL.PLAYER.plateDark, stroke: HULL.PLAYER.edge, 'stroke-width': 2 }),
        el('rect', { x: w * 0.5 - 10, y: 26, width: 20, height: 8, rx: 2, fill: HULL.PLAYER.glowHalo }),
        el('circle', { cx: w * 0.5 - 92, cy: h * 0.58, r: 4, fill: ITEM_ART.scrapGold }),
        el('circle', { cx: w * 0.5 + 92, cy: h * 0.58, r: 4, fill: ITEM_ART.repairGreen }),
      );
      break;

    case 'DERELICT':
      scene = g({},
        // Drifting fractured hulk tilted in deep space
        g({ transform: `translate(${w * 0.5} ${h * 0.52}) rotate(-11)` },
          el('path', { d: 'M-90 -18 L-10 -24 L4 -4 L-16 20 L-88 14 Z', fill: HULL.ENEMY.plateDark, stroke: HULL.ENEMY.edge, 'stroke-width': 2 }),
          el('path', { d: 'M24 -16 L92 -10 L86 18 L18 14 L30 0 Z', fill: HULL.PLAYER.plateDark, stroke: HULL.PLAYER.edge, 'stroke-width': 2 }),
          el('circle', { cx: -40, cy: -4, r: 2.5, fill: HAZARD_ART.spark, opacity: 0.8 }),
          el('circle', { cx: 48, cy: 4, r: 2, fill: ITEM_ART.droneCyan, opacity: 0.7 }),
        ),
      );
      break;

    case 'DISTRESS':
      scene = g({},
        // Broadcasting distress buoy with pulsing signal arcs
        el('circle', { cx: w * 0.5, cy: h * 0.5, r: 34, fill: 'none', stroke: HAZARD_ART.flameOuter, 'stroke-width': 1.6, opacity: 0.35 }),
        el('circle', { cx: w * 0.5, cy: h * 0.5, r: 58, fill: 'none', stroke: HAZARD_ART.flameOuter, 'stroke-width': 1.3, opacity: 0.22, 'stroke-dasharray': '8 6' }),
        el('circle', { cx: w * 0.5, cy: h * 0.5, r: 10, fill: HULL.ENEMY.plateDark, stroke: HAZARD_ART.flameMid, 'stroke-width': 2 }),
        el('circle', { cx: w * 0.5, cy: h * 0.5, r: 4, fill: HAZARD_ART.flameCore }),
      );
      break;

    case 'SOLAR_FLARE':
      baseDefs.push(radialGradient('eb-sun', [[0, HAZARD_ART.flameCore, 1], [0.4, HAZARD_ART.flameMid, 0.9], [0.75, HAZARD_ART.flameOuter, 0.35], [1, HAZARD_ART.flameOuter, 0]]));
      scene = g({},
        el('circle', { cx: w * 0.82, cy: h * 0.95, r: 130, fill: 'url(#eb-sun)' }),
        el('path', { d: `M${w * 0.6} ${h} Q${w * 0.72} 22 ${w * 0.86} ${h}`, fill: 'none', stroke: HAZARD_ART.flameMid, 'stroke-width': 3, opacity: 0.6 }),
      );
      break;

    case 'ASTEROIDS':
      scene = g({},
        ...[
          [95, 36, 18], [190, 72, 13], [310, 42, 22], [430, 68, 16], [525, 34, 20],
        ].map(([cx, cy, r]) => g({},
          el('circle', { cx, cy, r, fill: SHOT_ART.asteroidDark, stroke: SHOT_ART.asteroid, 'stroke-width': 1.5 }),
          el('circle', { cx: cx - r * 0.25, cy: cy - r * 0.2, r: r * 0.28, fill: SPACE_ART.top, opacity: 0.5 }),
        )),
      );
      break;

    case 'ION_STORM':
      baseDefs.push(radialGradient('eb-ion', [[0, SHOT_ART.ion, 0.45], [0.6, SHOT_ART.ion, 0.14], [1, SHOT_ART.ion, 0]]));
      scene = g({},
        el('ellipse', { cx: w * 0.35, cy: h * 0.5, rx: 190, ry: 60, fill: 'url(#eb-ion)' }),
        el('ellipse', { cx: w * 0.72, cy: h * 0.55, rx: 160, ry: 55, fill: 'url(#eb-ion)' }),
        el('path', { d: 'M240 16 L265 44 L250 52 L282 88', fill: 'none', stroke: SHOT_ART.ionCore, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }),
        el('path', { d: 'M430 14 L412 46 L426 52 L404 86', fill: 'none', stroke: SHOT_ART.ion, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }),
      );
      break;

    case 'STORY':
      baseDefs.push(radialGradient('eb-story', [[0, HULL.PLAYER.glowHalo, 0.5], [0.5, HULL.PLAYER.accent, 0.18], [1, HULL.PLAYER.accent, 0]]));
      scene = g({},
        el('circle', { cx: w * 0.5, cy: h * 0.5, r: 95, fill: 'url(#eb-story)' }),
        el('path', { d: `M${w * 0.5} 18 L${w * 0.5 + 18} ${h * 0.5} L${w * 0.5} ${h - 18} L${w * 0.5 - 18} ${h * 0.5} Z`, fill: HULL.PLAYER.plateDark, stroke: HULL.PLAYER.glowHalo, 'stroke-width': 1.6 }),
        el('ellipse', { cx: w * 0.5, cy: h * 0.5, rx: 52, ry: 14, fill: 'none', stroke: HULL.PLAYER.glowCore, 'stroke-width': 1.2, opacity: 0.75 }),
      );
      break;

    case 'SPACE':
      baseDefs.push(radialGradient('eb-planet', [[0, HULL.PLAYER.accent, 0.65], [0.6, HULL.PLAYER.deck, 0.85], [1, SPACE_ART.top, 1]]));
      scene = g({},
        el('circle', { cx: w * 0.78, cy: h * 1.15, r: 108, fill: 'url(#eb-planet)' }),
        el('ellipse', { cx: w * 0.78, cy: h * 1.15, rx: 148, ry: 20, fill: 'none', stroke: HULL.PLAYER.plateLight, 'stroke-width': 1.6, opacity: 0.35, transform: `rotate(-10 ${w * 0.78} ${h * 1.15})` }),
      );
      break;
  }

  return svgDoc(w, h,
    el('defs', {}, ...baseDefs),
    el('rect', { x: 0, y: 0, width: w, height: h, rx: 4, fill: 'url(#eb-bg)' }),
    STARS,
    scene,
  );
}

/** Dramatic SVG vignette for GameOverScreen (broken burning hull vs. victorious sunrise flight). */
export function buildRunEndArt(won: boolean): string {
  const w = RUN_END_ART_W;
  const h = RUN_END_ART_H;
  if (won) {
    return svgDoc(w, h,
      el('defs', {},
        radialGradient('win-glow', [[0, HULL.PLAYER.glowCore, 0.9], [0.4, HULL.PLAYER.glowHalo, 0.4], [1, HULL.PLAYER.glowHalo, 0]])),
      el('circle', { cx: w * 0.5, cy: h * 1.1, r: 100, fill: 'url(#win-glow)' }),
      // Triumphant ship silhouette cruising right
      el('path', { d: 'M84 48 L120 34 L176 38 L210 48 L176 58 L120 62 Z', fill: HULL.PLAYER.plateLight, stroke: HULL.PLAYER.edge, 'stroke-width': 2 }),
      el('path', { d: 'M98 38 L78 24 L92 24 L118 36 Z M98 58 L78 72 L92 72 L118 60 Z', fill: HULL.PLAYER.plateDark, stroke: HULL.PLAYER.edge, 'stroke-width': 1.5 }),
      el('ellipse', { cx: 74, cy: 48, rx: 22, ry: 6, fill: HULL.PLAYER.glowHalo, opacity: 0.85 }),
      el('ellipse', { cx: 80, cy: 48, rx: 10, ry: 3, fill: HULL.PLAYER.glowCore }),
    );
  }
  return svgDoc(w, h,
    el('defs', {},
      radialGradient('lost-glow', [[0, HAZARD_ART.flameMid, 0.75], [0.55, HAZARD_ART.flameOuter, 0.25], [1, HAZARD_ART.flameOuter, 0]])),
    el('circle', { cx: w * 0.5, cy: h * 0.52, r: 54, fill: 'url(#lost-glow)' }),
    // Split drifting wreck halves
    g({ transform: 'translate(105 48) rotate(-14)' },
      el('path', { d: 'M-48 -14 L10 -18 L24 -4 L6 14 L-44 12 Z', fill: HULL.PLAYER.plateDark, stroke: HULL.PLAYER.edge, 'stroke-width': 2 })),
    g({ transform: 'translate(182 54) rotate(18)' },
      el('path', { d: 'M-20 -12 L28 -8 L42 2 L24 14 L-14 10 Z', fill: HULL.PLAYER.plateDark, stroke: HULL.PLAYER.edge, 'stroke-width': 2 })),
    el('circle', { cx: 140, cy: 48, r: 6, fill: HAZARD_ART.flameCore }),
    el('circle', { cx: 126, cy: 36, r: 2.5, fill: HAZARD_ART.spark }),
    el('circle', { cx: 156, cy: 60, r: 2.5, fill: HAZARD_ART.spark }),
  );
}
