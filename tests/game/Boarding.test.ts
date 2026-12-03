import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { InputStub } from './InputStub.ts';
import { crewNamed, frame, loadGameData, placeIn, roomOf, spawnTestShip, tileCentre } from './ShipFixture.ts';
import { Boarder, type BoarderComponent } from '../../src/game/components/BoarderComponent.ts';
import { Crew } from '../../src/game/components/CrewComponent.ts';
import { Owner } from '../../src/game/components/OwnerComponent.ts';
import { Pathfinding } from '../../src/game/components/PathfindingComponent.ts';
import { Position } from '../../src/game/components/PositionComponent.ts';
import { Room } from '../../src/game/components/RoomComponent.ts';
import { Selectable } from '../../src/game/components/SelectableComponent.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';
import { isCrewVisible, playerCrew } from '../../src/game/logic/CrewVisibility.ts';
import { roomAt } from '../../src/game/logic/ShipRooms.ts';
import { ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import { findSystemSlot } from '../../src/game/logic/StorePurchase.ts';
import { COMBAT_SKILL_BONUS, CrewCombatSystem, MELEE_DPS, SABOTAGE_BARS_PER_SECOND } from '../../src/game/systems/CrewCombatSystem.ts';
import { EnemyAISystem } from '../../src/game/systems/EnemyAISystem.ts';
import { TeleportSystem } from '../../src/game/systems/TeleportSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';

beforeAll(loadGameData);

/** Sends a crew member onto another ship as a boarder (what the teleporter does). */
function board(world: World, crew: Entity, room: Entity, home: ShipRef): void {
  placeIn(world, crew, room);
  const boarder: BoarderComponent = { _type: 'Boarder', homeShip: home.entity };
  world.addComponent(crew, boarder);
}

function crewOf(world: World, ship: ShipRef): Entity[] {
  return ownedBy(world, ship.entity, [Crew]).filter((e) => !world.has(e, Boarder));
}

function health(world: World, crew: Entity): number {
  return world.get(crew, Crew)?.health ?? 0;
}

/** Runs `seconds` of crew combat in 0.1 s frames. */
function fight(world: World, seconds: number, system = new CrewCombatSystem()): void {
  for (let i = 0; i < Math.round(seconds * 10); i++) { frame(0.1); system.update(world); }
}

describe('boarding (P1-26)', () => {
  let world: World;
  let player: ShipRef;
  let enemy: ShipRef;
  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    enemy  = spawnTestShip(world, 'rebel_a', 'ENEMY');
  });

  it('crews of both sides in one room fight; race and combat skill scale the damage', () => {
    const ari   = crewNamed(world, 'Ari');   // Human, combat skill 1
    const caden = crewNamed(world, 'Caden'); // Mantis (combatDamage 1.5), combat skill 2
    const [vance, guard] = crewOf(world, enemy);  // Humans, combat skill 0
    board(world, ari, roomOf(world, enemy, 'SHIELDS').entity, player);
    placeIn(world, vance, roomOf(world, enemy, 'SHIELDS').entity);
    board(world, caden, roomOf(world, enemy, 'ENGINES').entity, player);
    placeIn(world, guard, roomOf(world, enemy, 'ENGINES').entity);
    const before = [ari, caden, vance, guard].map((e) => health(world, e));

    fight(world, 1);
    const lost = [ari, caden, vance, guard].map((e, i) => before[i] - health(world, e));
    expect(lost[0]).toBeCloseTo(MELEE_DPS, 1);                                   // Vance hits Ari
    expect(lost[2]).toBeCloseTo(MELEE_DPS * (1 + COMBAT_SKILL_BONUS), 1);         // Ari hits Vance
    expect(lost[3]).toBeCloseTo(MELEE_DPS * 1.5 * (1 + 2 * COMBAT_SKILL_BONUS), 1); // Caden hits Guard
    fight(world, 2); // one combat XP point per 10 damage dealt
    expect(world.get(ari, Crew)?.xp.combat).toBeGreaterThan(0);
  });

  it('crew in different rooms do not fight', () => {
    const caden    = crewNamed(world, 'Caden');
    const defender = crewOf(world, enemy)[0];
    board(world, caden, roomOf(world, enemy, 'SHIELDS').entity, player);
    placeIn(world, defender, roomOf(world, enemy, 'ENGINES').entity);
    const before = health(world, defender);
    fight(world, 1);
    expect(health(world, defender)).toBe(before);
  });

  it('boarders alone in a system room sabotage it; a defender in the room stops them', () => {
    const caden   = crewNamed(world, 'Caden');
    const shields = roomOf(world, enemy, 'SHIELDS');
    for (const e of crewOf(world, enemy)) placeIn(world, e, roomOf(world, enemy, 'PILOTING').entity);
    board(world, caden, shields.entity, player);

    fight(world, 1 / (SABOTAGE_BARS_PER_SECOND * 1.5) + 0.2);
    expect(shields.sys.damageAmount).toBe(1);

    placeIn(world, crewOf(world, enemy)[0], shields.entity);
    fight(world, 10);
    expect(shields.sys.damageAmount).toBe(1);
  });

  it('our boarders are drawn and listed; enemy crew on their own ship is not', () => {
    const caden = crewNamed(world, 'Caden');
    board(world, caden, roomOf(world, enemy, 'SHIELDS').entity, player);
    const defender = crewOf(world, enemy)[0];
    expect(isCrewVisible(world, caden)).toBe(true);
    expect(isCrewVisible(world, defender)).toBe(false);
    // Our crew see the room they stand in: a defender who walks in becomes visible.
    placeIn(world, defender, roomOf(world, enemy, 'SHIELDS').entity);
    expect(isCrewVisible(world, defender)).toBe(true);
    expect(playerCrew(world)).toContain(caden);
    expect(playerCrew(world)).not.toContain(defender);

    // An enemy boarder on our ship is visible but not ours.
    board(world, defender, roomOf(world, player, 'OXYGEN').entity, enemy);
    expect(isCrewVisible(world, defender)).toBe(true);
    expect(playerCrew(world)).not.toContain(defender);
  });

  it('the enemy sends crew to fight boarders', () => {
    const caden   = crewNamed(world, 'Caden');
    const engines = roomOf(world, enemy, 'ENGINES').entity;
    const r       = world.get(engines, Room);
    board(world, caden, engines, player);
    new EnemyAISystem().update(world);
    const goingThere = crewOf(world, enemy).some((e) => {
      const path = world.get(e, Pathfinding)?.path ?? [];
      const last = path[path.length - 1];
      return r !== undefined && last !== undefined
        && last.x >= r.x && last.x < r.x + r.width && last.y >= r.y && last.y < r.y + r.height;
    });
    expect(goingThere).toBe(true);
  });
});

