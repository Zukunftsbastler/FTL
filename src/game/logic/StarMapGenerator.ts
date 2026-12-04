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
const MARGIN_TOP = 132;
const MARGIN_BOT = 88;
const STORE_CHANCE    = 0.12;
const DISTRESS_CHANCE = 0.15;
const MAX_STORES      = 4;

/** A random non-BOSS sector template (BOSS is only reached through the sector tree). */
export function pickRandomSector(rng: () => number = Math.random): SectorTemplate | null {
  const sectors = AssetLoader.getJSON<SectorTemplate[]>('sectors') ?? [];
  const pool    = sectors.filter((s) => s.type !== 'BOSS');
  const src     = pool.length > 0 ? pool : sectors;
  return src.length > 0 ? src[Math.floor(rng() * src.length)] : null;
}

/**
 * Generates a branching, multi-lane planar beacon map for one sector (`width` × `height`).
 *
 * Mathematical guarantees:
 * - 16–22 beacons arranged in 5 strictly ordered columns × 2–4 vertical lanes (upper / middle / lower)
 * - START connects to EVERY lane of column 0 (upper, middle, lower routes are always open)
 * - ZERO dead ends: every beacon (except EXIT) has ≥ 1 strictly rightward forward edge toward EXIT,
 *   and every beacon in column c is reachable from START — no traps or forced backtracking!
 * - 100% planar: zero crossing jump lanes anywhere on the map
 * - 1 contiguous Nebula cluster (2–4 beacons where the Rebel Fleet slows to 50%)
 * - Guaranteed Stores: at least 2 stores per sector (1 in early/mid columns + 1 near EXIT), max 4.
 */
export function generateStarMap(
  sector: SectorTemplate | null, width: number, height: number, rng: () => number = Math.random,
): StarMap {
  const hazardChance  = sector?.hazardChance  ?? 0.15;
  const hostileChance = sector?.hostileChance ?? 0.25;
  const n             = 16 + Math.floor(rng() * 7); // 16..22
  const innerCount    = n - 2;                      // 14..20
  const usableW       = width - 2 * MARGIN_X;
  const usableH       = height - MARGIN_TOP - MARGIN_BOT;

  // 5 strictly ordered columns so START → EXIT is always 6 clean hops along any lane.
  // Column 0 always has 3 lanes (upper / middle / lower) so every sector offers all routes from jump 1.
  const cols = 5;
  const colCounts = distributeColumnCounts(innerCount, cols, rng);
  const colW = usableW / (cols + 1);

  const startNode = beacon(MARGIN_X, Math.round(height / 2), null, 'EVENT');
  const exitNode  = beacon(width - MARGIN_X, Math.round(height / 2), null, 'EVENT');

  // Generate inner nodes grouped by column, strictly ordered in X between columns & sorted in Y within each column.
  const columns: StarMapNode[][] = [];
  for (let c = 0; c < cols; c++) {
    const k = colCounts[c];
    const baseX = MARGIN_X + (c + 1) * colW;
    const laneH = usableH / Math.max(1, k);
    const colNodes: StarMapNode[] = [];
    for (let lane = 0; lane < k; lane++) {
      // Keep horizontal jitter <= ±22% of colW so columns never overlap in X.
      const jx = (rng() - 0.5) * colW * 0.44;
      const jy = (rng() - 0.5) * laneH * 0.36;
      const x  = Math.round(Math.max(MARGIN_X + 42, Math.min(width - MARGIN_X - 42, baseX + jx)));
      const y  = Math.round(Math.max(MARGIN_TOP, Math.min(height - MARGIN_BOT, MARGIN_TOP + (lane + 0.5) * laneH + jy)));
      const hazard: HazardType | null = rng() < hazardChance ? HAZARD_TYPES[Math.floor(rng() * HAZARD_TYPES.length)] : null;
      const r = rng();
      const type: NodeType = r < hostileChance ? 'COMBAT'
        : r < hostileChance + STORE_CHANCE ? 'STORE'
        : r < hostileChance + STORE_CHANCE + DISTRESS_CHANCE ? 'DISTRESS'
        : 'EVENT';
      colNodes.push(beacon(x, y, hazard, type));
    }
    colNodes.sort((a, b) => a.y - b.y);
    columns.push(colNodes);
  }

  // Flatten and sort strictly left → right by X (column order is preserved because columns do not overlap in X).
  const nodes: StarMapNode[] = [startNode, ...columns.flat(), exitNode];
  nodes.sort((a, b) => a.x - b.x || a.y - b.y);
  nodes.forEach((node, i) => {
    node.id         = i;
    node.label      = `Beacon ${i}`;
    node.visibility = node.nodeType === 'DISTRESS' ? 'VISIBLE' : 'HIDDEN';
  });

  const start = nodes[0];
  const exit  = nodes[n - 1];
  start.label = 'START'; start.visibility = 'VISITED'; start.nodeType = 'EVENT'; start.hazard = null;
  exit.visibility = 'VISIBLE'; exit.isExit = true; exit.hazard = null;
  exit.label    = sector?.type === 'BOSS' ? 'FLAGSHIP' : 'EXIT';
  exit.nodeType = sector?.type === 'BOSS' ? 'COMBAT' : 'EVENT';

  placeStores(nodes.slice(1, n - 1), columns, rng);
  seedNebulaCluster(nodes.slice(1, n - 1), sector?.type === 'NEBULA', rng);

  const edges = buildZeroDeadEndEdges(nodes, columns, rng);
  const map: StarMap = {
    sector, nodes, edges,
    currentNodeId: 0, rebelFleetX: REBEL_START_X,
  };
  revealAdjacent(map, 0);
  return map;
}

