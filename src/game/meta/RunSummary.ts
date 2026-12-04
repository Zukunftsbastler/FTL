import { AssetLoader } from '../../utils/AssetLoader';
import { playerWeapons } from '../logic/PlayerWeapons';
import { findPlayerShip } from '../logic/ShipQueries';
import { Profile } from '../resources/Profile';
import { Run } from '../resources/RunState';
import { Settings } from '../resources/Settings';
import { evaluateAchievements, type AchievementDef } from './Achievements';
import { earnCommendations } from './FleetPerks';
import { computeRunScore, recordHighScore, saveProfile, type RunMetrics } from './MetaProfile';
import { clearSavedRun } from './RunPersistence';
import { evaluateShipUnlocks } from './ShipUnlocks';
import type { Difficulty } from '../../engine/GameState';
import type { IWorld } from '../../engine/IWorld';
import type { ShipTemplate } from '../data/ShipTemplate';

export interface RunEndSummary {
  readonly won:                       boolean;
  readonly shipId:                    string;
  readonly shipName:                  string;
  readonly difficulty:                Difficulty;
  readonly score:                     number;
  readonly isNewBest:                 boolean;
  readonly commendationsEarned:       number;
  readonly sectorReached:             number;
  readonly metrics:                   Readonly<RunMetrics>;
  readonly newlyUnlockedAchievements: readonly AchievementDef[];
  readonly newlyUnlockedShips:        readonly { readonly id: string; readonly name: string }[];
}

/**
 * Folds a finished run (victory or defeat) into the persistent MetaProfile:
 * computes score, updates lifetime stats & high scores, evaluates achievements & ship unlocks,
 * saves the profile, and clears the permadeath saved run.
 */
export function finalizeRun(world: IWorld, won: boolean): RunEndSummary {
  const run      = world.resource(Run);
  const settings = world.resource(Settings);
  const profile  = world.resource(Profile);
  const player   = findPlayerShip(world);
  const ships    = AssetLoader.getJSON<ShipTemplate[]>('ships') ?? [];
  const shipId   = run.playerShipTemplateId || player?.ship.id || 'kestrel_a';
  const shipName = ships.find((s) => s.id === shipId)?.name ?? shipId;

  const metrics: RunMetrics = { ...run.stats };
  const score = computeRunScore(metrics, run.sectorNumber, won, settings.difficulty);
  const isNewBest = score > profile.stats.bestScore;
  const commendationsEarned = earnCommendations(score, run.sectorNumber, won);
  profile.commendations += commendationsEarned;

  // Update lifetime stats
  profile.stats.totalRuns          += 1;
  if (won) {
    profile.stats.totalVictories += 1;
    profile.stats.victoriesByShip[shipId] = (profile.stats.victoriesByShip[shipId] ?? 0) + 1;
  }
  profile.stats.totalBeacons       += metrics.beaconsVisited;
  profile.stats.totalShipsDefeated += metrics.shipsDefeated;
  profile.stats.totalScrap         += metrics.scrapCollected;
  profile.stats.totalCrewKills     += metrics.crewKills;
  profile.stats.bestScore           = Math.max(profile.stats.bestScore, score);
  profile.stats.bestSector          = Math.max(profile.stats.bestSector, run.sectorNumber);

  // Record high score
  recordHighScore(profile, {
    shipId,
    shipName,
    difficulty:     settings.difficulty,
    won,
    score,
    sectorReached:  run.sectorNumber,
    beaconsVisited: metrics.beaconsVisited,
    shipsDefeated:  metrics.shipsDefeated,
    scrapCollected: metrics.scrapCollected,
    dateIso:        new Date().toISOString(),
  });

  const achCtx = {
    shipId,
    difficulty:    settings.difficulty,
    sectorReached: run.sectorNumber,
    metrics,
    won,
    hullRemaining: player?.ship.currentHull ?? 0,
    equippedCount: playerWeapons(world).length,
    augmentCount:  player?.ship.augments.length ?? 0,
  };

  // Evaluate achievements -> ship unlocks -> re-check meta achievements (e.g. fleet_commander)
  const ach1 = evaluateAchievements(profile, achCtx);
  const unlockedIds = evaluateShipUnlocks(profile, {
    shipId, sectorReached: run.sectorNumber, metrics, won,
  });
  const ach2 = evaluateAchievements(profile, achCtx);

  const newlyUnlockedAchievements = [...ach1, ...ach2];
  const newlyUnlockedShips = unlockedIds.map((id) => ({
    id,
    name: ships.find((s) => s.id === id)?.name ?? id,
  }));

  saveProfile(profile);
  clearSavedRun();

  return {
    won,
    shipId,
    shipName,
    difficulty: settings.difficulty,
    score,
    isNewBest,
    commendationsEarned,
    sectorReached: run.sectorNumber,
    metrics,
    newlyUnlockedAchievements,
    newlyUnlockedShips,
  };
}
