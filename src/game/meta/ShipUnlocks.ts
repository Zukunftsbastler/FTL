import type { MetaProfile, RunMetrics } from './MetaProfile';

export interface ShipUnlockRule {
  readonly shipId:      string;
  readonly hint:        string;
  readonly isUnlocked:  (ctx: ShipUnlockCheck) => boolean;
}

export interface ShipUnlockCheck {
  readonly profile:       Readonly<MetaProfile>;
  readonly shipId:        string;
  readonly sectorReached: number;
  readonly metrics:       Readonly<RunMetrics>;
  readonly won:           boolean;
}

/**
 * Unlock progression for playable ships.
 * Starter ship (`kestrel_a`) is always available; all others unlock via milestones,
 * victories, or achievements — mirroring the original FTL Hangar loop.
 */
export const SHIP_UNLOCK_RULES: readonly ShipUnlockRule[] = [
  {
    shipId: 'kestrel_a',
    hint:   'Available from the start.',
    isUnlocked: () => true,
  },
  {
    shipId: 'kestrel_b',
    hint:   'Reach Sector 5 with Kestrel A or earn 2 achievements.',
    isUnlocked: (c) => (c.shipId === 'kestrel_a' && c.sectorReached >= 5) || c.profile.achievements.length >= 2,
  },
  {
    shipId: 'engi_a',
    hint:   'Reach Sector 5 in any ship.',
    isUnlocked: (c) => c.sectorReached >= 5,
  },
  {
    shipId: 'mantis_a',
    hint:   'Win a fight by neutralizing enemy crew, or defeat 15 ships total.',
    isUnlocked: (c) => c.metrics.crewKills >= 1 || c.profile.stats.totalShipsDefeated >= 15,
  },
  {
    shipId: 'stealth_a',
    hint:   'Visit 30+ beacons in a single run, or win a run.',
    isUnlocked: (c) => c.metrics.beaconsVisited >= 30 || c.won,
  },
  {
    shipId: 'slug_a',
    hint:   'Reach Sector 6 in any ship, or defeat 25 ships total.',
    isUnlocked: (c) => c.sectorReached >= 6 || c.profile.stats.totalShipsDefeated >= 25,
  },
  {
    shipId: 'zoltan_a',
    hint:   'Defeat the Rebel Flagship and win a run with any ship.',
    isUnlocked: (c) => c.won || c.profile.stats.totalVictories >= 1,
  },
];

export function isShipUnlocked(profile: Readonly<MetaProfile>, shipId: string): boolean {
  if (profile.unlockedShipIds.includes(shipId)) return true;
  // Unknown/modded ships without a lock rule are playable immediately (mod-friendly!).
  return !SHIP_UNLOCK_RULES.some((r) => r.shipId === shipId);
}

export function shipUnlockHint(shipId: string): string {
  return SHIP_UNLOCK_RULES.find((r) => r.shipId === shipId)?.hint ?? 'Complete milestones to unlock.';
}

/** Evaluates ship unlock rules at run end, mutates `profile.unlockedShipIds` and returns newly unlocked IDs. */
export function evaluateShipUnlocks(
  profile: MetaProfile,
  ctx: Omit<ShipUnlockCheck, 'profile'>,
): string[] {
  const full: ShipUnlockCheck = { ...ctx, profile };
  const newlyUnlocked: string[] = [];
  for (const rule of SHIP_UNLOCK_RULES) {
    if (profile.unlockedShipIds.includes(rule.shipId)) continue;
    if (rule.isUnlocked(full)) {
      profile.unlockedShipIds.push(rule.shipId);
      newlyUnlocked.push(rule.shipId);
    }
  }
  return newlyUnlocked;
}
