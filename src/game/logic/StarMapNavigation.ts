import { NarrativeSystem } from '../systems/NarrativeSystem';
import { FLAGSHIP_ID, isFinalSector } from './FinalBattle';
import { applyIonStorm } from './IonStorm';
import { findPlayerShip } from './ShipQueries';
import { REBEL_START_X, generateStarMap, pickRandomSector } from './StarMapGenerator';
import { distanceToExit, findNodeAtDistance, isProtectedNode, jumpableNodeIds, revealAdjacent } from './StarMapGraph';
import { Run, type RunState } from '../resources/RunState';
import { Settings } from '../resources/Settings';
import type { IWorld } from '../../engine/IWorld';
import type { Difficulty } from '../../engine/GameState';
import type { SectorTemplate } from '../data/SectorTemplate';
import type { StarMap, StarMapNode } from '../data/StarMap';

/** Pixels the rebel fleet advances per jump (or per wait) on NORMAL (~13–14 jumps per sector). */
export const REBEL_ADVANCE = 105;

/** Encounter events for COMBAT beacons: the player sees the encounter text before the fight. */
export const COMBAT_EVENTS = ['rebel_patrol', 'pirate_ambush', 'automated_rebel_scout', 'slug_surrender_trick'] as const;

/** Event at a beacon the player has already visited. */
export const SAFE_PASSAGE_EVENT = 'safe_passage';

/** What arriving at a beacon leads to. `eventId` undefined = a random event. */
export type MapOutcome =
  | { readonly kind: 'EVENT';  readonly eventId?: string }
  | { readonly kind: 'COMBAT'; readonly shipId: string }
  | { readonly kind: 'STORE' }
  | { readonly kind: 'EXIT' };

/**
 * Generates the star map of a new sector into `run.starMap` (random non-BOSS sector unless
 * `template` is given) and resets the per-sector narrative counters.
 */
export function enterSector(run: RunState, width: number, height: number, template?: SectorTemplate): StarMap {
  run.starMap = generateStarMap(template ?? pickRandomSector(), width, height);
  NarrativeSystem.onSectorStart(run);
  return run.starMap;
}

/** Difficulty factor for one rebel-fleet advance step. */
export function fleetAdvanceMultiplier(difficulty: Difficulty): number {
  return difficulty === 'EASY' ? 0.85 : difficulty === 'HARD' ? 1.1 : 1.0;
}

/** True when a beacon lies inside a nebula (slows the Rebel Fleet to 50% advance speed). */
export function isNebulaBeacon(node: Pick<StarMapNode, 'hazard'> | undefined): boolean {
  return node?.hazard === 'NEBULA' || node?.hazard === 'ION_STORM';
}

/** Exact pixels the Rebel Fleet advances when jumping to `targetNode` at `difficulty`. */
export function projectedFleetAdvance(difficulty: Difficulty, targetNode: Pick<StarMapNode, 'hazard'> | undefined): number {
  const nebulaFactor = isNebulaBeacon(targetNode) ? 0.5 : 1.0;
  return REBEL_ADVANCE * fleetAdvanceMultiplier(difficulty) * nebulaFactor;
}

/** Hazard of the beacon the player is at, or null. */
export function currentNodeHazard(run: RunState): string | null {
  const map = run.starMap;
  return map?.nodes[map.currentNodeId]?.hazard ?? null;
}

/** Binds quests without a beacon (`nodeId === null`) to a beacon `jumpsAway` hops from here. */
export function assignQuestNodes(run: RunState): void {
  const map = run.starMap;
  if (map === null) return;
  for (const quest of run.activeQuests) {
    if (quest.nodeId === null) quest.nodeId = findNodeAtDistance(map, map.currentNodeId, quest.jumpsAway);
  }
}

/**
 * Jumps to a neighbouring beacon: costs 1 fuel, advances the rebel fleet, reveals the new
 * neighbours and returns what happens there. Null if the jump isn't possible (no fuel,
 * not a jumpable neighbour).
 */
export function jumpTo(world: IWorld, nodeId: number): MapOutcome | null {
  const run    = world.resource(Run);
  const map    = run.starMap;
  const player = findPlayerShip(world);
  if (map === null || player === null || player.ship.fuel <= 0 || !jumpableNodeIds(map).has(nodeId)) return null;

  const node       = map.nodes[nodeId];
  const wasVisited = node.visibility === 'VISITED';
  player.ship.fuel -= 1;
  map.rebelFleetX += projectedFleetAdvance(world.resource(Settings).difficulty, node);
  run.jumpsInCurrentSector += 1;
  run.stats.beaconsVisited += 1;
  map.currentNodeId = nodeId;
  node.visibility   = 'VISITED';
  applyIonStorm(world, player.entity, node.hazard === 'ION_STORM');
  run.distanceToExit = distanceToExit(map, nodeId);
  revealAdjacent(map, nodeId);

  // Beacons already cleared are safe, wherever the fleet is.
  if (wasVisited) return { kind: 'EVENT', eventId: SAFE_PASSAGE_EVENT };
  if (node.isExit) return isFinalSector(map) ? { kind: 'COMBAT', shipId: FLAGSHIP_ID } : { kind: 'EXIT' };
  if (node.x <= map.rebelFleetX) return { kind: 'COMBAT', shipId: 'rebel_a' };

  // Quest markers and story beats never replace stores, the exit or known distress calls.
  const questIdx = run.activeQuests.findIndex((q) => q.nodeId === nodeId);
  if (questIdx !== -1 && !isProtectedNode(node)) {
    const [quest] = run.activeQuests.splice(questIdx, 1);
    return { kind: 'EVENT', eventId: quest.eventId };
  }
  const storyEvent = NarrativeSystem.intercept(run);
  if (storyEvent !== null && !isProtectedNode(node)) return { kind: 'EVENT', eventId: storyEvent };

  switch (node.nodeType) {
    case 'COMBAT': return { kind: 'EVENT', eventId: COMBAT_EVENTS[Math.floor(Math.random() * COMBAT_EVENTS.length)] };
    case 'STORE':  return { kind: 'STORE' };
    default:       return { kind: 'EVENT' };
  }
}

/**
 * Out of fuel: waiting lets the rebel fleet advance one step. If it reaches the player's
 * beacon a rebel ship attacks; otherwise something passes by (a random event).
 */
export function waitForRescue(world: IWorld): MapOutcome | null {
  const map = world.resource(Run).starMap;
  if (map === null) return null;
  map.rebelFleetX += REBEL_ADVANCE * fleetAdvanceMultiplier(world.resource(Settings).difficulty);
  const here = map.nodes[map.currentNodeId];
  return here !== undefined && here.x <= map.rebelFleetX ? { kind: 'COMBAT', shipId: 'rebel_a' } : { kind: 'EVENT' };
}

/** Reveals every beacon ("reveal map" event reward). */
export function revealAllNodes(map: StarMap): void {
  for (const node of map.nodes) if (node.visibility !== 'VISITED') node.visibility = 'VISIBLE';
}

/** Pushes the fleet back by `steps` advance steps, never behind its starting position. */
export function delayRebels(map: StarMap, steps: number): void {
  map.rebelFleetX = Math.max(REBEL_START_X, map.rebelFleetX - REBEL_ADVANCE * steps);
}

/** Moves the fleet forward by `steps` extra advance steps. */
export function advanceRebels(map: StarMap, steps: number): void {
  map.rebelFleetX += REBEL_ADVANCE * steps;
}
