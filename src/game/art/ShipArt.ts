import { TILE_SIZE } from '../constants';
import { el, g, linearGradient, polyD, radialGradient, roundedD, svgDoc, type Pt } from '../../engine/svg/Svg';
import { GLASS, ROOM, WEAPON_ART, hullPalette } from './ArtPalette';
import { buildHullAddons, type HullAddonKind } from './HullAddonArt';
import { ENGINE_GLOW, hullGeometry, type HullRoom } from './ShipHull';
import type { HullSpec } from './HullStyle';

/** A ship drawn as SVG, and where its grid sits inside the picture. */
export interface ShipArtResult {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
  /** Pixel position of grid tile (0,0) inside the picture. */
  readonly originX: number;
  readonly originY: number;
}

const T = TILE_SIZE;
/** Space kept around the drawing so strokes and glow are not clipped. */
const PAD = 12;

/**
 * Draws a ship: hull from `hullGeometry` (outline, fins, engines, canopy, weapon mounts) and
 * the rooms as lit deck floors with walls. Doors, crew, systems and damage are drawn on top
 * by the game. The grid is never mirrored (it is the game's); only the body around it is.
 */
export function buildShipArt(
  rooms: readonly HullRoom[],
  spec: HullSpec,
  addons: ReadonlyArray<HullAddonKind> = [],
): ShipArtResult {
  const geo  = hullGeometry(rooms, spec);
  const pal  = hullPalette(spec);
  const p    = geo.params;
  // The engine glow reaches past the solid hull at the stern.
  const { maxX, minY, maxY } = geo.bounds;
  const minX = geo.bounds.minX - ENGINE_GLOW;
  const width  = maxX - minX + PAD * 2;
  const height = maxY - minY + PAD * 2;

  // Nose-right frame → picture: shift, and mirror horizontally for ships flying left.
  const tx  = (x: number): number => (geo.noseRight ? x - minX + PAD : maxX + PAD - x);
  const ty  = (y: number): number => y - minY + PAD;
  const map = (pts: readonly Pt[]): Pt[] => pts.map((q) => ({ x: tx(q.x), y: ty(q.y) }));
  const id  = (s: string): string => `${spec.faction.toLowerCase()}-${spec.style.toLowerCase()}-${s}`;
  const dirX = geo.noseRight ? 1 : -1;

  const defs = el('defs', {},
    linearGradient(id('plate'), [[0, pal.plateLight], [0.55, pal.plateLight, 0.95], [1, pal.plateDark]]),
    linearGradient(id('fin'), [[0, pal.plateDark], [1, pal.plateLight]]),
    radialGradient(id('glow'), [[0, pal.glowCore, 1], [0.35, pal.glowHalo, 0.85], [1, pal.glowHalo, 0]]),
    linearGradient(id('glass'), [[0, GLASS.light], [1, GLASS.dark]]),
  );

  const engines = geo.pods.map((q) => g({},
    el('ellipse', { cx: tx(q.x - 6), cy: ty(q.cy), rx: 30, ry: q.h * 0.75, fill: `url(#${id('glow')})` }),
    el('rect', { x: Math.min(tx(q.x), tx(q.x + q.w)), y: ty(q.y), width: q.w, height: q.h, rx: Math.min(6, q.h / 3),
      fill: pal.plateDark, stroke: pal.edge, 'stroke-width': 2 }),
    el('rect', { x: Math.min(tx(q.x - 4), tx(q.x + 6)), y: ty(q.y + 3), width: 10, height: q.h - 6, rx: 3, fill: pal.glowHalo }),
  ));

  const fins = geo.fins.map((f) =>
    el('path', { d: roundedD(map(f), 6), fill: `url(#${id('fin')})`, stroke: pal.edge, 'stroke-width': 2 }));
  const spikes = geo.spikes.map((sp) =>
    el('path', { d: polyD(map(sp)), fill: pal.plateDark, stroke: pal.edge, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));

  const hull = el('path', {
    d: roundedD(map(geo.outline), p.radius), fill: `url(#${id('plate')})`, stroke: pal.edge, 'stroke-width': 2.5,
  });

  // Seams from the hull edge towards the deck at every column boundary.
  const seams: string[] = [];
  for (let i = 1; i < geo.cols; i++) {
    const c = geo.edges[i];
    const x = tx(i * T);
    seams.push(
      el('line', { x1: x, y1: ty(c.top + 3), x2: x, y2: ty(c.top + p.margin - 4), stroke: pal.seam, 'stroke-width': 1.2 }),
      el('line', { x1: x, y1: ty(c.bot - 3), x2: x, y2: ty(c.bot - p.margin + 4), stroke: pal.seam, 'stroke-width': 1.2 }),
    );
  }
  const stripe = el('path', {
    d: polyD(map([
      { x: geo.frontX - T * 0.8, y: geo.frontTop + 7 },
      { x: geo.frontX + geo.noseLen * 0.5, y: geo.frontTop + (geo.midF - geo.frontTop) * 0.42 },
    ]), false),
    stroke: pal.accent, 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none',
  });

  // Cockpit canopy behind the nose tip, or a sensor eye on automated ships.
  const nx = geo.frontX, nl = geo.noseLen, my = geo.midF;
  const canopy = p.canopy === 'eye'
    ? g({},
      el('circle', { cx: tx(nx + nl * 0.45), cy: ty(my), r: 8, fill: pal.plateDark, stroke: pal.edge, 'stroke-width': 1.5 }),
      el('circle', { cx: tx(nx + nl * 0.45), cy: ty(my), r: 4.5, fill: pal.glowCore }),
      el('circle', { cx: tx(nx + nl * 0.45), cy: ty(my), r: 2, fill: '#ffffff', opacity: 0.85 }))
    : el('path', {
      d: roundedD(map([
        { x: nx + nl * 0.18, y: my - 9 }, { x: nx + nl * 0.62, y: my - 5 },
        { x: nx + nl * 0.62, y: my + 5 }, { x: nx + nl * 0.18, y: my + 9 },
      ]), 4),
      fill: `url(#${id('glass')})`, stroke: pal.edge, 'stroke-width': 1.5,
    });

  // Flush mounting brackets on the 4 hardpoints (actual equipped weapons are drawn by WeaponMountRenderSystem).
  const sockets = geo.mounts.map((m) => {
    const bx = tx(m.x);
    const by = ty(m.y);
    return g({},
      el('rect', {
        x: bx - 7, y: m.dir < 0 ? by - 4 : by - 1, width: 14, height: 5, rx: 1.5,
        fill: WEAPON_ART.socketFill, stroke: pal.edge, 'stroke-width': 1.2,
      }),
      el('circle', { cx: bx, cy: m.dir < 0 ? by - 1.5 : by + 1.5, r: 1.2, fill: pal.seam }),
    );
  });

  // External hardware add-ons for installed systems & augments.
  const addonMarkup = buildHullAddons(geo, pal, addons, { tx, ty, map, dirX });

  // Rooms in grid coordinates.
  const ox = geo.noseRight ? -minX + PAD : maxX + PAD - geo.cols * T;
  const oy = -minY + PAD;
  const deck = rooms.map((r) => el('rect', {
    x: ox + r.x * T - 5, y: oy + r.y * T - 5, width: r.width * T + 10, height: r.height * T + 10, rx: 4, fill: pal.deck,
  }));
  const floors = rooms.map((r) => {
    const x = ox + r.x * T, y = oy + r.y * T, w = r.width * T, h = r.height * T;
    const tiles: string[] = [];
    for (let i = 1; i < r.width; i++) tiles.push(el('line', { x1: x + i * T, y1: y, x2: x + i * T, y2: y + h, stroke: ROOM.floorTile, 'stroke-width': 1 }));
    for (let j = 1; j < r.height; j++) tiles.push(el('line', { x1: x, y1: y + j * T, x2: x + w, y2: y + j * T, stroke: ROOM.floorTile, 'stroke-width': 1 }));
    return g({}, el('rect', { x, y, width: w, height: h, fill: ROOM.floor }), ...tiles);
  });
  const walls = rooms.map((r) => el('rect', {
    x: ox + r.x * T, y: oy + r.y * T, width: r.width * T, height: r.height * T,
    fill: 'none', stroke: ROOM.wall, 'stroke-width': 3,
  }));

  const svg = svgDoc(width, height, defs, ...engines, ...fins, ...spikes, ...addonMarkup, hull, ...seams, stripe, canopy, ...sockets, ...deck, ...floors, ...walls);
  return { svg, width, height, originX: ox, originY: oy };
}

/** Cache key of a ship picture: style, faction, room layout and installed hull add-ons. */
export function shipArtKey(
  rooms: readonly HullRoom[],
  spec: HullSpec,
  addons: ReadonlyArray<HullAddonKind> = [],
): string {
  const layout = rooms.map((r) => `${r.x},${r.y},${r.width},${r.height}`).join(';');
  const ext = addons.length > 0 ? `:${addons.join(',')}` : '';
  return `ship:${spec.faction}:${spec.style}:${layout}${ext}`;
}

/** Mirrors a layout left↔right (grid coordinates); used to turn a nose-left blueprint around. */
export function mirrorRooms<R extends HullRoom>(rooms: readonly R[]): R[] {
  const W = Math.max(...rooms.map((r) => r.x + r.width));
  return rooms.map((r) => ({ ...r, x: W - r.x - r.width }));
}
