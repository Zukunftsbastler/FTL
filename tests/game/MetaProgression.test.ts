import { beforeAll, describe, expect, it, vi } from 'vitest';
import shipsJson from '../../data/ships.json';
import weaponsJson from '../../data/weapons.json';
import sectorsJson from '../../data/sectors.json';
import crewStatsJson from '../../data/crew_stats.json';
import { AssetLoader } from '../../src/utils/AssetLoader.ts';
import { createTestWorld } from './TestWorld.ts';
import { computeRunScore, createDefaultProfile, createRunMetrics, recordHighScore } from '../../src/game/meta/MetaProfile.ts';
import {
  buyFleetPerk, computePerkBonuses, earnCommendations, toggleFleetPerk,
} from '../../src/game/meta/FleetPerks.ts';
import { evaluateAchievements } from '../../src/game/meta/Achievements.ts';
import { evaluateShipUnlocks, isShipUnlocked } from '../../src/game/meta/ShipUnlocks.ts';
import { buildSavedRunSnapshot, restoreSavedRun } from '../../src/game/meta/RunPersistence.ts';
import { finalizeRun } from '../../src/game/meta/RunSummary.ts';
import { startNewRun } from '../../src/game/logic/RunSetup.ts';
import { findPlayerShip, ownedBy } from '../../src/game/logic/ShipQueries.ts';
import { Profile } from '../../src/game/resources/Profile.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import { Settings } from '../../src/game/resources/Settings.ts';
import { System } from '../../src/game/components/SystemComponent.ts';
import { Weapon } from '../../src/game/components/WeaponComponent.ts';
import { DroneControlSystem } from '../../src/game/systems/DroneControlSystem.ts';
import { VictorySystem } from '../../src/game/systems/VictorySystem.ts';
import type { IInput } from '../../src/engine/IInput.ts';

const NOOP_INPUT: IInput = {
  isKeyDown: () => false,
  isKeyJustPressed: () => false,
  getMousePosition: () => ({ x: 0, y: 0 }),
  isMouseDown: () => false,
  isMouseJustPressed: () => false,
  consumeMouse: () => {},
  setCursor: () => {},
};

const ASSETS: Record<string, unknown> = {
  ships: shipsJson,
  weapons: weaponsJson,
  sectors: sectorsJson,
  crew_stats: crewStatsJson,
};

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true, status: 200, json: async () => ASSETS[url],
  }));
  await Promise.all(Object.keys(ASSETS).map((k) => AssetLoader.loadJSON(k, k)));
  vi.unstubAllGlobals();
});