describe('teleporter (P1-26)', () => {
  let world: World;
  let player: ShipRef;
  let enemy: ShipRef;
  let input: InputStub;
  let teleporterRoom: Entity;

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    enemy  = spawnTestShip(world, 'rebel_a', 'ENEMY');
    input  = new InputStub();
    const slot = findSystemSlot(world, player.entity, 'TELEPORTER');
    if (slot === null) throw new Error('no teleporter slot');
    const room = world.get(slot, Room);
    const sys: SystemComponent = { _type: 'System', type: 'TELEPORTER', level: 1, maxCapacity: 1, currentPower: 1,
      roomId: room?.roomId ?? -1, damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0 };
    world.addComponent(slot, sys);
    teleporterRoom = slot;
  });

  const select = (crew: Entity): void => { const s = world.get(crew, Selectable); if (s !== undefined) s.isSelected = true; };

  it('sends the selected crew in the teleporter room together to the enemy room under the cursor', () => {
    const ari = crewNamed(world, 'Ari'); const caden = crewNamed(world, 'Caden');
    for (const c of [ari, caden]) { placeIn(world, c, teleporterRoom); select(c); }
    const weapons = roomOf(world, enemy, 'WEAPONS').entity;
    const target  = tileCentre(world, weapons);
    input.move(target.x, target.y).press('KeyT'); // hover over the target room, press T
    new TeleportSystem(input).update(world);

    for (const c of [ari, caden]) {
      const pos = world.get(c, Position);
      expect(pos !== undefined && roomAt(world, enemy.entity, pos.x, pos.y)).toBe(weapons);
      expect(world.get(c, Owner)?.shipEntity).toBe(enemy.entity);
      expect(world.has(c, Boarder)).toBe(true);
    }
    const [a, b] = [world.get(ari, Position), world.get(caden, Position)];
    expect(a?.x !== b?.x || a?.y !== b?.y).toBe(true); // separate tiles
  });

  it('brings selected boarders back to the teleporter room once it has recharged', () => {
    const caden = crewNamed(world, 'Caden');
    board(world, caden, roomOf(world, enemy, 'SHIELDS').entity, player);
    select(caden);
    input.press('KeyT');
    new TeleportSystem(input).update(world);

    const pos = world.get(caden, Position);
    expect(pos !== undefined && roomAt(world, player.entity, pos.x, pos.y)).toBe(teleporterRoom);
    expect(world.get(caden, Owner)?.shipEntity).toBe(player.entity);
    expect(world.has(caden, Boarder)).toBe(false);
  });

  it('nothing happens while the teleporter recharges', () => {
    const caden = crewNamed(world, 'Caden');
    placeIn(world, caden, teleporterRoom); select(caden);
    const system = new TeleportSystem(input);
    input.press('KeyT');
    system.update(world);                 // sent; recharge starts
    select(caden);
    system.update(world);                 // wants to come back at once: still recharging
    expect(world.get(caden, Owner)?.shipEntity).toBe(enemy.entity);
  });
});

