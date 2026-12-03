import { vi } from 'vitest';
import { AssetLoader } from '../../src/utils/AssetLoader.ts';
import { ShipFactory } from '../../src/game/world/ShipFactory.ts';
import { findShip, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import type { IWorld } from '../../src/engine/IWorld.ts';
import augments from '../../data/augments.json';
import crewStats from '../../data/crew_stats.json';
import drones from '../../data/drones.json';
import ships from '../../data/ships.json';
import weapons from '../../data/weapons.json';

/** JSON files from data/ that ship spawning and the systems under test read, by AssetLoader id. */
const GAME_DATA: Record<string, unknown> = { ships, weapons, crew_stats: crewStats, augments, drones };

/**
 * Loads the real data/*.json files into AssetLoader, without a browser. Call once per test
 * file (beforeAll); AssetLoader is a static cache.
 */
export async function loadGameData(): Promise<void> {
  for (const [id, json] of Object.entries(GAME_DATA)) {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => json }));
    await AssetLoader.loadJSON(id, `${id}.json`);
  }
  vi.unstubAllGlobals();
}

/** Pixel origins far enough apart that the two ships never overlap. */
const ORIGIN = { PLAYER: { x: 100, y: 200 }, ENEMY: { x: 900, y: 200 } } as const;

/**
 * Spawns a ship from data/ships.json (rooms, doors, crew, weapons, auto-powered systems) and
 * returns it. Needs `loadGameData()` first.
 */
export function spawnTestShip(world: IWorld, templateId: string, faction: 'PLAYER' | 'ENEMY'): ShipRef {
  ShipFactory.spawnShip(world, templateId, ORIGIN[faction].x, ORIGIN[faction].y, faction);
  const ship = findShip(world, faction);
  if (ship === null) throw new Error(`spawnTestShip: '${templateId}' did not spawn`);
  return ship;
}
