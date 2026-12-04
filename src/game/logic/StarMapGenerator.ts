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
 * Generates a branching, multi-lane beacon map for one sector (`width` × `height`).
 *
 * Guarantees:
 * - 16–22 beacons arranged in 5–6 columns × 2–4 vertical lanes (upper / middle / lower routes)
 * - START far left (visited, ≥ 2 opening branches), EXIT far right (visible)
 * - Connected planar graph (no crossing edges among non-START edges; START → EXIT always reachable)
 * - 1 contiguous Nebula cluster (2–4 beacons where the rebel fleet slows to 50%)
 * - 1–5 stores, one among the last three beacons before the EXIT; distress calls visible from start.
 */
export function generateStarMap(
  sector: SectorTemplate | null, width: number, height: number, rng: () => number = Math.random,
): StarMap {
  const hazardChance  = sector?.hazardChance  ?? 0.15;
  const hostileChance = sector?.hostileChance ?? 0.25;
  const n             = 16 + Math.floor(rng() * 7); // 16..22
  const innerCount    = n - 2;
  const usableW       = width - 2 * MARGIN_X;
  const usableH       = height - MARGIN_TOP - MARGIN_BOT;

  // Arrange intermediate beacons into 5–6 distinct columns with 2–4 vertical lane slots each.
  const cols = innerCount >= 18 ? 6 : 5;
  const colCounts = Array.from({ length: cols }, (_, c) =>
    Math.floor(innerCount / cols) + (c < innerCount % cols ? 1 : 0),
  );
  const colW = usableW / (cols + 1);

  const nodes: StarMapNode[] = [];
  nodes.push(beacon(MARGIN_X, Math.round(height / 2), null, 'EVENT'));

  for (let c = 0; c < cols; c++) {
    const k = colCounts[c];
    const baseX = MARGIN_X + (c + 1) * colW;
    const laneH = usableH / Math.max(1, k);
    for (let lane = 0; lane < k; lane++) {
      const jx = (rng() - 0.5) * colW * 0.42;
      const jy = (rng() - 0.5) * laneH * 0.45;
      const x  = Math.round(Math.max(MARGIN_X + 32, Math.min(width - MARGIN_X - 32, baseX + jx)));
      const y  = Math.round(Math.max(MARGIN_TOP, Math.min(height - MARGIN_BOT, MARGIN_TOP + (lane + 0.5) * laneH + jy)));
      const hazard: HazardType | null = rng() < hazardChance ? HAZARD_TYPES[Math.floor(rng() * HAZARD_TYPES.length)] : null;
      const r = rng();
      const type: NodeType = r < hostileChance ? 'COMBAT'
        : r < hostileChance + STORE_CHANCE ? 'STORE'
        : r < hostileChance + STORE_CHANCE + DISTRESS_CHANCE ? 'DISTRESS'
        : 'EVENT';
      nodes.push(beacon(x, y, hazard, type));
    }
  }
  nodes.push(beacon(width - MARGIN_X, Math.round(height / 2), null, 'EVENT'));

  // Ids grow left → right.
  nodes.sort((a, b) => a.x - b.x);
  nodes.forEach((node, i) => {
    node.id    = i;
    node.label = `Beacon ${i}`;
    node.visibility = node.nodeType === 'DISTRESS' ? 'VISIBLE' : 'HIDDEN';
  });
  const start = nodes[0];
  const exit  = nodes[n - 1];
  start.label = 'START'; start.visibility = 'VISITED'; start.nodeType = 'EVENT'; start.hazard = null;
  exit.visibility = 'VISIBLE'; exit.isExit = true; exit.hazard = null;
  exit.label    = sector?.type === 'BOSS' ? 'FLAGSHIP' : 'EXIT';
  exit.nodeType = sector?.type === 'BOSS' ? 'COMBAT' : 'EVENT';

  placeStores(nodes.slice(1, n - 1), rng);
  seedNebulaCluster(nodes.slice(1, n - 1), sector?.type === 'NEBULA', rng);

  const maxJump = Math.min(Math.round(width / 4.2), 320);
  const map: StarMap = {
    sector, nodes, edges: buildBranchingEdges(nodes, maxJump, rng),
    currentNodeId: 0, rebelFleetX: REBEL_START_X,
  };
  revealAdjacent(map, 0);
  return map;
}

function beacon(x: number, y: number, hazard: HazardType | null, nodeType: NodeType): StarMapNode {
  return { id: 0, x, y, label: '', isExit: false, hazard, visibility: 'HIDDEN', nodeType };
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
    if (nearExit.includes(stores[idx]) && nearExit.filter((s) => s.nodeType === 'STORE').length === 1) continue;
    stores[idx].nodeType = 'EVENT';
    stores.splice(idx, 1);
  }
}

