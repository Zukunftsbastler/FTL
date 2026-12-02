import { AssetLoader } from '../../utils/AssetLoader';
import { GameStateData } from '../../engine/GameState';
import { Pathfinder } from '../../utils/Pathfinder';
import { ShipFactory } from '../world/ShipFactory';
import { SectorGenerator } from '../world/SectorGenerator';
import { rollRandomPlanet } from '../world/RandomPlanet';
import { computeGridSize, computeSafeZone, computeShipOrigin } from './CombatLayout';
import { findPlayerShip } from './PlayerShip';
import type { IWorld } from '../../engine/IWorld';
import type { OwnerComponent } from '../components/OwnerComponent';
import type { SectorTemplate } from '../data/SectorTemplate';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { StoryTemplate } from '../data/StoryTemplate';
import type { DroneControlSystem } from '../systems/DroneControlSystem';
import type { EventSystem } from '../systems/EventSystem';
import type { MapSystem } from '../systems/MapSystem';
import type { MovementSystem } from '../systems/MovementSystem';
import type { VictorySystem } from '../systems/VictorySystem';

/** Systems that hold run-scoped state and are reset when a run starts. */
export interface RunDeps {
  readonly victory:  VictorySystem;
  readonly drones:   DroneControlSystem;
  readonly map:      MapSystem;
  readonly movement: MovementSystem;
  readonly events:   EventSystem;
}

const STORY_POOL = [
  'story_quarantine', 'story_baddies', 'story_simulation', 'story_relativity',
  'story_trojan',     'story_bait',    'story_omelas',     'story_paradox',
  'story_zoo',        'story_amnesia',
];

/** Starting resources added on top of the ship template, by difficulty. */
const DIFFICULTY_BONUS = {
  EASY:   { scrap: 30, fuel: 15, missiles: 15, droneParts: 10 },
  NORMAL: { scrap: 10, fuel: 10, missiles: 10, droneParts: 5 },
  HARD:   { scrap: 0,  fuel: 10, missiles: 5,  droneParts: 0 },
} as const;

/**
 * Starts a fresh run with the given player ship: clears everything a previous run left
 * behind, resets run state, rolls story, sector tree and planet, and spawns the ship.
 *
 * Returns the state to show next: the story's intro event if it has one, else the star map.
 */
export function startNewRun(
  world: IWorld,
  deps: RunDeps,
  shipId: string,
  canvasSize: { width: number; height: number },
): 'EVENT' | 'STAR_MAP' {
  // ── Leftovers of the previous run (after Game Over the enemy ship is still there) ──
  deps.victory.reset();
  deps.victory.destroyEnemyShip(world);
  deps.drones.recallPlayerDrones(world);
  deps.map.resetForNewRun();

  const oldPlayer = findPlayerShip(world);
  if (oldPlayer !== null) {
    for (const owned of world.query(['Owner'])) {
      if (world.getComponent<OwnerComponent>(owned, 'Owner')?.shipEntity === oldPlayer.entity) {
        world.destroyEntity(owned);
      }
    }
    world.destroyEntity(oldPlayer.entity);
  }

  // ── Run state ──────────────────────────────────────────────────────────────
  GameStateData.currentStore                  = null;
  GameStateData.tutorialFirstLootWeaponId     = null;
  GameStateData.tutorialNewlyEquippedWeaponId = null;
  GameStateData.narrativeFlags                = [];
  GameStateData.activeQuests                  = [];
  GameStateData.jumpsInCurrentSector          = 0;
  GameStateData.sectorNumber                  = 1;
  GameStateData.distanceToExit                = 99;
  GameStateData.currentSectorNodeId           = 0;
  GameStateData.currentStoryId = STORY_POOL[Math.floor(Math.random() * STORY_POOL.length)];
  GameStateData.sectorTree     = SectorGenerator.generate(
    AssetLoader.getJSON<SectorTemplate[]>('sectors') ?? [],
  );
  rollRandomPlanet();

  // ── Player ship ────────────────────────────────────────────────────────────
  const shipTpl = (AssetLoader.getJSON<ShipTemplate[]>('ships') ?? []).find((s) => s.id === shipId);
  if (shipTpl !== undefined) {
    deps.movement.setPathfinder(new Pathfinder(shipTpl.rooms, shipTpl.doors));
  }
  const origin = computeShipOrigin(
    'PLAYER',
    computeGridSize(shipTpl?.rooms ?? []),
    computeSafeZone(canvasSize.width, canvasSize.height),
  );
  ShipFactory.spawnShip(world, shipId, origin.x, origin.y, 'PLAYER');
  GameStateData.playerShipTemplateId = shipId;

  const player = findPlayerShip(world);
  if (player !== null) {
    const bonus = DIFFICULTY_BONUS[GameStateData.difficulty];
    player.ship.scrap      += bonus.scrap;
    player.ship.fuel       += bonus.fuel;
    player.ship.missiles   += bonus.missiles;
    player.ship.droneParts += bonus.droneParts;
  }

  // ── Intro event of the story, if any ──────────────────────────────────────
  const storyId = GameStateData.currentStoryId;
  const story   = AssetLoader.getJSON<StoryTemplate>(storyId);
  if (story?.introEvent !== undefined && deps.events.loadEvent(story.introEvent)) {
    // Mark as seen so NarrativeSystem.intercept() won't re-fire it on the first jump.
    const introFlag = `__intro_${storyId}`;
    if (!GameStateData.narrativeFlags.includes(introFlag)) GameStateData.narrativeFlags.push(introFlag);
    return 'EVENT';
  }
  return 'STAR_MAP';
}
