import { syncCapacity } from '../../src/game/logic/SystemDamage.ts';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Time } from '../../src/engine/Time.ts';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { crewNamed, loadGameData, placeIn, roomOf, setPower, spawnTestShip } from './ShipFixture.ts';
import { Crew } from '../../src/game/components/CrewComponent.ts';
import { Pathfinding } from '../../src/game/components/PathfindingComponent.ts';
import { Room } from '../../src/game/components/RoomComponent.ts';
import { Weapon } from '../../src/game/components/WeaponComponent.ts';
import { ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import { stationSkill } from '../../src/game/logic/StationManning.ts';
import { AugmentSystem } from '../../src/game/systems/AugmentSystem.ts';
import { EnemyAISystem } from '../../src/game/systems/EnemyAISystem.ts';
import { EvasionSystem } from '../../src/game/systems/EvasionSystem.ts';
import { ManningSystem } from '../../src/game/systems/ManningSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { BoarderComponent } from '../../src/game/components/BoarderComponent.ts';

beforeAll(loadGameData);

function weaponMultipliers(world: World, ship: ShipRef): number[] {
  return ownedBy(world, ship.entity, [Weapon]).map((e) => world.get(e, Weapon)?.chargeRateMultiplier ?? -1);
}

describe('evasion as in the original (P1-15)', () => {
  let world: World;
  let player: ShipRef;
  const evasion = (): number => {
    new EvasionSystem().update(world);
    return player.ship.evasion;
  };

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    setPower(roomOf(world, player, 'ENGINES').sys, 2);
    setPower(roomOf(world, player, 'PILOTING').sys, 1);
    // Ari (piloting 2) starts in PILOTING, Bex (engineering 1) in MEDBAY.
  });

  it('adds engine evasion and the pilot bonus by skill', () => {
    expect(evasion()).toBeCloseTo(0.10 + 0.10, 6);
    placeIn(world, crewNamed(world, 'Bex'), roomOf(world, player, 'ENGINES').entity);
    expect(evasion()).toBeCloseTo(0.10 + 0.10 + 0.07, 6);
  });

  it('follows the original engine table (power 6 → 28 %)', () => {
    setPower(roomOf(world, player, 'ENGINES').sys, 6);
    expect(evasion()).toBeCloseTo(0.28 + 0.10, 6);
  });

  it('does not dodge without a pilot, unless the autopilot level keeps part of it', () => {
    const ari = crewNamed(world, 'Ari');
    placeIn(world, ari, roomOf(world, player, 'MEDBAY').entity);
    expect(evasion()).toBe(0);
    const piloting = roomOf(world, player, 'PILOTING');
    piloting.sys.level = 2;
    syncCapacity(world, piloting.entity);
    expect(evasion()).toBeCloseTo(0.10 * 0.5, 6);
    piloting.sys.level = 3;
    syncCapacity(world, piloting.entity);
    expect(evasion()).toBeCloseTo(0.10 * 0.8, 6);
    // A damaged cockpit flies on its intact bars: level 3 with 2 broken bars = autopilot level 1.
    piloting.sys.damageAmount = 2;
    syncCapacity(world, piloting.entity);
    expect(evasion()).toBe(0);
  });

  it('does not dodge with PILOTING or ENGINES unpowered, even when manned', () => {
    roomOf(world, player, 'PILOTING').sys.currentPower = 0;
    expect(evasion()).toBe(0);
    roomOf(world, player, 'PILOTING').sys.currentPower = 1;
    roomOf(world, player, 'ENGINES').sys.currentPower = 0;
    expect(evasion()).toBe(0);
  });

  it('a crew member walking through the room does not man it', () => {
    const path = world.get(crewNamed(world, 'Ari'), Pathfinding);
    if (path === undefined) throw new Error('crew without pathfinding');
    path.path = [{ x: 0, y: 0 }];
    expect(stationSkill(world, player.entity, 'PILOTING')).toBeNull();
    expect(evasion()).toBe(0);
  });

  it('automated ships fly themselves, but still need PILOTING powered (P1-16)', () => {
    const enemy = spawnTestShip(world, 'auto_scout', 'ENEMY');
    setPower(roomOf(world, enemy, 'ENGINES').sys, 1);
    setPower(roomOf(world, enemy, 'PILOTING').sys, 1);
    new EvasionSystem().update(world);
    expect(enemy.ship.evasion).toBeCloseTo(0.05, 6);
    roomOf(world, enemy, 'PILOTING').sys.currentPower = 0;
    new EvasionSystem().update(world);
    expect(enemy.ship.evasion).toBe(0);
  });

  it('crewed enemy ships start with their pilot at the helm (P1-16)', () => {
    const enemy = spawnTestShip(world, 'rebel_a', 'ENEMY');
    expect(stationSkill(world, enemy.entity, 'PILOTING')).toBe(1);
    new EvasionSystem().update(world);
    expect(enemy.ship.evasion).toBeGreaterThan(0);
  });
});

