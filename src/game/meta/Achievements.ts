import type { Difficulty } from '../../engine/GameState';
import type { MetaProfile, RunMetrics } from './MetaProfile';

export interface AchievementDef {
  readonly id:          string;
  readonly name:        string;
  readonly description: string;
  readonly shipId?:     string;
}

export interface AchievementContext {
  readonly profile:        Readonly<MetaProfile>;
  readonly shipId:         string;
  readonly difficulty:     Difficulty;
  readonly sectorReached:  number;
  readonly metrics:        Readonly<RunMetrics>;
  readonly won:            boolean;
  readonly hullRemaining:  number;
  readonly equippedCount:  number;
  readonly augmentCount:   number;
}

/** Core ship-specific and global run achievements tracked across runs. */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first_blood',     name: 'First Blood',     description: 'Defeat your first hostile ship.' },
  { id: 'sector_5',        name: 'Deep Space',      description: 'Reach Sector 5 in any ship.' },
  { id: 'flagship_slayer', name: 'Flagship Slayer', description: 'Destroy the Rebel Flagship and win a run.' },
  { id: 'hard_victory',    name: 'Admiral',         description: 'Win a run on HARD difficulty.' },
  { id: 'scrap_hoarder',   name: 'Scrap Baron',     description: 'Collect 1,000+ scrap in a single run.' },
  { id: 'explorer_50',     name: 'Cartographer',    description: 'Visit 50+ beacons in a single run.' },
  { id: 'crew_tactician',  name: 'Boarding Master', description: 'Win a battle by eliminating the enemy crew.' },
  { id: 'full_arsenal',    name: 'Full Arsenal',    description: 'Have 4 weapons equipped at once.' },
  { id: 'augmented',       name: 'Overclocked',     description: 'Install 3 augments on your ship.' },
  { id: 'untouchable',     name: 'Untouchable',     description: 'Win a run with 20+ hull integrity remaining.' },
  { id: 'kestrel_master',  name: 'Kestrel Veteran', description: 'Reach Sector 5 flying the Kestrel Cruiser.', shipId: 'kestrel_a' },
  { id: 'fleet_commander', name: 'Fleet Commander', description: 'Unlock 4 or more playable ships.' },
];

const CHECKERS: Readonly<Record<string, (ctx: AchievementContext) => boolean>> = {
  first_blood:     (c) => c.metrics.shipsDefeated >= 1 || c.profile.stats.totalShipsDefeated >= 1,
  sector_5:        (c) => c.sectorReached >= 5,
  flagship_slayer: (c) => c.won,
  hard_victory:    (c) => c.won && c.difficulty === 'HARD',
  scrap_hoarder:   (c) => c.metrics.scrapCollected >= 1000,
  explorer_50:     (c) => c.metrics.beaconsVisited >= 50,
  crew_tactician:  (c) => c.metrics.crewKills >= 1,
  full_arsenal:    (c) => c.equippedCount >= 4,
  augmented:       (c) => c.augmentCount >= 3,
  untouchable:     (c) => c.won && c.hullRemaining >= 20,
  kestrel_master:  (c) => c.shipId === 'kestrel_a' && c.sectorReached >= 5,
  fleet_commander: (c) => c.profile.unlockedShipIds.length >= 4,
};

/** Evaluates all achievements, mutates `profile.achievements` and returns newly unlocked definitions. */
export function evaluateAchievements(
  profile: MetaProfile,
  ctx: Omit<AchievementContext, 'profile'>,
): AchievementDef[] {
  const fullCtx: AchievementContext = { ...ctx, profile };
  const newlyUnlocked: AchievementDef[] = [];
  for (const def of ACHIEVEMENTS) {
    if (profile.achievements.includes(def.id)) continue;
    if (CHECKERS[def.id]?.(fullCtx) === true) {
      profile.achievements.push(def.id);
      newlyUnlocked.push(def);
    }
  }
  return newlyUnlocked;
}
