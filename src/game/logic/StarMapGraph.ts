import type { StarMap, StarMapNode } from '../data/StarMap';

/** Ids of the direct neighbours of `nodeId`. */
export function neighbours(map: StarMap, nodeId: number): number[] {
  const result: number[] = [];
  for (const [a, b] of map.edges) {
    if (a === nodeId) result.push(b);
    else if (b === nodeId) result.push(a);
  }
  return result;
}

/** Beacons the player can jump to: every non-HIDDEN neighbour of the current beacon. */
export function jumpableNodeIds(map: StarMap): Set<number> {
  return new Set(neighbours(map, map.currentNodeId).filter((id) => map.nodes[id].visibility !== 'HIDDEN'));
}

/**
 * Turns HIDDEN neighbours of `nodeId` into ADJACENT. Stores become VISIBLE right away, so the
 * player knows a store is in reach before jumping blind.
 */
export function revealAdjacent(map: StarMap, nodeId: number): void {
  for (const id of neighbours(map, nodeId)) {
    const node = map.nodes[id];
    if (node.visibility === 'HIDDEN') node.visibility = node.nodeType === 'STORE' ? 'VISIBLE' : 'ADJACENT';
  }
}

/** Beacons quests and the narrative director must never overwrite: EXIT, stores, known distress calls. */
export function isProtectedNode(node: StarMapNode): boolean {
  if (node.isExit) return true;
  if (node.nodeType === 'STORE') return true;
  return node.nodeType === 'DISTRESS' && node.visibility !== 'HIDDEN';
}

/** Hop distance from `from` to every reachable beacon (BFS). */
function distancesFrom(map: StarMap, from: number): Map<number, number> {
  const dist  = new Map<number, number>([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    for (const n of neighbours(map, id)) {
      if (dist.has(n)) continue;
      dist.set(n, (dist.get(id) ?? 0) + 1);
      queue.push(n);
    }
  }
  return dist;
}

/** Shortest hop count from `from` to the EXIT; 99 if unreachable. */
export function distanceToExit(map: StarMap, from: number): number {
  const exit = map.nodes.find((n) => n.isExit);
  if (exit === undefined) return 99;
  return distancesFrom(map, from).get(exit.id) ?? 99;
}

/** Ordered node IDs along one shortest path from `from` to EXIT (inclusive), or [] if unreachable. */
export function shortestPathToExit(map: StarMap, from: number): number[] {
  const exit = map.nodes.find((n) => n.isExit);
  if (exit === undefined) return [];
  if (from === exit.id) return [from];
  const prev = new Map<number, number>();
  const queue = [from];
  prev.set(from, -1);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (id === exit.id) break;
    for (const n of neighbours(map, id)) {
      if (prev.has(n)) continue;
      prev.set(n, id);
      queue.push(n);
    }
  }
  if (!prev.has(exit.id)) return [];
  const path: number[] = [];
  for (let cur = exit.id; cur !== -1; cur = prev.get(cur) ?? -1) path.push(cur);
  return path.reverse();
}

/**
 * A random unprotected beacon exactly `distance` hops from `from`; falls back to any
 * unprotected, unvisited beacon. Null if there is none.
 */
export function findNodeAtDistance(map: StarMap, from: number, distance: number, rng: () => number = Math.random): number | null {
  const candidates: number[] = [];
  for (const [id, d] of distancesFrom(map, from)) {
    if (d === distance && id !== from && !isProtectedNode(map.nodes[id])) candidates.push(id);
  }
  if (candidates.length > 0) return candidates[Math.floor(rng() * candidates.length)];
  const fallback = map.nodes.find((n) => n.id !== from && n.visibility !== 'VISITED' && !isProtectedNode(n));
  return fallback?.id ?? null;
}
