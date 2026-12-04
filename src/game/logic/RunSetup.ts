import { AssetLoader } from '../../utils/AssetLoader';
import { Run, createRunState } from '../resources/RunState';
import { ShipFactory } from '../world/ShipFactory';
import { SectorGenerator } from '../world/SectorGenerator';
import { rollRandomPlanet } from '../world/RandomPlanet';
import { computeSafeZone, computeShipOrigin, shipFootprint } from './CombatLayout';
import { hullSpecOf } from '../art/HullStyle';
import { findPlayerShip } from './ShipQueries';
import { stageEvent } from './EventDeck';
import { enterSector } from './StarMapNavigation';
import { Crew } from '../components/CrewComponent';
import { Owner } from '../components/OwnerComponent';
import { Reactor } from '../components/ReactorComponent';
import { computePerkBonuses } from '../meta/FleetPerks';
import { clearSavedRun } from '../meta/RunPersistence';
import { Profile } from '../resources/Profile';
import { Settings } from '../resources/Settings';
import type { IWorld } from '../../engine/IWorld';
import type { SectorTemplate } from '../data/SectorTemplate';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { StoryTemplate } from '../data/StoryTemplate';
import type { DroneControlSystem } from '../systems/DroneControlSystem';
import type { VictorySystem } from '../systems/VictorySystem';

/** Systems that hold run-scoped state and are reset when a run starts. */
export interface RunDeps {
  readonly victory:  VictorySystem;
  readonly drones:   DroneControlSystem;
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
  HARD:   { scrap: 10, fuel: 12, missiles: 8,  droneParts: 2 },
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
  clearSavedRun();
  deps.victory.reset();
  deps.victory.destroyEnemyShip(world);
  deps.drones.recallPlayerDrones(world);

  const oldPlayer = findPlayerShip(world);
  if (oldPlayer !== null) {
    for (const owned of world.query([Owner])) {
      if (world.get(owned, Owner)?.shipEntity === oldPlayer.entity) {
        world.destroyEntity(owned);
      }
    }
    world.destroyEntity(oldPlayer.entity);
  }

  // ── Run state: replaced as a whole, so nothing of the previous run survives ──
  const run = createRunState();
  world.setResource(Run, run);
  run.playerShipTemplateId = shipId;
  run.currentStoryId = STORY_POOL[Math.floor(Math.random() * STORY_POOL.length)];
  run.sectorTree     = SectorGenerator.generate(
    AssetLoader.getJSON<SectorTemplate[]>('sectors') ?? [],
  );
  rollRandomPlanet(run);
  enterSector(run, canvasSize.width, canvasSize.height);

  // ── Player ship ────────────────────────────────────────────────────────────
  const shipTpl = (AssetLoader.getJSON<ShipTemplate[]>('ships') ?? []).find((s) => s.id === shipId);
  const origin = computeShipOrigin(
    'PLAYER',
    shipFootprint(shipTpl?.rooms ?? [], hullSpecOf(shipId, 'PLAYER')),
    computeSafeZone(canvasSize.width, canvasSize.height),
  );
  ShipFactory.spawnShip(world, shipId, origin.x, origin.y, 'PLAYER');

  const player = findPlayerShip(world);
  if (player !== null) {
    const bonus = DIFFICULTY_BONUS[world.resource(Settings).difficulty];
    player.ship.scrap      += bonus.scrap;
    player.ship.fuel       += bonus.fuel;
    player.ship.missiles   += bonus.missiles;
    player.ship.droneParts += bonus.droneParts;

    // Apply optional Roguelite Fleet Command Perks (zero when Purist Mode is ON or unpurchased).
    let perks = null;
    try { perks = computePerkBonuses(world.resource(Profile)); } catch { /* minimal test world */ }
    if (perks !== null) {
      player.ship.maxHull     += perks.extraHull;
      player.ship.currentHull += perks.extraHull;
      player.ship.scrap       += perks.extraScrap;
      player.ship.fuel        += perks.extraFuel;
      player.ship.missiles    += perks.extraMissiles;
      const reactor = world.get(player.entity, Reactor);
      if (reactor !== undefined && perks.extraReactor > 0) {
        reactor.totalPower   += perks.extraReactor;
        reactor.currentPower += perks.extraReactor;
      }
      if (perks.extraCrewSkill > 0) {
        for (const e of world.query([Crew, Owner])) {
          if (world.get(e, Owner)?.shipEntity !== player.entity) continue;
          const c = world.get(e, Crew);
          if (c !== undefined) {
            c.skills.piloting = Math.min(2, c.skills.piloting + perks.extraCrewSkill);
            c.skills.gunnery  = Math.min(2, c.skills.gunnery  + perks.extraCrewSkill);
            c.skills.repair   = Math.min(2, c.skills.repair   + perks.extraCrewSkill);
          }
        }
      }
    }
  }

  // ── Intro event of the story, if any ──────────────────────────────────────
  const storyId = run.currentStoryId;
  const story   = AssetLoader.getJSON<StoryTemplate>(storyId);
  if (story?.introEvent !== undefined && stageEvent(run, story.introEvent)) {
    // Mark as seen so NarrativeSystem.intercept() won't re-fire it on the first jump.
    const introFlag = `__intro_${storyId}`;
    if (!run.narrativeFlags.includes(introFlag)) run.narrativeFlags.push(introFlag);
    return 'EVENT';
  }
  return 'STAR_MAP';
}
