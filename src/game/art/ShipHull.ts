import { TILE_SIZE } from '../constants';
import { HULL_STYLE, type HullSpec, type HullStyleParams } from './HullStyle';
import type { Pt } from '../../engine/svg/Svg';
import type { RoomTemplate } from '../data/RoomTemplate';

/** Room rectangle in grid tiles, optionally with its system (weapon mounts sit by WEAPONS). */
export type HullRoom = Pick<RoomTemplate, 'x' | 'y' | 'width' | 'height'> & { readonly system?: string };

/** Visible hull beyond the room bounding box on each side, in pixels (screen orientation). */
export interface HullMargins {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** One external weapon mount bracket in the nose-right frame. */
export interface HullMount {
  readonly x: number;
  readonly y: number;
  /** -1 = dorsal (top edge), +1 = ventral (bottom edge). */
  readonly dir: 1 | -1;
}

/** One weapon hardpoint in screen/world pixels for a ship positioned at grid origin (originX, originY). */
export interface WorldHardpoint {
  /** Mount anchor point on the hull edge. */
  readonly x: number;
  readonly y: number;
  /** Tip of the weapon barrel where projectiles/beams spawn. */
  readonly muzzleX: number;
  readonly muzzleY: number;
  /** -1 = top hull edge, +1 = bottom hull edge. */
  readonly dir: 1 | -1;
  /** +1 = pointing right (player), -1 = pointing left (enemy). */
  readonly facing: 1 | -1;
}

/** An engine pod: rectangle and centre line, in the nose-right frame. */
export interface HullPod { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly cy: number }

/**
 * Hull shapes of a ship, in a "nose right" frame whose origin is grid tile (0,0) and whose
 * x grows towards the nose. ShipArt mirrors this frame for ships flying left.
 */
export interface HullGeometry {
  readonly params: HullStyleParams;
  readonly noseRight: boolean;
  /** Grid size in tiles. */
  readonly cols: number;
  readonly rows: number;
  readonly outline: readonly Pt[];
  readonly fins: ReadonlyArray<readonly Pt[]>;
  readonly spikes: ReadonlyArray<readonly Pt[]>;
  readonly pods: readonly HullPod[];
  /** Four weapon hardpoints (slots 0–3: front-top, front-bottom, mid-top, mid-bottom). */
  readonly mounts: readonly HullMount[];
  /** Hull top/bottom edge per column, nose-right order. */
  readonly edges: ReadonlyArray<{ readonly top: number; readonly bot: number }>;
  readonly frontX: number;
  readonly frontTop: number;
  readonly noseLen: number;
  /** Centre line at the nose. */
  readonly midF: number;
  /** Bounding box of the solid hull (engine glow not included), nose-right frame. */
  readonly bounds: { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number };
}

const T = TILE_SIZE;
/** Engine glow reaches this far behind a pod. */
export const ENGINE_GLOW = 26;

/**
 * Builds the hull around a room layout: the outline follows the rooms column by column (so
 * every layout gets its own silhouette), the nose sits on the cockpit side, the engines at
 * the stern. Pure geometry, shared by the art (ShipArt) and the layout (hullMargins).
 */
export function hullGeometry(rooms: readonly HullRoom[], spec: HullSpec): HullGeometry {
  const p         = HULL_STYLE[spec.style];
  const noseRight = spec.faction === 'PLAYER';
  const W = Math.max(1, ...rooms.map((r) => r.x + r.width));
  const H = Math.max(1, ...rooms.map((r) => r.y + r.height));

  // Hull edge per grid column, then re-ordered so index 0 is the stern.
  const gridCols = Array.from({ length: W }, (_, c) => {
    const inCol = rooms.filter((r) => c >= r.x && c < r.x + r.width);
    const top = inCol.length > 0 ? Math.min(...inCol.map((r) => r.y)) : 0;
    const bot = inCol.length > 0 ? Math.max(...inCol.map((r) => r.y + r.height)) : H;
    return { top: top * T - p.margin, bot: bot * T + p.margin };
  });
  const edges = noseRight ? gridCols : [...gridCols].reverse();
  const col   = (i: number) => edges[Math.max(0, Math.min(W - 1, i))];
  const front = col(W - 1);
  const rear  = col(0);
  const midF  = (front.top + front.bot) / 2;
  const midR  = (rear.top + rear.bot) / 2;
  const rearX  = -p.margin;
  const frontX = W * T + p.margin;
  const noseLen = T * p.noseLen;

  // Outline: stern, top edge column by column, nose, bottom edge back.
  const outline: Pt[] = [{ x: rearX, y: rear.top + 6 }];
  for (let i = 0; i < W; i++) {
    const c = col(i);
    outline.push({ x: i === 0 ? rearX + 10 : i * T, y: c.top }, { x: (i + 1) * T, y: c.top });
  }
  const shoulderTop = front.top + (midF - front.top) * p.noseShoulder;
  const shoulderBot = front.bot - (front.bot - midF) * p.noseShoulder;
  outline.push({ x: frontX, y: front.top + 4 });
  if (p.bluntNose) {
    outline.push({ x: frontX + noseLen, y: shoulderTop }, { x: frontX + noseLen, y: shoulderBot });
  } else {
    outline.push({ x: frontX + noseLen * 0.55, y: shoulderTop }, { x: frontX + noseLen, y: midF }, { x: frontX + noseLen * 0.55, y: shoulderBot });
  }
  outline.push({ x: frontX, y: front.bot - 4 });
  for (let i = W - 1; i >= 0; i--) {
    const c = col(i);
    outline.push({ x: (i + 1) * T, y: c.bot }, { x: i === 0 ? rearX + 10 : i * T, y: c.bot });
  }
  outline.push({ x: rearX, y: rear.bot - 6 });

  // Stern fins (top and bottom spans may differ), optional mid fins.
  const baseLen = Math.min(2, W * 0.6);
  const fins: Pt[][] = [
    [
      { x: rearX + T * 0.2, y: rear.top + 2 },
      { x: rearX - T * p.finSweep, y: rear.top - T * p.finTop },
      { x: rearX - T * p.finSweep + T * 0.75, y: rear.top - T * p.finTop },
      { x: rearX + T * baseLen, y: col(1).top + 2 },
    ],
    [
      { x: rearX + T * 0.2, y: rear.bot - 2 },
      { x: rearX - T * p.finSweep, y: rear.bot + T * p.finBottom },
      { x: rearX - T * p.finSweep + T * 0.75, y: rear.bot + T * p.finBottom },
      { x: rearX + T * baseLen, y: col(1).bot - 2 },
    ],
  ];
  if (p.midFins && W >= 4) {
    const m = Math.floor(W * 0.55);
    const c = col(m);
    for (const [y, dir] of [[c.top, -1], [c.bot, 1]] as const) {
      fins.push([
        { x: m * T, y: y - dir * 2 },
        { x: m * T + T * 0.15, y: y + dir * T * 0.45 },
        { x: m * T + T * 0.6, y: y + dir * T * 0.45 },
        { x: m * T + T * 1.2, y: y - dir * 2 },
      ]);
    }
  }

  // Armour spikes along the edges (raiders).
  const spikes: Pt[][] = [];
  if (p.spikes) {
    for (let i = 1; i < W - 1; i += 2) {
      const c = col(i);
      spikes.push(
        [{ x: i * T + 6, y: c.top + 2 }, { x: i * T + T * 0.2, y: c.top - 12 }, { x: i * T + T * 0.55, y: c.top + 2 }],
        [{ x: i * T + 6, y: c.bot - 2 }, { x: i * T + T * 0.2, y: c.bot + 12 }, { x: i * T + T * 0.55, y: c.bot - 2 }],
      );
    }
  }

  // Engine pods behind the stern, spread over its height.
  const rearH  = rear.bot - rear.top;
  const podH   = p.pods === 1 ? T * 0.5 : p.pods >= 4 ? T * 0.3 : T * 0.36;
  const podLen = T * 0.7;
  const offsets =
      p.pods === 1 ? [0]
    : p.pods === 2 ? [-1, 1].map((s) => s * Math.max(podH, rearH * 0.27))
    : p.pods === 3 ? [0, -1, 1].map((s) => s * rearH * 0.3)
    :                [-0.34, -0.12, 0.12, 0.34].map((s) => s * rearH);
  const pods = offsets.map((dy) => {
    const cy = midR + dy;
    return { x: rearX - podLen + 8, y: cy - podH / 2, w: podLen, h: podH, cy };
  });

  // Four weapon hardpoints along the hull edges (front pair, then mid pair) for MAX_WEAPONS = 4.
  const mounts: HullMount[] = [];
  const frontColIdx = Math.max(0, Math.min(W - 1, Math.round((W - 1) * 0.78)));
  const midColIdx   = Math.max(0, Math.min(W - 1, Math.round((W - 1) * 0.38)));
  const pairCols    = frontColIdx === midColIdx ? [frontColIdx] : [frontColIdx, midColIdx];
  for (const ci of pairCols) {
    const c = col(ci);
    const mx = (ci + 0.5) * T;
    mounts.push({ x: mx, y: c.top, dir: -1 }, { x: mx, y: c.bot, dir: 1 });
  }
  // Short ships (1-2 cols) still get 4 distinct slots by offsetting the second pair slightly aft.
  while (mounts.length < 4) {
    const c = col(0);
    const mx = Math.max(8, T * 0.25);
    mounts.push({ x: mx, y: c.top, dir: -1 }, { x: mx, y: c.bot, dir: 1 });
  }

  const xs = [...outline.map((q) => q.x), ...fins.flat().map((q) => q.x), ...pods.map((q) => q.x)];
  const ys = [...outline.map((q) => q.y), ...fins.flat().map((q) => q.y), ...spikes.flat().map((q) => q.y),
    ...mounts.map((m) => m.y + m.dir * 14)];
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };

  return {
    params: p, noseRight, cols: W, rows: H, outline, fins, spikes, pods, mounts, edges,
    frontX, frontTop: front.top, noseLen, midF, bounds,
  };
}

/**
 * How far the solid hull reaches past the room grid on each side of the screen (the engine
 * glow may spill further; it is light, not hull).
 */
export function hullMargins(rooms: readonly HullRoom[], spec: HullSpec): HullMargins {
  const g = hullGeometry(rooms, spec);
  const gridW = g.cols * T;
  const gridH = g.rows * T;
  const back  = -g.bounds.minX;
  const nose  = g.bounds.maxX - gridW;
  return {
    left:   g.noseRight ? back : nose,
    right:  g.noseRight ? nose : back,
    top:    -g.bounds.minY,
    bottom: g.bounds.maxY - gridH,
  };
}

/** Barrel reach forward from a hardpoint bracket to its muzzle tip (px). */
export const HARDPOINT_MUZZLE_REACH = 26;
/** Vertical offset from the hull edge to the centreline of a mounted weapon (px). */
export const HARDPOINT_OFFSET_Y = 7;

/**
 * Screen/world coordinates of a ship's 4 weapon hardpoints, given grid tile (0,0) at (originX, originY).
 * Shared by `WeaponMountRenderSystem`, `ConfiguredShip` previews, and `CombatSystem` muzzle origins.
 */
export function shipHardpoints(
  rooms: readonly HullRoom[],
  spec: HullSpec,
  originX: number,
  originY: number,
): WorldHardpoint[] {
  const geo = hullGeometry(rooms, spec);
  const gridW = geo.cols * T;
  const facing: 1 | -1 = geo.noseRight ? 1 : -1;
  return geo.mounts.map((m) => {
    const x = geo.noseRight ? originX + m.x : originX + gridW - m.x;
    const y = originY + m.y;
    const cy = y + m.dir * HARDPOINT_OFFSET_Y;
    return {
      x,
      y,
      muzzleX: x + facing * HARDPOINT_MUZZLE_REACH,
      muzzleY: cy,
      dir: m.dir,
      facing,
    };
  });
}