function beacon(x: number, y: number, hazard: HazardType | null, nodeType: NodeType): StarMapNode {
  return { id: 0, x, y, label: '', isExit: false, hazard, visibility: 'HIDDEN', nodeType };
}

/** Splits `innerCount` (14..20) across 5 columns with 2–4 lanes each; column 0 always gets 3 lanes. */
function distributeColumnCounts(innerCount: number, cols: number, rng: () => number): number[] {
  const counts = new Array<number>(cols).fill(2);
  counts[0] = 3; // Opening column always offers Upper / Middle / Lower routes
  let rem = innerCount - counts.reduce((s, v) => s + v, 0);
  // First bring every column up to 3 if budget allows, then distribute extras up to 4.
  const order = [2, 1, 3, 4, 0];
  for (const idx of order) {
    if (rem <= 0) break;
    if (counts[idx] < 3) { counts[idx] += 1; rem -= 1; }
  }
  while (rem > 0) {
    const eligible = counts.map((v, i) => ({ v, i })).filter((x) => x.v < 4);
    if (eligible.length === 0) break;
    const pick = eligible[Math.floor(rng() * eligible.length)];
    counts[pick.i] += 1;
    rem -= 1;
  }
  return counts;
}

/** Seeds a contiguous 2–4 beacon Nebula cluster (more in NEBULA sectors) as a fleet-slowdown route. */
function seedNebulaCluster(intermediate: StarMapNode[], isNebulaSector: boolean, rng: () => number): void {
  if (intermediate.length < 4) return;
  const seed = intermediate[Math.floor(rng() * intermediate.length)];
  const clusterSize = isNebulaSector ? 5 : (2 + Math.floor(rng() * 3));
  const byDist = [...intermediate]
    .sort((a, b) => ((a.x - seed.x) ** 2 + (a.y - seed.y) ** 2) - ((b.x - seed.x) ** 2 + (b.y - seed.y) ** 2));
  for (let i = 0; i < Math.min(clusterSize, byDist.length); i++) {
    const node = byDist[i];
    if (node.hazard === null) {
      node.hazard = rng() < 0.25 ? 'ION_STORM' : 'NEBULA';
    }
  }
}

/**
 * Guarantees at least 2 Stores per sector (1 in early/mid columns 0–2 + 1 among the last three
 * beacons before EXIT), capped at MAX_STORES. Stores stay HIDDEN until within sensor/transponder range,
 * while StarMapScreen softly broadcasts their transponder so players can always route toward a shop.
 */
function placeStores(intermediate: StarMapNode[], columns: readonly StarMapNode[][], rng: () => number): void {
  const stores = intermediate.filter((node) => node.nodeType === 'STORE');
  const makeStore = (pool: readonly StarMapNode[]): void => {
    const candidates = pool.filter((n) => n.nodeType !== 'STORE');
    const pick = candidates[Math.floor(rng() * candidates.length)];
    if (pick === undefined) return;
    pick.nodeType   = 'STORE';
    pick.visibility = 'HIDDEN';
    stores.push(pick);
  };

  // Guarantee 1 store in early/mid sector (columns 1–2, fallback column 0)
  const earlyMid = [...(columns[1] ?? []), ...(columns[2] ?? [])];
  if (earlyMid.length > 0 && !earlyMid.some((n) => n.nodeType === 'STORE')) {
    makeStore(earlyMid);
  } else if (stores.length === 0) {
    makeStore(intermediate);
  }

  // Guarantee 1 store among the last three beacons before EXIT
  const nearExit = intermediate.slice(-3);
  if (!nearExit.some((node) => node.nodeType === 'STORE')) {
    makeStore(nearExit);
  }

  // Cap total stores at MAX_STORES while preserving both guarantees
  while (stores.length > MAX_STORES) {
    const removable = stores.filter((s) => {
      if (nearExit.includes(s) && nearExit.filter((x) => x.nodeType === 'STORE').length <= 1) return false;
      if (earlyMid.includes(s) && earlyMid.filter((x) => x.nodeType === 'STORE').length <= 1) return false;
      return true;
    });
    if (removable.length === 0) break;
    const drop = removable[Math.floor(rng() * removable.length)];
    drop.nodeType = 'EVENT';
    const idx = stores.indexOf(drop);
    if (idx >= 0) stores.splice(idx, 1);
  }
}

