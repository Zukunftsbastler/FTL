import { resourceKey } from '../../engine/ResourceKey';
import { createRunMetrics, type RunMetrics } from '../meta/MetaProfile';
import type { EventTemplate } from '../data/EventTemplate';
import type { SectorNode } from '../data/SectorNode';
import type { StarMap } from '../data/StarMap';
import type { StoreInventory } from '../data/StoreInventory';
import type { FlagshipPhase } from '../logic/FinalBattle';
import type { PlanetTheme } from '../world/PlanetGenerator';

/** A map marker placed by an event choice (`addQuest`). */
export interface ActiveQuest {
  /** Null until a beacon is assigned (logic/StarMapNavigation `assignQuestNodes`). */
  nodeId:     number | null;
  eventId:    string;
  markerType: 'QUEST' | 'DISTRESS';
  jumpsAway:  number;
}

/**
 * Everything that belongs to the current run. `startNewRun` replaces the whole resource,
 * so nothing from a previous run can leak into the next one.
 */
export interface RunState {
  /** Template ID of the ship the player is flying (e.g. 'kestrel_a'). */
  playerShipTemplateId: string;
  /** 1-based number of the current sector. */
  sectorNumber:         number;
  /** Sector tree chosen from at each sector exit. */
  sectorTree:           SectorNode[];
  currentSectorNodeId:  number;
  /** Beacon map of the current sector; null before the first sector is entered. */
  starMap:              StarMap | null;
  /** Number of jumps completed in the current sector. Reset at each sector start. */
  jumpsInCurrentSector: number;
  /** BFS hop count from the current map node to the EXIT node; 99 = unknown. */
  distanceToExit:       number;
  /** Background planet of the current beacon. */
  cachedPlanet:         HTMLCanvasElement | null;
  planetTheme:          PlanetTheme | null;
  /** Inventory of the store at the current node. Null outside a store. */
  currentStore:         StoreInventory | null;
  /** Event shown on the EVENT screen (logic/EventDeck stages it). Null outside an event. */
  currentEvent:         EventTemplate | null;
  /** Active story arc (`StoryTemplate.id`); null disables story injection. */
  currentStoryId:       string | null;
  /** Story-beat markers and player choices; read by blue options and the narrative director. */
  narrativeFlags:       string[];
  /** Map markers placed by event choices. */
  activeQuests:         ActiveQuest[];
  /** Tutorial: first weapon received as loot this run (null until then). */
  tutorialFirstLootWeaponId:     string | null;
  /** Tutorial: weapon most recently equipped from cargo; consumed at the next fight. */
  tutorialNewlyEquippedWeaponId: string | null;
  /** Per-run counters folded into MetaProfile high scores, stats and achievements on run end. */
  stats: RunMetrics;
  /** Current Rebel Flagship boss phase in Sector 8 (1 → 2 → 3). */
  flagshipPhase: FlagshipPhase;
  /** Countdown (seconds) to the next Flagship Drone/Power Surge during Phase 2 & 3. */
  flagshipSurgeTimer: number;
}

/** State before the first run starts (also the base for every new run). */
export function createRunState(): RunState {
  return {
    playerShipTemplateId: '',
    sectorNumber:         1,
    sectorTree:           [],
    currentSectorNodeId:  0,
    starMap:              null,
    jumpsInCurrentSector: 0,
    distanceToExit:       99,
    cachedPlanet:         null,
    planetTheme:          null,
    currentStore:         null,
    currentEvent:         null,
    currentStoryId:       null,
    narrativeFlags:       [],
    activeQuests:         [],
    tutorialFirstLootWeaponId:     null,
    tutorialNewlyEquippedWeaponId: null,
    stats:                         createRunMetrics(),
    flagshipPhase:                 1,
    flagshipSurgeTimer:            0,
  };
}

/** Typed key: `world.resource(Run)`. */
export const Run = resourceKey<RunState>('Run');
