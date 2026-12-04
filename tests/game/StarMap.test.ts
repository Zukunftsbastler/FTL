import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { generateStarMap, REBEL_START_X } from '../../src/game/logic/StarMapGenerator.ts';
import { distanceToExit, findNodeAtDistance, jumpableNodeIds, neighbours, shortestPathToExit } from '../../src/game/logic/StarMapGraph.ts';
import { fleetAdvanceMultiplier, REBEL_ADVANCE, assignQuestNodes, jumpTo, waitForRescue } from '../../src/game/logic/StarMapNavigation.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';
import type { NodeType, NodeVisibility, StarMap, StarMapNode } from '../../src/game/data/StarMap.ts';

/** Deterministic RNG (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function segmentsCross(a: StarMapNode, b: StarMapNode, c: StarMapNode, d: StarMapNode): boolean {
  const o = (p: StarMapNode, q: StarMapNode, r: StarMapNode): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return o(c, d, a) * o(c, d, b) < 0 && o(a, b, c) * o(a, b, d) < 0;
}

describe('generateStarMap', () => {
  const maps = Array.from({ length: 60 }, (_, i) => generateStarMap(null, 1440, 900, seeded(i + 1)));

  it('has 16–22 beacons with START left (visited) and EXIT right (visible)', () => {
    for (const map of maps) {
      expect(map.nodes.length).toBeGreaterThanOrEqual(16);
      expect(map.nodes.length).toBeLessThanOrEqual(22);
      const xs = map.nodes.map((n) => n.x);
      expect(xs).toEqual([...xs].sort((a, b) => a - b));
      expect(map.nodes.map((n) => n.id)).toEqual(map.nodes.map((_, i) => i));
      expect(map.nodes[0]).toMatchObject({ label: 'START', visibility: 'VISITED', hazard: null });
      expect(map.nodes[map.nodes.length - 1]).toMatchObject({ label: 'EXIT', isExit: true, visibility: 'VISIBLE' });
      expect(map.nodes.filter((n) => n.isExit)).toHaveLength(1);
      expect(map.currentNodeId).toBe(0);
      expect(map.rebelFleetX).toBe(REBEL_START_X);
    }
  });

  it('always connects START to EXIT and gives START two connections', () => {
    for (const map of maps) {
      expect(distanceToExit(map, 0)).toBeLessThan(99);
      expect(neighbours(map, 0).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('has 1–5 stores, one among the last three beacons before the EXIT', () => {
    for (const map of maps) {
      const stores = map.nodes.filter((n) => n.nodeType === 'STORE');
      expect(stores.length).toBeGreaterThanOrEqual(1);
      expect(stores.length).toBeLessThanOrEqual(5);
      const n = map.nodes.length;
      expect(map.nodes.slice(n - 4, n - 1).some((node) => node.nodeType === 'STORE')).toBe(true);
    }
  });

  it('reveals the neighbours of START and keeps distress calls visible', () => {
    for (const map of maps) {
      for (const id of neighbours(map, 0)) expect(map.nodes[id].visibility).not.toBe('HIDDEN');
      for (const node of map.nodes.filter((x) => x.nodeType === 'DISTRESS')) expect(node.visibility).toBe('VISIBLE');
    }
  });

  // P3-3: distress calls are a minority (about one beacon in seven, as in the original); they
  // only stand out because, unlike the rest, they are visible from the start.
  it('about one beacon in seven is a distress call', () => {
    const inner = maps.flatMap((m) => m.nodes.slice(1, -1));
    const share = inner.filter((n) => n.nodeType === 'DISTRESS').length / inner.length;
    expect(share).toBeGreaterThan(0.08);
    expect(share).toBeLessThan(0.22);
  });

  it('extra edges do not cross (only START\'s forced second edge may)', () => {
    for (const map of maps) {
      for (let i = 0; i < map.edges.length; i++) {
        for (let j = i + 1; j < map.edges.length; j++) {
          const [a, b] = map.edges[i];
          const [c, d] = map.edges[j];
          if (a === c || a === d || b === c || b === d) continue;
          expect(segmentsCross(map.nodes[a], map.nodes[b], map.nodes[c], map.nodes[d])).toBe(false);
        }
      }
    }
  });

  it('has ZERO dead ends: every non-EXIT beacon has a strictly rightward path closer to EXIT', () => {
    for (const map of maps) {
      for (const n of map.nodes) {
        if (n.isExit) continue;
        const dHere = distanceToExit(map, n.id);
        expect(dHere).toBeLessThanOrEqual(6);
        const forward = neighbours(map, n.id).filter(
          (u) => map.nodes[u].x > n.x && distanceToExit(map, u) < dHere,
        );
        expect(forward.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('opens upper, middle & lower routes from START and reaches EXIT well before the HARD Rebel Fleet', () => {
    const hardStep = REBEL_ADVANCE * fleetAdvanceMultiplier('HARD');
    for (const map of maps) {
      const opening = neighbours(map, 0);
      expect(opening.length).toBeGreaterThanOrEqual(3);
      const exit = map.nodes[map.nodes.length - 1];
      const jumpsBeforeHardFleet = Math.floor((exit.x - map.rebelFleetX) / hardStep);
      for (const first of opening) {
        const path = shortestPathToExit(map, first);
        expect(path[0]).toBe(first);
        expect(path[path.length - 1]).toBe(exit.id);
        const totalHops = 1 + (path.length - 1);
        expect(totalHops).toBe(6);
        expect(jumpsBeforeHardFleet - totalHops).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('guarantees at least 2 stores per sector (early/mid + near EXIT)', () => {
    for (const map of maps) {
      const stores = map.nodes.filter((n) => n.nodeType === 'STORE');
      expect(stores.length).toBeGreaterThanOrEqual(2);
      expect(stores.length).toBeLessThanOrEqual(4);
    }
  });
});

// ── Navigation on a small hand-made map ─────────────────────────────────────
//   0 ── 1 ── 2 ── 3(EXIT)
//        └── 4
function node(id: number, x: number, nodeType: NodeType, visibility: NodeVisibility, isExit = false): StarMapNode {
  return { id, x, y: 0, label: `B${id}`, isExit, hazard: null, visibility, nodeType };
}

function smallMap(): StarMap {
  return {
    sector: null, currentNodeId: 0, rebelFleetX: -250,
    nodes: [
      node(0, 0, 'EVENT', 'VISITED'), node(1, 100, 'STORE', 'VISIBLE'), node(2, 200, 'COMBAT', 'HIDDEN'),
      node(3, 300, 'EVENT', 'VISIBLE', true), node(4, 150, 'EVENT', 'HIDDEN'),
    ],
    edges: [[0, 1], [1, 2], [2, 3], [1, 4]],
  };
}

describe('star map navigation', () => {
  let world: World;
  let ship: ShipComponent;
  let map: StarMap;
  beforeEach(() => {
    world = createTestWorld();
    const e = world.createEntity();
    ship = {
      _type: 'Ship', id: 't', name: 't', maxHull: 30, currentHull: 30, fuel: 3, scrap: 0, missiles: 0,
      droneParts: 0, cargoWeapons: [], evasion: 0, augments: [], ftlCharge: 0,
    };
    const faction: FactionComponent = { _type: 'Faction', id: 'PLAYER' };
    world.addComponent(e, ship);
    world.addComponent(e, faction);
    map = smallMap();
    world.resource(Run).starMap = map;
  });

  it('only allows jumps to known neighbours', () => {
    expect([...jumpableNodeIds(map)]).toEqual([1]);
    expect(jumpTo(world, 2)).toBeNull();
    expect(ship.fuel).toBe(3);
  });

  it('a jump costs fuel, advances the fleet, reveals neighbours and returns the beacon type', () => {
    expect(jumpTo(world, 1)).toEqual({ kind: 'STORE' });
    expect(ship.fuel).toBe(2);
    expect(map.rebelFleetX).toBe(-250 + REBEL_ADVANCE);
    expect(map.currentNodeId).toBe(1);
    expect(map.nodes[2].visibility).toBe('ADJACENT');
    expect(map.nodes[4].visibility).toBe('ADJACENT');
    const run = world.resource(Run);
    expect(run.jumpsInCurrentSector).toBe(1);
    expect(run.distanceToExit).toBe(2);
  });

  it('returning to a visited beacon is safe passage; no fuel means no jump', () => {
    jumpTo(world, 1);
    expect(jumpTo(world, 0)).toEqual({ kind: 'EVENT', eventId: 'safe_passage' });
    ship.fuel = 0;
    expect(jumpTo(world, 1)).toBeNull();
  });

  it('the rebel fleet catches the player at unvisited beacons behind its line', () => {
    map.rebelFleetX = 120;
    expect(jumpTo(world, 1)).toEqual({ kind: 'COMBAT', shipId: 'rebel_a' });
  });

  it('a quest marker replaces the beacon event, but never a store', () => {
    const run = world.resource(Run);
    run.activeQuests.push({ nodeId: 1, eventId: 'q_store', markerType: 'QUEST', jumpsAway: 1 });
    expect(jumpTo(world, 1)).toEqual({ kind: 'STORE' });
    run.activeQuests.push({ nodeId: 4, eventId: 'q4', markerType: 'QUEST', jumpsAway: 1 });
    expect(jumpTo(world, 4)).toEqual({ kind: 'EVENT', eventId: 'q4' });
    expect(run.activeQuests.map((q) => q.eventId)).toEqual(['q_store']);
  });

  it('waiting without fuel advances the fleet: event until it arrives, then rebel combat', () => {
    ship.fuel = 0;
    map.rebelFleetX = -REBEL_ADVANCE - 1;
    expect(waitForRescue(world)).toEqual({ kind: 'EVENT' });
    expect(waitForRescue(world)).toEqual({ kind: 'COMBAT', shipId: 'rebel_a' });
  });

  it('assigns pending quests to an unprotected beacon at the requested distance', () => {
    const run = world.resource(Run);
    run.activeQuests.push({ nodeId: null, eventId: 'q', markerType: 'DISTRESS', jumpsAway: 2 });
    assignQuestNodes(run);
    expect([2, 4]).toContain(run.activeQuests[0].nodeId);
    expect(findNodeAtDistance(map, 0, 1)).not.toBe(1);   // the store is protected → fallback
  });

  it('jumping into a Nebula beacon slows the Rebel Fleet advance to 50%', () => {
    map.nodes[1].hazard = 'NEBULA';
    jumpTo(world, 1);
    expect(map.rebelFleetX).toBe(-250 + REBEL_ADVANCE * 0.5);
  });
});
