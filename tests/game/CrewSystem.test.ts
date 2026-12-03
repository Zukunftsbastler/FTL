import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { crewNamed, frame, loadGameData, placeIn, roomOf, spawnTestShip } from './ShipFixture.ts';
import { Crew, type CrewComponent } from '../../src/game/components/CrewComponent.ts';
import { Oxygen } from '../../src/game/components/OxygenComponent.ts';
import { Room } from '../../src/game/components/RoomComponent.ts';
import { CrewSystem } from '../../src/game/systems/CrewSystem.ts';
import { createCrew } from '../../src/game/world/ShipParts.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { CrewRace } from '../../src/game/data/CrewRace.ts';
import type { ShipRef } from '../../src/game/logic/ShipQueries.ts';

beforeAll(loadGameData);

describe('CrewSystem', () => {
  let world: World;
  let player: ShipRef;
  let ari: Entity;
  const health = (e: Entity): number => world.get(e, Crew)?.health ?? -1;
  const setRace = (e: Entity, race: CrewRace): void => {
    const crew = world.get(e, Crew);
    if (crew === undefined) throw new Error('not crew');
    const changed: CrewComponent = { ...crew, race };
    world.addComponent(e, changed);
  };
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) { frame(0.1); new CrewSystem().update(world); }
  };

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    ari    = crewNamed(world, 'Ari');
    placeIn(world, ari, roomOf(world, player, 'SHIELDS').entity);
  });

  const airless = (): void => {
    const o2 = world.get(roomOf(world, player, 'SHIELDS').entity, Oxygen);
    if (o2 !== undefined) o2.level = 0;
  };
  const burning = (): void => {
    const room = world.get(roomOf(world, player, 'SHIELDS').entity, Room);
    if (room !== undefined) { room.hasFire = true; room.fireHealth = 100; }
  };

  it('crew suffocate below 5 % oxygen; Lanius are immune, Crystal take half', () => {
    airless();
    run(2);
    expect(health(ari)).toBeCloseTo(98, 6);
    setRace(ari, 'LANIUS');
    run(2);
    expect(health(ari)).toBeCloseTo(98, 6);
    setRace(ari, 'CRYSTAL');
    run(2);
    expect(health(ari)).toBeCloseTo(97, 6);
  });

  it('fire burns crew; Rockmen are immune', () => {
    burning();
    run(2);
    expect(health(ari)).toBeCloseTo(97, 6);
    setRace(ari, 'ROCKMAN');
    run(2);
    expect(health(ari)).toBeCloseTo(97, 6);
  });

  it('dead crew are removed', () => {
    const crew = world.get(ari, Crew);
    if (crew !== undefined) crew.health = 0.05;
    burning();
    run(0.1);
    expect(world.has(ari, Crew)).toBe(false);
  });

  it('maximum health depends on the race', () => {
    const base = { name: 'X', crewClass: 'ENGINEER', roomId: 0,
      skills: { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 } } as const;
    expect(createCrew({ ...base, race: 'ROCKMAN', skills: { ...base.skills } }).maxHealth).toBe(150);
    expect(createCrew({ ...base, race: 'ZOLTAN',  skills: { ...base.skills } }).health).toBe(70);
  });
});