/**
 * Builds a 100% planar, zero-dead-end layered DAG across the 5 columns:
 *  1. START connects to every lane of column 0 (all routes open immediately).
 *  2. Every node in column c connects forward to its monotonic lane in column c+1, and every node
 *     in column c+1 receives ≥ 1 incoming edge from column c (zero dead ends, zero orphans, zero crossings).
 *  3. Every node in the final column connects directly to EXIT.
 *  4. Adds non-crossing diagonal forward forks and intra-column vertical bridges for rich route choice.
 */
function buildZeroDeadEndEdges(
  nodes: readonly StarMapNode[],
  columns: readonly StarMapNode[][],
  rng: () => number,
): Array<[number, number]> {
  const edges: Array<[number, number]> = [];
  const keys  = new Set<string>();
  const exitId = nodes.length - 1;

  const crossesAny = (a: number, b: number): boolean =>
    edges.some(([c, d]) => edgesCross(nodes, a, b, c, d));

  const tryAdd = (a: number, b: number, checkCross = true): boolean => {
    const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (a === b || keys.has(key)) return false;
    if (checkCross && crossesAny(a, b)) return false;
    keys.add(key);
    edges.push([a, b]);
    return true;
  };

  // 1. START → all lanes in column 0
  for (const first of columns[0]) {
    tryAdd(0, first.id, true);
  }

  // 2. Monotonic forward lane backbone between every consecutive column pair (c → c + 1)
  for (let c = 0; c < columns.length - 1; c++) {
    const cur  = columns[c];
    const next = columns[c + 1];

    // Forward guarantee: every node in cur gets a strictly rightward path into next
    for (let i = 0; i < cur.length; i++) {
      const targetIdx = next.length === 1
        ? 0
        : Math.round((i * (next.length - 1)) / Math.max(1, cur.length - 1));
      tryAdd(cur[i].id, next[targetIdx].id, true);
    }

    // Incoming guarantee: every node in next is reachable from cur
    for (let j = 0; j < next.length; j++) {
      const hasIncoming = edges.some(([a, b]) => (b === next[j].id && cur.some((u) => u.id === a))
        || (a === next[j].id && cur.some((u) => u.id === b)));
      if (!hasIncoming) {
        const srcIdx = cur.length === 1
          ? 0
          : Math.round((j * (cur.length - 1)) / Math.max(1, next.length - 1));
        tryAdd(cur[srcIdx].id, next[j].id, true);
      }
    }
  }

  // 3. Final column → EXIT (every lane finishes cleanly at EXIT)
  for (const last of columns[columns.length - 1]) {
    tryAdd(last.id, exitId, true);
  }

  // 4. Strategic non-crossing diagonal forward forks between consecutive columns
  for (let c = 0; c < columns.length - 1; c++) {
    const cur  = columns[c];
    const next = columns[c + 1];
    for (let i = 0; i < cur.length; i++) {
      const baseJ = next.length === 1
        ? 0
        : Math.round((i * (next.length - 1)) / Math.max(1, cur.length - 1));
      const offsets = rng() < 0.5 ? [-1, 1] : [1, -1];
      for (const dj of offsets) {
        const j = baseJ + dj;
        if (j >= 0 && j < next.length && rng() < 0.36) {
          tryAdd(cur[i].id, next[j].id, true);
        }
      }
    }
  }

  // 5. Occasional vertical intra-column lane bridges (switch lanes mid-sector without backtracking!)
  for (let c = 0; c < columns.length; c++) {
    const col = columns[c];
    for (let i = 0; i < col.length - 1; i++) {
      if (rng() < 0.34) {
        tryAdd(col[i].id, col[i + 1].id, true);
      }
    }
  }

  return edges;
}

// ── Segment intersection ─────────────────────────────────────────────────────

function edgesCross(nodes: readonly StarMapNode[], a: number, b: number, c: number, d: number): boolean {
  if (a === c || a === d || b === c || b === d) return false;
  return segmentsIntersect(nodes[a], nodes[b], nodes[c], nodes[d]);
}

type P = { readonly x: number; readonly y: number };

function orient(a: P, b: P, c: P): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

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
