import { beforeAll, describe, expect, it, vi } from 'vitest';
import shipsJson from '../../data/ships.json';
import weaponsJson from '../../data/weapons.json';
import eventsJson from '../../data/events.json';
import sectorsJson from '../../data/sectors.json';
import augmentsJson from '../../data/augments.json';
import dronesJson from '../../data/drones.json';
import crewStatsJson from '../../data/crew_stats.json';
import storiesJson from '../../data/stories.json';
import storyQuarantine from '../../data/stories/story_quarantine.json';
import storyBaddies from '../../data/stories/story_baddies.json';
import storySimulation from '../../data/stories/story_simulation.json';
import storyRelativity from '../../data/stories/story_relativity.json';
import storyTrojan from '../../data/stories/story_trojan.json';
import storyBait from '../../data/stories/story_bait.json';
import storyOmelas from '../../data/stories/story_omelas.json';
import storyParadox from '../../data/stories/story_paradox.json';
import storyZoo from '../../data/stories/story_zoo.json';
import storyAmnesia from '../../data/stories/story_amnesia.json';
import { AssetLoader } from '../../src/utils/AssetLoader.ts';
import { simulateBatch, simulateRun } from '../../src/game/sim/RunSimulator.ts';

const ASSETS: Record<string, unknown> = {
  ships: shipsJson,
  weapons: weaponsJson,
  events: eventsJson,
  sectors: sectorsJson,
  augments: augmentsJson,
  drones: dronesJson,
  crew_stats: crewStatsJson,
  stories: storiesJson,
  story_quarantine: storyQuarantine,
  story_baddies: storyBaddies,
  story_simulation: storySimulation,
  story_relativity: storyRelativity,
  story_trojan: storyTrojan,
  story_bait: storyBait,
  story_omelas: storyOmelas,
  story_paradox: storyParadox,
  story_zoo: storyZoo,
  story_amnesia: storyAmnesia,
};

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true, status: 200, json: async () => ASSETS[url],
  }));
  await Promise.all(Object.keys(ASSETS).map((key) => AssetLoader.loadJSON(key, key)));
  vi.unstubAllGlobals();
});

describe('headless autoplay balancing simulator', () => {
  it('runs a deterministic seeded full run with reproducible results', () => {
    const a = simulateRun({ shipId: 'kestrel_a', difficulty: 'HARD', seed: 42, verbose: true });
    const b = simulateRun({ shipId: 'kestrel_a', difficulty: 'HARD', seed: 42, verbose: true });
    expect(a.sectorReached).toBeGreaterThanOrEqual(1);
    expect(a.beaconsVisited).toBeGreaterThan(0);
    expect(a.deathReason).toBe(b.deathReason);
    expect(a.sectorReached).toBe(b.sectorReached);
    expect(a.beaconsVisited).toBe(b.beaconsVisited);
    expect(a.scrapEarned).toBe(b.scrapEarned);
  }, 20_000);

  it('aggregates a multi-run batch summary cleanly', () => {
    const summary = simulateBatch('kestrel_b', 'NORMAL', 2, 10);
    expect(summary.runs).toBe(2);
    expect(summary.avgSector).toBeGreaterThanOrEqual(1);
    expect(summary.winRate).toBeGreaterThanOrEqual(0);
    expect(summary.winRate).toBeLessThanOrEqual(1);
  }, 20_000);
});
