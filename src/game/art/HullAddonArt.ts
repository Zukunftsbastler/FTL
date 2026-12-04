import { el, g, polyD, type Pt } from '../../engine/svg/Svg';
import { ITEM_ART, SHIELD_ART, WEAPON_ART } from './ArtPalette';
import type { HullGeometry } from './ShipHull';
import type { HullPalette } from './ArtPalette';
import type { SystemType } from '../data/SystemType';

/**
 * External hardware attachments mounted onto a ship's hull based on its installed systems
 * and augments. Pure SVG snippets embedded into `ShipArt` (so combat ships and every ship
 * preview share the exact same silhouette changes as the player buys upgrades).
 */

export type HullAddonKind =
  | 'CLOAKING'
  | 'DRONE_CONTROL'
  | 'SHIELDS'
  | 'SENSORS'
  | 'scrap_recovery_arm'
  | 'long_ranged_scanners';

/** Extracts the external hull add-ons visible for a ship's installed systems & augments. */
export function collectHullAddons(
  systems: ReadonlyArray<SystemType>,
  augments: ReadonlyArray<string> = [],
): HullAddonKind[] {
  const out = new Set<HullAddonKind>();
  for (const s of systems) {
    if (s === 'CLOAKING' || s === 'DRONE_CONTROL' || s === 'SHIELDS' || s === 'SENSORS') out.add(s);
  }
  for (const a of augments) {
    if (a === 'scrap_recovery_arm' || a === 'long_ranged_scanners') out.add(a);
  }
  return [...out].sort();
}

export interface AddonTransform {
  readonly tx: (x: number) => number;
  readonly ty: (y: number) => number;
  readonly map: (pts: readonly Pt[]) => Pt[];
  readonly dirX: 1 | -1;
}

/** Builds SVG markup for all active hull add-ons in the ship picture's coordinate space. */
export function buildHullAddons(
  geo: HullGeometry,
  pal: HullPalette,
  addons: ReadonlyArray<HullAddonKind>,
  t: AddonTransform,
): string[] {
  if (addons.length === 0) return [];
  const pieces: string[] = [];
  const midCol = geo.edges[Math.floor(geo.cols / 2)] ?? geo.edges[0];
  const rearCol = geo.edges[0];
  const frontCol = geo.edges[geo.cols - 1];

  for (const addon of addons) {
    switch (addon) {
      case 'SHIELDS': {
        // Two small glowing shield projector domes on the upper and lower hull flanks.
        const sx = (geo.cols * 0.45) * 35;
        const dome = (y: number, dir: -1 | 1): string => g({},
          el('circle', { cx: t.tx(sx), cy: t.ty(y + dir * 2), r: 5.5, fill: pal.plateDark, stroke: pal.edge, 'stroke-width': 1.2 }),
          el('circle', { cx: t.tx(sx), cy: t.ty(y + dir * 2), r: 2.5, fill: SHIELD_ART[geo.noseRight ? 'PLAYER' : 'ENEMY'], opacity: 0.9 }),
        );
        pieces.push(dome(midCol.top, -1), dome(midCol.bot, 1));
        break;
      }
      case 'CLOAKING': {
        // Phase-baffle cooling vanes tucked along the forward shoulders.
        const cx = geo.frontX - 18;
        const vane = (y: number, dir: -1 | 1): string => el('path', {
          d: polyD(t.map([
            { x: cx - 14, y: y - dir * 1 },
            { x: cx - 8,  y: y + dir * 7 },
            { x: cx + 10, y: y + dir * 5 },
            { x: cx + 14, y: y - dir * 1 },
          ])),
          fill: pal.plateDark, stroke: WEAPON_ART.family.ION, 'stroke-width': 1.2, 'stroke-linejoin': 'round',
        });
        pieces.push(vane(frontCol.top, -1), vane(frontCol.bot, 1));
        break;
      }
      case 'DRONE_CONTROL': {
        // External drone launch bay hatch on the aft dorsal flank.
        const bx = 24;
        const by = rearCol.top - 5;
        const rx = Math.min(t.tx(bx - 11), t.tx(bx + 11));
        pieces.push(g({},
          el('rect', { x: rx, y: t.ty(by), width: 22, height: 8, rx: 2, fill: pal.plateDark, stroke: pal.edge, 'stroke-width': 1.3 }),
          el('line', { x1: rx + 4, y1: t.ty(by + 4), x2: rx + 18, y2: t.ty(by + 4), stroke: ITEM_ART.droneCyan, 'stroke-width': 1.6 }),
        ));
        break;
      }
      case 'SENSORS': {
        // Twin sensor prongs extending from the nose shoulder.
        const nx = geo.frontX + geo.noseLen * 0.45;
        const y0 = geo.midF - 11;
        const y1 = geo.midF + 11;
        pieces.push(g({},
          el('line', { x1: t.tx(nx), y1: t.ty(y0), x2: t.tx(nx + 13), y2: t.ty(y0 - 3), stroke: pal.edge, 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
          el('circle', { cx: t.tx(nx + 13), cy: t.ty(y0 - 3), r: 2.2, fill: pal.glowHalo }),
          el('line', { x1: t.tx(nx), y1: t.ty(y1), x2: t.tx(nx + 13), y2: t.ty(y1 + 3), stroke: pal.edge, 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
          el('circle', { cx: t.tx(nx + 13), cy: t.ty(y1 + 3), r: 2.2, fill: pal.glowHalo }),
        ));
        break;
      }
      case 'long_ranged_scanners': {
        // Forward parabolic radar dish on the top nose edge.
        const dx = geo.frontX + geo.noseLen * 0.25;
        const dy = frontCol.top - 3;
        pieces.push(g({},
          el('line', { x1: t.tx(dx), y1: t.ty(dy + 4), x2: t.tx(dx + 4), y2: t.ty(dy - 5), stroke: pal.edge, 'stroke-width': 2 }),
          el('path', {
            d: `M${t.tx(dx + 1)} ${t.ty(dy - 10)} Q${t.tx(dx + 11)} ${t.ty(dy - 5)} ${t.tx(dx + 1)} ${t.ty(dy)}`,
            fill: 'none', stroke: ITEM_ART.droneCyan, 'stroke-width': 2.2, 'stroke-linecap': 'round',
          }),
        ));
        break;
      }
      case 'scrap_recovery_arm': {
        // Articulated golden grapple arm folded beneath the aft hull.
        const ax = 28;
        const ay = rearCol.bot + 2;
        pieces.push(g({},
          el('path', {
            d: `M${t.tx(ax)} ${t.ty(ay)} L${t.tx(ax + 12)} ${t.ty(ay + 8)} L${t.tx(ax + 24)} ${t.ty(ay + 5)}`,
            fill: 'none', stroke: ITEM_ART.scrapGold, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
          }),
          el('path', {
            d: `M${t.tx(ax + 24)} ${t.ty(ay + 5)} L${t.tx(ax + 29)} ${t.ty(ay + 2)} M${t.tx(ax + 24)} ${t.ty(ay + 5)} L${t.tx(ax + 29)} ${t.ty(ay + 8)}`,
            fill: 'none', stroke: pal.edge, 'stroke-width': 1.8, 'stroke-linecap': 'round',
          }),
        ));
        break;
      }
    }
  }
  return pieces;
}