describe('weapon manning as in the original (P1-15)', () => {
  let world: World;
  let player: ShipRef;
  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    setPower(roomOf(world, player, 'WEAPONS').sys, 2);
  });

  it('every gunner gives a bonus, skill 0 included; the best one counts, they do not stack', () => {
    const weapons = roomOf(world, player, 'WEAPONS').entity;
    const caden   = crewNamed(world, 'Caden'); // gunnery 2, starts in WEAPONS
    const bex     = crewNamed(world, 'Bex');   // gunnery 0
    new ManningSystem().update(world);
    expect(weaponMultipliers(world, player).every((m) => Math.abs(m - 1.20) < 1e-9)).toBe(true);

    placeIn(world, bex, weapons);
    new ManningSystem().update(world);
    expect(weaponMultipliers(world, player).every((m) => Math.abs(m - 1.20) < 1e-9)).toBe(true);

    placeIn(world, caden, roomOf(world, player, 'MEDBAY').entity);
    new ManningSystem().update(world);
    expect(weaponMultipliers(world, player).every((m) => Math.abs(m - 1.10) < 1e-9)).toBe(true);
  });

  it('an unpowered WEAPONS system cannot be manned', () => {
    roomOf(world, player, 'WEAPONS').sys.currentPower = 0;
    new ManningSystem().update(world);
    expect(weaponMultipliers(world, player).every((m) => m === 1)).toBe(true);
  });

  it('enemy crews man their stations too, boarders do not', () => {
    const enemy = spawnTestShip(world, 'mantis_scout', 'ENEMY');
    const enemyWeapons = roomOf(world, enemy, 'WEAPONS');
    setPower(enemyWeapons.sys, 2);
    const krix = crewNamed(world, 'Krix'); // gunnery 0, starts in WEAPONS
    placeIn(world, krix, enemyWeapons.entity);
    new ManningSystem().update(world);
    expect(weaponMultipliers(world, enemy).every((m) => Math.abs(m - 1.10) < 1e-9)).toBe(true);

    // A player boarder standing in the enemy WEAPONS room does not man it.
    for (const crew of ownedBy(world, enemy.entity, [Crew])) world.destroyEntity(crew);
    const caden = crewNamed(world, 'Caden');
    placeIn(world, caden, enemyWeapons.entity);
    const boarder: BoarderComponent = { _type: 'Boarder', homeShip: player.entity };
    world.addComponent(caden, boarder);
    new ManningSystem().update(world);
    expect(weaponMultipliers(world, enemy).every((m) => m === 1)).toBe(true);
  });

  it('the automated reloader stacks with the gunner bonus', () => {
    Time.tick(1100, 1000);
    player.ship.augments.push('automated_reloader');
    new ManningSystem().update(world);
    new AugmentSystem().update(world);
    expect(weaponMultipliers(world, player).every((m) => Math.abs(m - 1.20 * 1.10) < 1e-9)).toBe(true);
  });
});

describe('enemy crew AI fills stations (P1-15)', () => {
  let world: World;
  let enemy: ShipRef;
  const pathOf = (crew: Entity): number => world.get(crew, Pathfinding)?.path.length ?? -1;

  beforeEach(() => {
    world = createTestWorld();
    spawnTestShip(world, 'kestrel_a', 'PLAYER');
    enemy = spawnTestShip(world, 'mantis_scout', 'ENEMY'); // Tkek PILOTING, Krix WEAPONS, Zara ENGINES
  });

  it('crew at a station stay there; others walk to the first free station', () => {
    const krix = crewNamed(world, 'Krix');
    const zara = crewNamed(world, 'Zara');
    new EnemyAISystem().update(world);
    expect(pathOf(krix)).toBe(0);
    expect(pathOf(zara)).toBe(0);

    placeIn(world, zara, roomOf(world, enemy, 'OXYGEN').entity);
    new EnemyAISystem().update(world);
    expect(pathOf(krix)).toBe(0);
    // A real path through the door, ending on the centre tile of ENGINES.
    const engines = world.get(roomOf(world, enemy, 'ENGINES').entity, Room);
    const path    = world.get(zara, Pathfinding)?.path ?? [];
    expect(path.length).toBeGreaterThan(1);
    expect(path[path.length - 1]).toEqual({ x: (engines?.x ?? -1) + 1, y: (engines?.y ?? -1) + 1 });
  });

  it('one crew member leaves a station to repair an empty damaged room', () => {
    roomOf(world, enemy, 'SHIELDS').sys.damageAmount = 1;
    new EnemyAISystem().update(world);
    const moving = ownedBy(world, enemy.entity, [Crew]).filter((c) => pathOf(c) > 0);
    expect(moving).toHaveLength(1);
  });
});
