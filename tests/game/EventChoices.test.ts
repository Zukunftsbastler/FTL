import { describe, it, expect, beforeEach } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import { isBlueChoice, isChoiceAvailable, resolveEventChoice } from '../../src/game/logic/EventChoices.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { CrewComponent } from '../../src/game/components/CrewComponent.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';
import type { CrewRace } from '../../src/game/data/CrewRace.ts';

function spawnShip(world: World, faction: FactionComponent['id']): { entity: Entity; ship: ShipComponent } {
  const entity = world.createEntity();
  const ship: ShipComponent = {
    _type: 'Ship', id: 'test', name: 'Test', maxHull: 30, currentHull: 30,
    fuel: 5, scrap: 40, missiles: 3, droneParts: 1, cargoWeapons: [], evasion: 0, augments: [],
    ftlCharge: 0,
  };
  world.addComponent(entity, ship);
  const fac: FactionComponent = { _type: 'Faction', id: faction };
  world.addComponent(entity, fac);
  return { entity, ship };
}

function spawnCrew(world: World, shipEntity: Entity, race: CrewRace): void {
  const e = world.createEntity();
  const crew: CrewComponent = {
    _type: 'Crew', name: 'Test', race, crewClass: 'PILOT', health: 100, maxHealth: 100,
    skills: { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
    xp: { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
  };
  world.addComponent(e, crew);
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, owner);
}

function spawnSystem(world: World, shipEntity: Entity, type: SystemComponent['type'], maxCapacity: number): void {
  const e = world.createEntity();
  const sys: SystemComponent = {
    _type: 'System', type, level: maxCapacity, maxCapacity, currentPower: 0, roomId: 0,
    damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
  };
  world.addComponent(e, sys);
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, owner);
}

describe('isChoiceAvailable', () => {
  let world: World;
  let player: { entity: Entity; ship: ShipComponent };
  beforeEach(() => {
    world  = createTestWorld();
    player = spawnShip(world, 'PLAYER');
  });

  it('shows choices without requirements', () => {
    expect(isChoiceAvailable(world, { text: 'Leave' })).toBe(true);
  });

  it('legacy crew/system/scrap requirements', () => {
    spawnCrew(world, player.entity, 'ENGI');
    spawnSystem(world, player.entity, 'CLOAKING', 2);
    expect(isChoiceAvailable(world, { text: '', requirementId: 'crew:ENGI' })).toBe(true);
    expect(isChoiceAvailable(world, { text: '', requirementId: 'crew:MANTIS' })).toBe(false);
    expect(isChoiceAvailable(world, { text: '', requirementId: 'system:CLOAKING:2' })).toBe(true);
    expect(isChoiceAvailable(world, { text: '', requirementId: 'system:CLOAKING:3' })).toBe(false);
    expect(isChoiceAvailable(world, { text: '', requirementId: 'scrap:40' })).toBe(true);
    expect(isChoiceAvailable(world, { text: '', requirementId: 'scrap:41' })).toBe(false);
    expect(isChoiceAvailable(world, { text: '', requirementId: 'drone:anything' })).toBe(false);
  });

  it('ignores crew and systems of an enemy ship', () => {
    const enemy = spawnShip(world, 'ENEMY');
    spawnCrew(world, enemy.entity, 'MANTIS');
    spawnSystem(world, enemy.entity, 'TELEPORTER', 1);
    expect(isChoiceAvailable(world, { text: '', requirement: { crewRace: 'MANTIS' } })).toBe(false);
    expect(isChoiceAvailable(world, { text: '', requirement: { system: { type: 'TELEPORTER', minLevel: 1 } } })).toBe(false);
  });

  it('structured requirements: flags, resources and max hull percent must all hold', () => {
    world.resource(Run).narrativeFlags.push('met_trader');
    const choice = {
      text: '',
      requirement: { flags: ['met_trader'], resource: { scrap: 30, fuel: 5 }, maxHullPercent: 50 },
    };
    expect(isChoiceAvailable(world, choice)).toBe(false);   // hull 100 %
    player.ship.currentHull = 15;
    expect(isChoiceAvailable(world, choice)).toBe(true);
    player.ship.fuel = 4;
    expect(isChoiceAvailable(world, choice)).toBe(false);
  });

  it('marks system, race and legacy requirements as blue options, flags alone not', () => {
    expect(isBlueChoice({ text: '', requirement: { crewRace: 'ENGI' } })).toBe(true);
    expect(isBlueChoice({ text: '', requirementId: 'scrap:10' })).toBe(true);
    expect(isBlueChoice({ text: '', requirement: { flags: ['x'] } })).toBe(false);
  });
});

describe('resolveEventChoice', () => {
  let world: World;
  beforeEach(() => { world = createTestWorld(); });

  it('records the flag once and places a quest marker', () => {
    const run = world.resource(Run);
    const choice = {
      text: '', setFlags: ['helped', 'met'],
      addQuest: { targetEventId: 'q1', jumpsAway: 2, markerType: 'QUEST' as const },
    };
    resolveEventChoice(run, choice);
    resolveEventChoice(run, choice);
    expect(run.narrativeFlags).toEqual(['helped', 'met']);
    expect(run.activeQuests).toHaveLength(2);
    expect(run.activeQuests[0]).toEqual({ nodeId: null, eventId: 'q1', markerType: 'QUEST', jumpsAway: 2 });
  });

  it('combat wins over the other outcomes and carries the inline reward', () => {
    const outcome = resolveEventChoice(world.resource(Run), {
      text: '', triggerCombatWithShipId: 'pirate', reward: { systemDamage: { SHIELDS: 1 } }, nextEventId: 'x',
    });
    expect(outcome).toEqual({ kind: 'COMBAT', shipId: 'pirate', reward: { systemDamage: { SHIELDS: 1 } } });
  });

  it('picks the random outcome by cumulative chance', () => {
    const choice = { text: '', randomOutcomes: [{ chance: 0.3, nextEventId: 'a' }, { chance: 0.7, nextEventId: 'b' }] };
    const run = world.resource(Run);
    expect(resolveEventChoice(run, choice, 0.29)).toEqual({ kind: 'NEXT_EVENT', eventId: 'a' });
    expect(resolveEventChoice(run, choice, 0.31)).toEqual({ kind: 'NEXT_EVENT', eventId: 'b' });
    expect(resolveEventChoice(run, choice, 0.9999999)).toEqual({ kind: 'NEXT_EVENT', eventId: 'b' });
  });

  it('store, reward, next event and continue', () => {
    const run = world.resource(Run);
    expect(resolveEventChoice(run, { text: '', openStore: true })).toEqual({ kind: 'STORE' });
    expect(resolveEventChoice(run, { text: '', reward: { scrap: 5 } })).toEqual({ kind: 'REWARD', reward: { scrap: 5 } });
    // P1-24: a reward does not swallow the follow-up event.
    expect(resolveEventChoice(run, { text: '', reward: { scrap: 5 }, nextEventId: 'n' }))
      .toStrictEqual({ kind: 'REWARD', reward: { scrap: 5 }, nextEventId: 'n' });
    expect(resolveEventChoice(run, { text: '', nextEventId: 'n' })).toEqual({ kind: 'NEXT_EVENT', eventId: 'n' });
    expect(resolveEventChoice(run, { text: '' })).toEqual({ kind: 'CONTINUE' });
  });
});