/**
 * Builds a planar branching multi-lane graph (distinct upper / middle / lower routes +
 * cross-lane bridges) without edge crossings among non-START edges.
 */
function buildBranchingEdges(nodes: StarMapNode[], maxJump: number, rng: () => number): Array<[number, number]> {
  const n     = nodes.length;
  const edges: Array<[number, number]> = [];
  const keys  = new Set<string>();
  const deg   = new Array<number>(n).fill(0);

  const dist2 = (a: number, b: number): number =>
    (nodes[a].x - nodes[b].x) ** 2 + (nodes[a].y - nodes[b].y) ** 2;
  const crossesAny = (a: number, b: number): boolean =>
    edges.some(([c, d]) => edgesCross(nodes, a, b, c, d));

  const tryAdd = (a: number, b: number, allowCross = false): boolean => {
    const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (a === b || keys.has(key)) return false;
    if (!allowCross && crossesAny(a, b)) return false;
    keys.add(key);
    edges.push([a, b]);
    deg[a] += 1;
    deg[b] += 1;
    return true;
  };

  // 1. Connect each node forward to its 1–2 closest non-crossing rightward neighbours (forms clean lanes).
  const maxD2 = maxJump * maxJump;
  for (let i = 0; i < n - 1; i++) {
    const forward = nodes
      .slice(i + 1)
      .filter((t) => t.x > nodes[i].x + 25 && dist2(i, t.id) <= maxD2)
      .sort((a, b) => dist2(i, a.id) - dist2(i, b.id));
    const want = i === 0 ? 3 : (rng() < 0.55 ? 2 : 1);
    let added = 0;
    for (const target of forward) {
      if (added >= want) break;
      if (tryAdd(i, target.id)) added += 1;
    }
  }

  // 2. Connect EXIT backward to 2–3 nearest nodes so multiple lanes converge on EXIT.
  const nearExit = nodes
    .slice(1, n - 1)
    .sort((a, b) => dist2(n - 1, a.id) - dist2(n - 1, b.id));
  let exitAdded = deg[n - 1];
  for (const cand of nearExit) {
    if (exitAdded >= 3) break;
    if (tryAdd(cand.id, n - 1)) exitAdded += 1;
  }

  // 3. Add occasional vertical lane-switch bridges (keeps strategy rich without turning into spaghetti).
  for (let i = 1; i < n - 1; i++) {
    for (let j = i + 1; j < n - 1; j++) {
      if (deg[i] >= 4 || deg[j] >= 4) continue;
      const dx = Math.abs(nodes[i].x - nodes[j].x);
      if (dx < 90 && dist2(i, j) <= maxD2 * 0.75 && rng() < 0.35) {
        tryAdd(i, j);
      }
    }
  }

  // 4. Guarantee full graph connectivity (connect any isolated component via shortest non-crossing edge).
  const componentOf = (startId: number): Set<number> => {
    const seen = new Set<number>([startId]);
    const q = [startId];
    while (q.length > 0) {
      const u = q.shift()!;
      for (const [a, b] of edges) {
        const v = a === u ? b : b === u ? a : -1;
        if (v !== -1 && !seen.has(v)) { seen.add(v); q.push(v); }
      }
    }
    return seen;
  };

  for (let safety = 0; safety < n; safety++) {
    const comp = componentOf(0);
    if (comp.size === n) break;
    let bestPair: [number, number] | null = null;
    let bestD2 = Infinity;
    for (const u of comp) {
      for (let v = 0; v < n; v++) {
        if (comp.has(v)) continue;
        const d = dist2(u, v);
        if (d < bestD2 && !crossesAny(u, v)) { bestD2 = d; bestPair = [u, v]; }
      }
    }
    if (bestPair !== null) {
      tryAdd(bestPair[0], bestPair[1]);
    } else {
      // Fallback: connect via START if strictly needed
      const unreached = Array.from({ length: n }, (_, k) => k).find((k) => !comp.has(k));
      if (unreached !== undefined) tryAdd(0, unreached, true);
    }
  }

  // 5. Ensure START has at least 2 opening connections.
  if (deg[0] < 2) {
    const byDist = nodes.slice(1)
      .map((node) => ({ id: node.id, d2: dist2(0, node.id) }))
      .sort((a, b) => a.d2 - b.d2);
    for (const c of byDist) {
      if (deg[0] >= 2) break;
      if (!tryAdd(0, c.id)) tryAdd(0, c.id, true);
    }
  }

  return edges;
}

// ── Segment intersection ─────────────────────────────────────────────────────

function edgesCross(nodes: StarMapNode[], a: number, b: number, c: number, d: number): boolean {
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
