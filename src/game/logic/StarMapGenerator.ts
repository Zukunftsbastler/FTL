import { AssetLoader } from '../../utils/AssetLoader';
import { revealAdjacent } from './StarMapGraph';
import { HAZARD_TYPES, type HazardType, type NodeType, type StarMap, type StarMapNode } from '../data/StarMap';
import type { SectorTemplate } from '../data/SectorTemplate';

/**
 * Starting X of the rebel fleet (negative = off the left edge): about 3–4 jumps pass before
 * the red zone appears on screen.
 */
export const REBEL_START_X = -250;

const MARGIN_X   = 90;   // START / EXIT distance from the left / right edge
const MARGIN_TOP = 130;
const MARGIN_BOT = 80;
const STORE_CHANCE    = 0.12;
const DISTRESS_CHANCE = 0.15;
const MAX_STORES      = 5;

/** A random non-BOSS sector template (BOSS is only reached through the sector tree). */
export function pickRandomSector(rng: () => number = Math.random): SectorTemplate | null {
  const sectors = AssetLoader.getJSON<SectorTemplate[]>('sectors') ?? [];
  const pool    = sectors.filter((s) => s.type !== 'BOSS');
  const src     = pool.length > 0 ? pool : sectors;
  return src.length > 0 ? src[Math.floor(rng() * src.length)] : null;
}

/**
 * Generates the beacon map of one sector for a canvas of `width` × `height`.
 *
 * Guarantees: 16–22 beacons, START far left (visited), EXIT far right (visible); ids grow
 * left to right and consecutive beacons are connected (a path START → EXIT always exists);
 * extra edges never cross; START has at least two connections; 1–5 stores, one of them among
 * the last three beacons before the EXIT; distress beacons are visible from the start.
 */
export function generateStarMap(
  sector: SectorTemplate | null, width: number, height: number, rng: () => number = Math.random,
): StarMap {
  const hazardChance  = sector?.hazardChance  ?? 0.15;
  const hostileChance = sector?.hostileChance ?? 0.25;
  const n          = 16 + Math.floor(rng() * 7);
  const maxJump    = Math.min(Math.round(width / 6), 260);
  const usableW    = width - 2 * MARGIN_X;
  const usableH    = height - MARGIN_TOP - MARGIN_BOT;
  const slotW      = usableW / (n - 1);

  const nodes: StarMapNode[] = [];
  nodes.push(beacon(MARGIN_X, Math.round(height / 2), null, 'EVENT'));
  for (let i = 1; i < n - 1; i++) {
    const jitter = (rng() - 0.5) * slotW * 0.7;
    const x = Math.round(Math.max(MARGIN_X + 20, Math.min(width - MARGIN_X - 20, MARGIN_X + (i / (n - 1)) * usableW + jitter)));
    const y = Math.round(MARGIN_TOP + rng() * usableH);
    const hazard: HazardType | null = rng() < hazardChance ? HAZARD_TYPES[Math.floor(rng() * HAZARD_TYPES.length)] : null;
    const r = rng();
    const type: NodeType = r < hostileChance ? 'COMBAT'
      : r < hostileChance + STORE_CHANCE ? 'STORE'
      : r < hostileChance + STORE_CHANCE + DISTRESS_CHANCE ? 'DISTRESS'
      : 'EVENT';
    nodes.push(beacon(x, y, hazard, type));
  }
  nodes.push(beacon(width - MARGIN_X, Math.round(height / 2), null, 'EVENT'));

  // Ids grow left → right.
  nodes.sort((a, b) => a.x - b.x);
  nodes.forEach((node, i) => {
    node.id    = i;
    node.label = `Beacon ${i}`;
    // Distress calls are broadcast: always visible.
    node.visibility = node.nodeType === 'DISTRESS' ? 'VISIBLE' : 'HIDDEN';
  });
  const start = nodes[0];
  const exit  = nodes[n - 1];
  start.label = 'START'; start.visibility = 'VISITED'; start.nodeType = 'EVENT';
  exit.visibility = 'VISIBLE'; exit.isExit = true;
  // In the last sector the flagship waits at the exit (logic/FinalBattle).
  exit.label    = sector?.type === 'BOSS' ? 'FLAGSHIP' : 'EXIT';
  exit.nodeType = sector?.type === 'BOSS' ? 'COMBAT' : 'EVENT';

  placeStores(nodes.slice(1, n - 1), rng);

  const map: StarMap = { sector, nodes, edges: buildEdges(nodes, maxJump, rng), currentNodeId: 0, rebelFleetX: REBEL_START_X };
  revealAdjacent(map, 0);
  return map;
}

