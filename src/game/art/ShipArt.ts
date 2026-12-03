import { TILE_SIZE } from '../constants';
import { el, g, linearGradient, polyD, radialGradient, roundedD, svgDoc, type Pt } from '../../engine/svg/Svg';
import { HULL, ROOM, GLASS } from './ArtPalette';
import type { FactionComponent } from '../components/FactionComponent';
import type { RoomTemplate } from '../data/RoomTemplate';

/** A ship drawn as SVG, and where its grid sits inside the picture. */
export interface ShipArtResult {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
  /** Pixel position of grid tile (0,0) inside the picture. */
  readonly originX: number;
  readonly originY: number;
}

type RoomRect = Pick<RoomTemplate, 'x' | 'y' | 'width' | 'height'> & { readonly system?: string };

const T = TILE_SIZE;
/** Hull metal between the rooms and open space. */
const HULL_MARGIN = 16;
/** Space kept around the drawing so strokes and glow are not clipped. */
const PAD = 12;

/**
 * Builds the hull of a ship from its room layout: the outline follows the rooms column by
 * column (so every layout gets its own silhouette), the nose sits in front of the cockpit side,
 * engines at the stern. The player's ship flies right (nose right), every other ship left.
 * Rooms are drawn as lit deck floors with walls; doors, crew, systems and damage are drawn on
 * top by the game.
 */