describe('meta-progression: score, achievements, ship unlocks & save/continue', () => {
  it('computes scaled run scores and keeps top 10 high scores sorted', () => {
    const metrics = { ...createRunMetrics(), beaconsVisited: 40, shipsDefeated: 15, scrapCollected: 800 };
    const easy   = computeRunScore(metrics, 8, true, 'EASY');
    const normal = computeRunScore(metrics, 8, true, 'NORMAL');
    const hard   = computeRunScore(metrics, 8, true, 'HARD');
    expect(easy).toBe(15 * 20 + 40 * 10 + 800 + 700 + 1000);
    expect(normal).toBe(Math.round(easy * 1.25));
    expect(hard).toBe(Math.round(easy * 1.5));

    const profile = createDefaultProfile();
    for (let i = 1; i <= 12; i++) {
      recordHighScore(profile, {
        shipId: 'kestrel_a', shipName: 'Kestrel', difficulty: 'NORMAL', won: false,
        score: i * 100, sectorReached: 3, beaconsVisited: 10, shipsDefeated: 2, scrapCollected: 100, dateIso: '2026-12-03',
      });
    }
    expect(profile.highScores).toHaveLength(10);
    expect(profile.highScores[0].score).toBe(1200);
    expect(profile.highScores[9].score).toBe(300);
  });

  it('unlocks achievements and ships according to milestone rules', () => {
    const profile = createDefaultProfile();
    expect(isShipUnlocked(profile, 'kestrel_a')).toBe(true);
    expect(isShipUnlocked(profile, 'engi_a')).toBe(false);
    expect(isShipUnlocked(profile, 'zoltan_a')).toBe(false);
    // Modded ships without a rule are immediately playable
    expect(isShipUnlocked(profile, 'mod_shadowrun_van')).toBe(true);

    const metrics = { ...createRunMetrics(), beaconsVisited: 35, shipsDefeated: 10, scrapCollected: 1100, crewKills: 1 };
    const achs = evaluateAchievements(profile, {
      shipId: 'kestrel_a', difficulty: 'NORMAL', sectorReached: 5, metrics,
      won: false, hullRemaining: 0, equippedCount: 4, augmentCount: 3,
    });
    expect(achs.map((a) => a.id)).toEqual(
      expect.arrayContaining(['first_blood', 'sector_5', 'scrap_hoarder', 'crew_tactician', 'full_arsenal', 'augmented', 'kestrel_master']),
    );

    const unlocked = evaluateShipUnlocks(profile, {
      shipId: 'kestrel_a', sectorReached: 5, metrics, won: false,
    });
    expect(unlocked).toEqual(expect.arrayContaining(['kestrel_b', 'engi_a', 'mantis_a', 'stealth_a']));
    expect(isShipUnlocked(profile, 'engi_a')).toBe(true);
    expect(isShipUnlocked(profile, 'zoltan_a')).toBe(false);
  });

  it('snapshots and restores an active run cleanly (Save & Continue) and finalizes on run end', () => {
    const world = createTestWorld();
    const deps  = { victory: new VictorySystem(), drones: new DroneControlSystem(NOOP_INPUT) };
    world.resource(Settings).difficulty = 'HARD';
    startNewRun(world, deps, 'stealth_a', { width: 1280, height: 720 });

    const player = findPlayerShip(world)!;
    player.ship.scrap = 145;
    player.ship.currentHull = 21;
    player.ship.cargoWeapons.push('flak_1');
    const run = world.resource(Run);
    run.sectorNumber = 4;
    run.stats.beaconsVisited = 22;
    run.stats.shipsDefeated  = 9;
    run.stats.scrapCollected = 420;

    const snap = buildSavedRunSnapshot(world);
    expect(snap).not.toBeNull();
    expect(snap!.ship.templateId).toBe('stealth_a');
    expect(snap!.ship.augments).toContain('long_ranged_scanners');

    // Restore into a brand-new ECS world
    const world2 = createTestWorld();
    const deps2  = { victory: new VictorySystem(), drones: new DroneControlSystem(NOOP_INPUT) };
    restoreSavedRun(world2, deps2, snap!, { width: 1280, height: 720 });

    const restored = findPlayerShip(world2)!;
    expect(restored.ship.id).toBe('stealth_a');
    expect(restored.ship.scrap).toBe(145);
    expect(restored.ship.currentHull).toBe(21);
    expect(restored.ship.cargoWeapons).toEqual(['flak_1']);
    expect(restored.ship.augments).toContain('long_ranged_scanners');
    expect(ownedBy(world2, restored.entity, [Weapon]).length).toBe(2);
    expect(ownedBy(world2, restored.entity, [System]).length).toBeGreaterThanOrEqual(6);
    expect(world2.resource(Run).sectorNumber).toBe(4);
    expect(world2.resource(Settings).difficulty).toBe('HARD');

    // Finalize as victory -> records high score, unlocks Zoltan A & Flagship Slayer + Admiral
    const summary = finalizeRun(world2, true);
    expect(summary.won).toBe(true);
    expect(summary.isNewBest).toBe(true);
    expect(summary.newlyUnlockedShips.map((s) => s.id)).toContain('zoltan_a');
    expect(summary.newlyUnlockedAchievements.map((a) => a.id)).toEqual(
      expect.arrayContaining(['flagship_slayer', 'hard_victory', 'untouchable']),
    );
    expect(summary.commendationsEarned).toBeGreaterThan(0);
    expect(world2.resource(Profile).stats.totalVictories).toBe(1);
    expect(world2.resource(Profile).commendations).toBe(summary.commendationsEarned);
  });

  it('buys, toggles, and applies Fleet Command Perks with Purist Mode override', () => {
    const profile = createDefaultProfile();
    expect(earnCommendations(2200, 6, true)).toBeGreaterThanOrEqual(15);
    profile.commendations = 50; // enough to buy bulkheads (10) + reserve (10) + reactor (20)
    expect(buyFleetPerk(profile, 'bulkheads')).toBe(true);
    expect(buyFleetPerk(profile, 'reserve')).toBe(true);
    expect(buyFleetPerk(profile, 'reactor')).toBe(true);

    const active = computePerkBonuses(profile);
    expect(active.extraHull).toBe(2);
    expect(active.extraScrap).toBe(15);
    expect(active.extraReactor).toBe(1);

    // Individual toggle OFF disables just that perk
    toggleFleetPerk(profile, 'bulkheads');
    expect(computePerkBonuses(profile).extraHull).toBe(0);
    expect(computePerkBonuses(profile).extraScrap).toBe(15);

    // Purist Mode disables ALL perks cleanly without losing purchased levels
    profile.puristMode = true;
    const purist = computePerkBonuses(profile);
    expect(purist.extraHull).toBe(0);
    expect(purist.extraScrap).toBe(0);
    expect(purist.extraReactor).toBe(0);
    expect(purist.scrapMultiplier).toBe(1);
  });
});