function beacon(x: number, y: number, hazard: HazardType | null, nodeType: NodeType): StarMapNode {
  return { id: 0, x, y, label: '', isExit: false, hazard, visibility: 'HIDDEN', nodeType };
}

/** At least one store, one among the last three beacons, at most MAX_STORES. */
function placeStores(intermediate: StarMapNode[], rng: () => number): void {
  const stores = intermediate.filter((node) => node.nodeType === 'STORE');
  const makeStore = (pool: StarMapNode[]): void => {
    const pick = pool[Math.floor(rng() * pool.length)];
    if (pick === undefined) return;
    pick.nodeType   = 'STORE';
    pick.visibility = 'HIDDEN';
    stores.push(pick);
  };
  if (stores.length === 0) makeStore(intermediate);
  const nearExit = intermediate.slice(-3);
  if (!nearExit.some((node) => node.nodeType === 'STORE')) makeStore(nearExit);
  while (stores.length > MAX_STORES) {
    const idx = Math.floor(rng() * stores.length);
    // Keep the store near the exit.
    if (nearExit.includes(stores[idx]) && nearExit.filter((s) => s.nodeType === 'STORE').length === 1) continue;
    stores[idx].nodeType = 'EVENT';
    stores.splice(idx, 1);
  }
}

/** Spine (consecutive beacons) plus random non-crossing edges within jump range. */
function buildEdges(nodes: StarMapNode[], maxJump: number, rng: () => number): Array<[number, number]> {
  const edges: Array<[number, number]> = [];
  const keys  = new Set<string>();
  const add = (a: number, b: number): void => {
    const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (a === b || keys.has(key)) return;
    keys.add(key);
    edges.push([a, b]);
  };
  const crossesAny = (a: number, b: number): boolean => edges.some(([c, d]) => edgesCross(nodes, a, b, c, d));
  const n = nodes.length;

  for (let i = 0; i < n - 1; i++) add(i, i + 1);
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      if (dx * dx + dy * dy > maxJump * maxJump) continue;
      if (rng() > 0.55) continue; // ~45 % when in range
      if (!crossesAny(i, j)) add(i, j);
    }
  }

  // START needs a second connection: the nearest beacon that doesn't cross, else the nearest.
  const startDegree = (): number => edges.filter(([a, b]) => a === 0 || b === 0).length;
  if (startDegree() < 2) {
    const byDistance = nodes.slice(2)
      .map((node) => ({ id: node.id, d2: (node.x - nodes[0].x) ** 2 + (node.y - nodes[0].y) ** 2 }))
      .sort((a, b) => a.d2 - b.d2);
    const planar = byDistance.find((c) => !crossesAny(0, c.id));
    const pick   = planar ?? byDistance[0];
    if (pick !== undefined) add(0, pick.id);
  }
  return edges;
}

// ── Segment intersection ─────────────────────────────────────────────────────

/** Edges sharing an endpoint never count as crossing. */
function edgesCross(nodes: StarMapNode[], a: number, b: number, c: number, d: number): boolean {
  if (a === c || a === d || b === c || b === d) return false;
  return segmentsIntersect(nodes[a], nodes[b], nodes[c], nodes[d]);
}

type P = { readonly x: number; readonly y: number };

/** Signed area of (a, b, c): > 0 counter-clockwise, < 0 clockwise, 0 collinear. */
function orient(a: P, b: P, c: P): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

/** For collinear p, q, r: true if q lies on segment pr. */
function onSegment(p: P, q: P, r: P): boolean {
  return q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x)
      && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y);
}

function segmentsIntersect(p1: P, q1: P, p2: P, q2: P): boolean {
  const d1 = orient(p2, q2, p1);
  const d2 = orient(p2, q2, q1);
  const d3 = orient(p1, q1, p2);
  const d4 = orient(p1, q1, q2);
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  if (d1 === 0 && onSegment(p2, p1, q2)) return true;
  if (d2 === 0 && onSegment(p2, q1, q2)) return true;
  if (d3 === 0 && onSegment(p1, p2, q1)) return true;
  if (d4 === 0 && onSegment(p1, q2, q1)) return true;
  return false;
}