export function buildShipArt(rooms: readonly RoomRect[], faction: FactionComponent['id']): ShipArtResult {
  const pal       = HULL[faction];
  const noseRight = faction === 'PLAYER';
  const W = Math.max(...rooms.map((r) => r.x + r.width));
  const H = Math.max(...rooms.map((r) => r.y + r.height));

  // Room extent per grid column (top and bottom edge in pixels).
  const cols = Array.from({ length: W }, (_, c) => {
    const inCol = rooms.filter((r) => c >= r.x && c < r.x + r.width);
    const top = inCol.length > 0 ? Math.min(...inCol.map((r) => r.y)) : 0;
    const bot = inCol.length > 0 ? Math.max(...inCol.map((r) => r.y + r.height)) : H;
    return { top: top * T - HULL_MARGIN, bot: bot * T + HULL_MARGIN };
  });

  // Build in a "nose right" frame (x grows towards the nose), mirror at the end if needed.
  const colAt = (i: number) => cols[noseRight ? i : W - 1 - i];
  const front = colAt(W - 1);
  const rear  = colAt(0);
  const midF  = (front.top + front.bot) / 2;
  const midR  = (rear.top + rear.bot) / 2;
  const sharp = faction !== 'PLAYER';
  const noseLen = T * (sharp ? 1.6 : 1.3);
  const rearX = -HULL_MARGIN;
  const frontX = W * T + HULL_MARGIN;

  const outline: Pt[] = [{ x: rearX, y: rear.top + 6 }];
  for (let i = 0; i < W; i++) {
    const c = colAt(i);
    outline.push({ x: i === 0 ? rearX + 10 : i * T, y: c.top }, { x: (i + 1) * T, y: c.top });
  }
  outline.push(
    { x: frontX, y: front.top + 4 },
    { x: frontX + noseLen * 0.55, y: front.top + (midF - front.top) * (sharp ? 0.55 : 0.35) },
    { x: frontX + noseLen, y: midF },
    { x: frontX + noseLen * 0.55, y: front.bot - (front.bot - midF) * (sharp ? 0.55 : 0.35) },
    { x: frontX, y: front.bot - 4 },
  );
  for (let i = W - 1; i >= 0; i--) {
    const c = colAt(i);
    outline.push({ x: (i + 1) * T, y: c.bot }, { x: i === 0 ? rearX + 10 : i * T, y: c.bot });
  }
  outline.push({ x: rearX, y: rear.bot - 6 });

  // Fins at the stern (swept wings for the player, blades for others).
  const finSpan = T * (sharp ? 0.9 : 0.8);
  const finTop: Pt[] = [
    { x: rearX + T * 0.2, y: rear.top + 2 },
    { x: rearX - T * (sharp ? 0.1 : 0.35), y: rear.top - finSpan },
    { x: rearX + T * (sharp ? 0.6 : 0.5), y: rear.top - finSpan },
    { x: rearX + T * (sharp ? 2.2 : 1.8), y: colAt(Math.min(W - 1, 1)).top + 2 },
  ];
  const finBot = finTop.map((p) => ({ x: p.x, y: 2 * midR - p.y }));

  // Engines: two pods behind the stern.
  const podLen = T * 0.7;
  const podH   = T * 0.36;
  const podDy  = Math.max(podH, (rear.bot - rear.top) * 0.27);
  const pods = [midR - podDy, midR + podDy].map((cy) => ({ x: rearX - podLen + 8, y: cy - podH / 2, w: podLen, h: podH, cy }));

  // Weapon mounts on the hull edge above and below the weapons room.
  const weapons = rooms.find((r) => r.system === 'WEAPONS');
  const mounts: Array<{ x: number; y: number; dir: 1 | -1 }> = [];
  if (weapons !== undefined) {
    const i  = noseRight ? weapons.x + weapons.width / 2 : W - (weapons.x + weapons.width / 2);
    const ci = Math.min(W - 1, Math.max(0, Math.floor(i)));
    mounts.push({ x: i * T, y: colAt(ci).top, dir: -1 }, { x: i * T, y: colAt(ci).bot, dir: 1 });
  }

  // Bounding box in the nose-right frame.
  const allX = [...outline.map((p) => p.x), ...finTop.map((p) => p.x), ...pods.map((p) => p.x - 26)];
  const allY = [...outline.map((p) => p.y), ...finTop.map((p) => p.y), ...finBot.map((p) => p.y),
    ...mounts.map((m) => m.y + m.dir * 14)];
  const minX = Math.min(...allX) - PAD;
  const maxX = Math.max(...allX) + PAD;
  const minY = Math.min(...allY) - PAD;
  const maxY = Math.max(...allY) + PAD;
  const width  = maxX - minX;
  const height = maxY - minY;

  // Nose-right frame → picture: shift, and mirror horizontally for ships flying left.
  const tx = (x: number): number => (noseRight ? x - minX : maxX - x);
  const ty = (y: number): number => y - minY;
  const map = (pts: readonly Pt[]): Pt[] => pts.map((p) => ({ x: tx(p.x), y: ty(p.y) }));
  const id = (s: string): string => `${faction.toLowerCase()}-${s}`;

  const defs = el('defs', {},
    linearGradient(id('plate'), [[0, pal.plateLight], [0.55, pal.plateLight, 0.95], [1, pal.plateDark]]),
    linearGradient(id('fin'), [[0, pal.plateDark], [1, pal.plateLight]]),
    radialGradient(id('glow'), [[0, pal.glowCore, 1], [0.35, pal.glowHalo, 0.85], [1, pal.glowHalo, 0]]),
    linearGradient(id('glass'), [[0, GLASS.light], [1, GLASS.dark]]),
  );

  // Engine glow and pods.
  const engines = pods.map((p) => g({},
    el('ellipse', { cx: tx(p.x - 6), cy: ty(p.cy), rx: 30, ry: p.h * 0.75, fill: `url(#${id('glow')})` }),
    el('rect', { x: Math.min(tx(p.x), tx(p.x + p.w)), y: ty(p.y), width: p.w, height: p.h, rx: 6,
      fill: pal.plateDark, stroke: pal.edge, 'stroke-width': 2 }),
    el('rect', { x: Math.min(tx(p.x - 4), tx(p.x + 6)), y: ty(p.y + 3), width: 10, height: p.h - 6, rx: 3, fill: pal.glowHalo }),
  ));

  const fins = [finTop, finBot].map((f) =>
    el('path', { d: roundedD(map(f), 6), fill: `url(#${id('fin')})`, stroke: pal.edge, 'stroke-width': 2 }));

  const hull = el('path', {
    d: roundedD(map(outline), sharp ? 5 : 16), fill: `url(#${id('plate')})`, stroke: pal.edge, 'stroke-width': 2.5,
  });

  // Seams from the hull edge to the deck at every column boundary, and an accent stripe.
  const seams: string[] = [];
  for (let i = 1; i < W; i++) {
    const c = colAt(i);
    const x = tx(i * T);
    seams.push(el('line', { x1: x, y1: ty(c.top + 3), x2: x, y2: ty(c.top + HULL_MARGIN - 4), stroke: pal.seam, 'stroke-width': 1.2 }));
    seams.push(el('line', { x1: x, y1: ty(c.bot - 3), x2: x, y2: ty(c.bot - HULL_MARGIN + 4), stroke: pal.seam, 'stroke-width': 1.2 }));
  }
  const stripe = el('path', {
    d: polyD(map([
      { x: frontX - T * 0.8, y: front.top + 7 }, { x: frontX + noseLen * 0.5, y: front.top + (midF - front.top) * 0.42 },
    ]), false),
    stroke: pal.accent, 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none',
  });

  // Cockpit canopy just behind the nose tip.
  const canopy = el('path', {
    d: roundedD(map([
      { x: frontX + noseLen * 0.18, y: midF - 9 }, { x: frontX + noseLen * 0.62, y: midF - 5 },
      { x: frontX + noseLen * 0.62, y: midF + 5 }, { x: frontX + noseLen * 0.18, y: midF + 9 },
    ]), 4),
    fill: `url(#${id('glass')})`, stroke: pal.edge, 'stroke-width': 1.5,
  });

  const guns = mounts.map((m) => {
    const bx = tx(m.x);
    const by = ty(m.y);
    const dirX = noseRight ? 1 : -1;
    return g({},
      el('rect', { x: bx - 9, y: m.dir < 0 ? by - 10 : by, width: 18, height: 10, rx: 3, fill: pal.plateDark, stroke: pal.edge, 'stroke-width': 1.5 }),
      el('line', { x1: bx, y1: by + m.dir * 5, x2: bx + dirX * 20, y2: by + m.dir * 5, stroke: pal.edge, 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
    );
  });

  // Rooms in grid coordinates (not mirrored: the grid is the game's).
  const ox = noseRight ? -minX : maxX - W * T;
  const oy = -minY;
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

  const svg = svgDoc(width, height, defs, ...engines, ...fins, hull, ...seams, stripe, canopy, ...guns, ...deck, ...floors, ...walls);
  return { svg, width, height, originX: ox, originY: oy };
}

/** Mirrors a layout left↔right (grid coordinates); used to turn a nose-left blueprint around. */
export function mirrorRooms<R extends RoomRect>(rooms: readonly R[]): R[] {
  const W = Math.max(...rooms.map((r) => r.x + r.width));
  return rooms.map((r) => ({ ...r, x: W - r.x - r.width }));
}
