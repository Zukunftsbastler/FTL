import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { crewNamed, frame, loadGameData, placeIn, roomOf, setPower, spawnTestShip } from './ShipFixture.ts';
import { Crew } from '../../src/game/components/CrewComponent.ts';
import { Room, type RoomComponent } from '../../src/game/components/RoomComponent.ts';
import { damageSystem } from '../../src/game/logic/SystemDamage.ts';
import { RepairSystem } from '../../src/game/systems/RepairSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { BoarderComponent } from '../../src/game/components/BoarderComponent.ts';
import type { ShipRef } from '../../src/game/logic/ShipQueries.ts';

beforeAll(loadGameData);

describe('RepairSystem', () => {
  let world: World;
  let player: ShipRef;
  let repair: RepairSystem;
  let shields: Entity;
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) { frame(0.1); repair.update(world); }
  };
  const roomComp = (e: Entity): RoomComponent => {
    const r = world.get(e, Room);
    if (r === undefined) throw new Error('not a room');
    return r;
  };

  beforeEach(() => {
    world   = createTestWorld();
    player  = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    repair  = new RepairSystem();
    shields = roomOf(world, player, 'SHIELDS').entity;
    setPower(roomOf(world, player, 'SHIELDS').sys, 2);
  });

  it('crew fight fire first, then seal the breach, then repair the system', () => {
    const room = roomComp(shields);
    room.hasFire = true;   room.fireHealth = 0.45;
    room.hasBreach = true; room.breachHealth = 0.45;
    damageSystem(world, shields, 1);
    placeIn(world, crewNamed(world, 'Ari'), shields); // human, repair 0: 1 point/s
    run(0.5);
    expect(room.hasFire).toBe(false);
    expect(room.hasBreach).toBe(true);
    run(0.5);
    expect(room.hasBreach).toBe(false);
    expect(roomOf(world, player, 'SHIELDS').sys.damageAmount).toBe(1);
    run(1.1);
    expect(roomOf(world, player, 'SHIELDS').sys.damageAmount).toBe(0);
    expect(world.get(crewNamed(world, 'Ari'), Crew)?.xp.repair).toBe(1); // 1 XP per repaired point
  });

  it('repair speed grows with skill and race (Engi twice as fast)', () => {
    damageSystem(world, shields, 2);
    placeIn(world, crewNamed(world, 'Bex'), shields); // engi, repair 2: 1 × 2.0 × 2 = 4 points/s
    run(0.5);
    expect(roomOf(world, player, 'SHIELDS').sys.damageAmount).toBeCloseTo(0, 6);
  });

  it('boarders do not repair the ship they attack', () => {
    damageSystem(world, shields, 1);
    const ari = crewNamed(world, 'Ari');
    placeIn(world, ari, shields);
    const boarder: BoarderComponent = { _type: 'Boarder', homeShip: player.entity + 1000 };
    world.addComponent(ari, boarder);
    run(2);
    expect(roomOf(world, player, 'SHIELDS').sys.damageAmount).toBe(1);
  });

  it('the medbay heals 5 HP/s per power bar, unpowered not at all', () => {
    const medbay = roomOf(world, player, 'MEDBAY');
    const ari    = crewNamed(world, 'Ari');
    const crew   = world.get(ari, Crew);
    if (crew === undefined) throw new Error('no crew');
    placeIn(world, ari, medbay.entity);
    crew.health = 50;
    setPower(medbay.sys, 2);
    run(1);
    expect(crew.health).toBeCloseTo(60, 6);
    medbay.sys.currentPower = 0;
    run(1);
    expect(crew.health).toBeCloseTo(60, 6);
  });
});
