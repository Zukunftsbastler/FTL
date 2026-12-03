/// <reference types="vite/client" />
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestWorld } from './TestWorld.ts';
import eventsJson from '../../data/events.json';
import sectorsJson from '../../data/sectors.json';
import shipsJson from '../../data/ships.json';
import weaponsJson from '../../data/weapons.json';
import { stageRandomEvent } from '../../src/game/logic/EventDeck.ts';
import { COMBAT_EVENTS, SAFE_PASSAGE_EVENT } from '../../src/game/logic/StarMapNavigation.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import { AssetLoader } from '../../src/utils/AssetLoader.ts';
import { vi } from 'vitest';
import type { SectorTemplate } from '../../src/game/data/SectorTemplate.ts';

/**
 * P1-24: data/events.json must match EventTemplate.ts. Fields the code never reads made choices
 * silently do nothing; these key lists mirror the schema and must change together with it.
 */
const EVENT_KEYS       = ['id', 'text', 'hazard', 'type', 'choices'];
const CHOICE_KEYS      = ['text', 'requirementId', 'requirement', 'setFlags', 'randomOutcomes', 'nextEventId',
                          'reward', 'triggerCombatWithShipId', 'openStore', 'addQuest'];
const REWARD_KEYS      = ['scrap', 'fuel', 'missiles', 'droneParts', 'hullRepair', 'weaponId', 'randomWeapon',
                          'crewMember', 'loseCrewMember', 'crewDamage', 'systemDamage', 'revealMap', 'delayRebels',
                          'fleetAdvancement'];
const REQUIREMENT_KEYS = ['flags', 'system', 'crewRace', 'resource', 'maxHullPercent'];

interface RawChoice { [key: string]: unknown; nextEventId?: string; triggerCombatWithShipId?: string;
  randomOutcomes?: Array<{ chance: number; nextEventId: string }>; addQuest?: { targetEventId: string };
  reward?: Record<string, unknown> & { weaponId?: string }; requirement?: Record<string, unknown> }
interface RawEvent { [key: string]: unknown; id: string; choices: RawChoice[] }

const events: RawEvent[] = eventsJson;
const sectors: SectorTemplate[] = sectorsJson as SectorTemplate[];
const ids     = new Set(events.map((e) => e.id));
const shipIds = new Set(shipsJson.map((s) => s.id));

/** Event ids the story files point at (intro, beats, finale). */
const STORY_FILES = import.meta.glob<string>('/data/stories/*.json', { query: '?raw', import: 'default', eager: true });
const storyIds = new Set<string>(Object.values(STORY_FILES).flatMap((text) =>
  [...text.matchAll(/"(?:introEvent|eventId|finaleEvent)"\s*:\s*"([^"]+)"/g)].map((m) => m[1])));

/** Events reached from another event (follow-ups, random outcomes, quest targets). */
const followUpIds = new Set(events.flatMap((e) => e.choices.flatMap((c) => [
  ...(c.nextEventId !== undefined ? [c.nextEventId] : []),
  ...(c.randomOutcomes ?? []).map((o) => o.nextEventId),
  ...(c.addQuest !== undefined ? [c.addQuest.targetEventId] : []),
])));

const unknownKeys = (obj: object, allowed: string[]): string[] => Object.keys(obj).filter((k) => !allowed.includes(k));

describe('data/events.json (P1-24)', () => {
  it('uses only fields of the EventTemplate schema', () => {
    const problems: string[] = [];
    for (const e of events) {
      problems.push(...unknownKeys(e, EVENT_KEYS).map((k) => `${e.id}: ${k}`));
      e.choices.forEach((c, i) => {
        problems.push(...unknownKeys(c, CHOICE_KEYS).map((k) => `${e.id}[${i}]: ${k}`));
        if (c.reward !== undefined) problems.push(...unknownKeys(c.reward, REWARD_KEYS).map((k) => `${e.id}[${i}].reward: ${k}`));
        if (c.requirement !== undefined) problems.push(...unknownKeys(c.requirement, REQUIREMENT_KEYS).map((k) => `${e.id}[${i}].requirement: ${k}`));
      });
    }
    expect(problems).toEqual([]);
  });

  it('every id, ship and weapon an event names exists', () => {
    const weaponIds = new Set(weaponsJson.map((w) => w.id));
    const problems: string[] = [];
    for (const e of events) {
      if (e.choices.length === 0) problems.push(`${e.id}: no choices`);
      for (const c of e.choices) {
        for (const id of [c.nextEventId, ...(c.randomOutcomes ?? []).map((o) => o.nextEventId), c.addQuest?.targetEventId]) {
          if (id !== undefined && !ids.has(id)) problems.push(`${e.id} → event ${id}`);
        }
        if (c.triggerCombatWithShipId !== undefined && !shipIds.has(c.triggerCombatWithShipId)) problems.push(`${e.id} → ship ${c.triggerCombatWithShipId}`);
        if (c.reward?.weaponId !== undefined && !weaponIds.has(c.reward.weaponId)) problems.push(`${e.id} → weapon ${c.reward.weaponId}`);
        const chances = (c.randomOutcomes ?? []).reduce((sum, o) => sum + o.chance, 0);
        if (c.randomOutcomes !== undefined && Math.abs(chances - 1) > 1e-6) problems.push(`${e.id}: chances sum to ${chances}`);
      }
    }
    for (const id of [...storyIds, ...COMBAT_EVENTS, SAFE_PASSAGE_EVENT]) if (!ids.has(id)) problems.push(`code/story → ${id}`);
    expect(problems).toEqual([]);
  });

  it('event ids are unique', () => {
    expect(ids.size).toBe(events.length);
  });

  it('every sector draws random events only from stand-alone events', () => {
    for (const sector of sectors) {
      expect(sector.eventPool.length, sector.id).toBeGreaterThan(0);
      for (const id of sector.eventPool) {
        expect(ids.has(id), `${sector.id}: ${id}`).toBe(true);
        expect(storyIds.has(id) || followUpIds.has(id), `${sector.id}: ${id} is a story or follow-up event`).toBe(false);
      }
    }
  });
});

describe('stageRandomEvent (P1-24)', () => {
  beforeAll(async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => eventsJson }));
    await AssetLoader.loadJSON('events', 'events.json');
    vi.unstubAllGlobals();
  });

  it('draws from the current sector\'s event pool', () => {
    const run    = createTestWorld().resource(Run);
    const sector = sectors[0];
    run.starMap  = { sector, nodes: [], edges: [], currentNodeId: 0, rebelFleetX: 0 };
    for (let i = 0; i < 50; i++) {
      expect(stageRandomEvent(run)).toBe(true);
      expect(sector.eventPool).toContain(run.currentEvent?.id);
    }
  });
});
