import type { Difficulty } from '../../engine/GameState';
import type { FleetPerkId } from './FleetPerks';

export const PROFILE_STORAGE_KEY = 'ftl_clone_profile_v1';
export const MAX_HIGH_SCORES     = 10;

/** Per-run counters tracked in RunState.stats and folded into MetaProfile at run end. */
export interface RunMetrics {
  beaconsVisited: number;
  shipsDefeated:  number;
  scrapCollected: number;
  crewKills:      number;
  storesVisited:  number;
  upgradesBought: number;
}

export function createRunMetrics(): RunMetrics {
  return {
    beaconsVisited: 0,
    shipsDefeated:  0,
    scrapCollected: 0,
    crewKills:      0,
    storesVisited:  0,
    upgradesBought: 0,
  };
}

export interface HighScoreEntry {
  readonly shipId:         string;
  readonly shipName:       string;
  readonly difficulty:     Difficulty;
  readonly won:            boolean;
  readonly score:          number;
  readonly sectorReached:  number;
  readonly beaconsVisited: number;
  readonly shipsDefeated:  number;
  readonly scrapCollected: number;
  readonly dateIso:        string;
}

export interface LifetimeStats {
  totalRuns:          number;
  totalVictories:     number;
  totalBeacons:       number;
  totalShipsDefeated: number;
  totalScrap:         number;
  totalCrewKills:     number;
  bestScore:          number;
  bestSector:         number;
  victoriesByShip:    Record<string, number>;
}

export interface PersistedSettings {
  difficulty:      Difficulty;
  tutorialEnabled: boolean;
  autofire:        boolean;
  muted:           boolean;
  sfxVolume:       number;
  musicVolume:     number;
}

/** Persistent player profile stored locally in the browser (no server transmission). */
export interface MetaProfile {
  version:         1;
  unlockedShipIds: string[];
  achievements:    string[];
  highScores:      HighScoreEntry[];
  stats:           LifetimeStats;
  settings:        PersistedSettings;
  /** Roguelite Fleet Command currency earned from runs (spent on optional Fleet Perks). */
  commendations:   number;
  /** Purchased levels (0..maxLevel) per Fleet Perk. */
  perkLevels:      Partial<Record<FleetPerkId, number>>;
  /** Purchased perks temporarily toggled OFF by the player. */
  disabledPerks:   FleetPerkId[];
  /** Purist Mode: disables all Fleet Perks for classic unassisted FTL runs. */
  puristMode:      boolean;
}

/** Ships available before any meta-unlocks are earned. */
export const STARTER_SHIPS: readonly string[] = ['kestrel_a'];

export function createDefaultProfile(): MetaProfile {
  return {
    version:         1,
    unlockedShipIds: [...STARTER_SHIPS],
    achievements:    [],
    highScores:      [],
    stats: {
      totalRuns:          0,
      totalVictories:     0,
      totalBeacons:       0,
      totalShipsDefeated: 0,
      totalScrap:         0,
      totalCrewKills:     0,
      bestScore:          0,
      bestSector:         0,
      victoriesByShip:    {},
    },
    settings: {
      difficulty:      'NORMAL',
      tutorialEnabled: true,
      autofire:        true,
      muted:           false,
      sfxVolume:       0.7,
      musicVolume:     0.45,
    },
    commendations: 0,
    perkLevels:    {},
    disabledPerks: [],
    puristMode:    false,
  };
}

const DIFFICULTY_SCORE_MULT: Readonly<Record<Difficulty, number>> = {
  EASY:   1.0,
  NORMAL: 1.25,
  HARD:   1.5,
};

/** Authentic FTL-style score formula with difficulty multiplier. */
export function computeRunScore(
  metrics: Readonly<RunMetrics>,
  sectorReached: number,
  won: boolean,
  difficulty: Difficulty,
): number {
  const base =
    metrics.shipsDefeated * 20 +
    metrics.beaconsVisited * 10 +
    metrics.scrapCollected +
    Math.max(0, sectorReached - 1) * 100 +
    (won ? 1000 : 0);
  return Math.round(base * DIFFICULTY_SCORE_MULT[difficulty]);
}

/** Loads the player profile from localStorage, falling back to a clean default profile. */
export function loadProfile(): MetaProfile {
  const fallback = createDefaultProfile();
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return fallback;
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw) as Partial<MetaProfile>;
    if (parsed === null || typeof parsed !== 'object') return fallback;
    const unlocked = Array.isArray(parsed.unlockedShipIds)
      ? Array.from(new Set([...STARTER_SHIPS, ...parsed.unlockedShipIds.filter((s): s is string => typeof s === 'string')]))
      : [...STARTER_SHIPS];
    const achievements = Array.isArray(parsed.achievements)
      ? Array.from(new Set(parsed.achievements.filter((s): s is string => typeof s === 'string')))
      : [];
    const highScores = Array.isArray(parsed.highScores) ? parsed.highScores.slice(0, MAX_HIGH_SCORES) : [];
    return {
      version: 1,
      unlockedShipIds: unlocked,
      achievements,
      highScores,
      stats: {
        ...fallback.stats,
        ...(parsed.stats ?? {}),
        victoriesByShip: { ...(parsed.stats?.victoriesByShip ?? {}) },
      },
      settings: {
        difficulty:      parsed.settings?.difficulty === 'EASY' || parsed.settings?.difficulty === 'HARD' ? parsed.settings.difficulty : 'NORMAL',
        tutorialEnabled: typeof parsed.settings?.tutorialEnabled === 'boolean' ? parsed.settings.tutorialEnabled : true,
        autofire:        typeof parsed.settings?.autofire === 'boolean' ? parsed.settings.autofire : true,
        muted:           typeof parsed.settings?.muted === 'boolean' ? parsed.settings.muted : false,
        sfxVolume:       typeof parsed.settings?.sfxVolume === 'number' ? parsed.settings.sfxVolume : 0.7,
        musicVolume:     typeof parsed.settings?.musicVolume === 'number' ? parsed.settings.musicVolume : 0.45,
      },
      commendations: typeof parsed.commendations === 'number' && parsed.commendations >= 0 ? Math.floor(parsed.commendations) : 0,
      perkLevels:    parsed.perkLevels !== undefined && typeof parsed.perkLevels === 'object' ? { ...parsed.perkLevels } : {},
      disabledPerks: Array.isArray(parsed.disabledPerks) ? [...parsed.disabledPerks] : [],
      puristMode:    typeof parsed.puristMode === 'boolean' ? parsed.puristMode : false,
    };
  } catch {
    return fallback;
  }
}

/** Persists the profile to localStorage (no-op in headless environments or blocked storage). */
export function saveProfile(profile: Readonly<MetaProfile>): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Storage quota or private browsing: keep playing smoothly in memory.
  }
}

/** Inserts a high score entry keeping the top MAX_HIGH_SCORES sorted descending by score. */
export function recordHighScore(profile: MetaProfile, entry: HighScoreEntry): void {
  profile.highScores.push(entry);
  profile.highScores.sort((a, b) => b.score - a.score);
  if (profile.highScores.length > MAX_HIGH_SCORES) {
    profile.highScores.length = MAX_HIGH_SCORES;
  }
}
