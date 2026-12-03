import { isSubsystem } from '../../src/game/logic/SystemPower.ts';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestWorld } from './TestWorld.ts';
import { loadGameData, spawnTestShip } from './ShipFixture.ts';
import { Crew } from '../../src/game/components/CrewComponent.ts';
import { Door } from '../../src/game/components/DoorComponent.ts';
import { Reactor } from '../../src/game/components/ReactorComponent.ts';
import { Room } from '../../src/game/components/RoomComponent.ts';
import { System } from '../../src/game/components/SystemComponent.ts';
import { Weapon } from '../../src/game/components/WeaponComponent.ts';
import { ownedBy } from '../../src/game/logic/ShipQueries.ts';

beforeAll(loadGameData);

describe('ship fixture', () => {
  it('spawns the Kestrel with rooms, doors, crew, weapons and powered systems — no DOM needed', () => {
    const world  = createTestWorld();
    const player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    expect(ownedBy(world, player.entity, [Room]).length).toBeGreaterThan(5);
    expect(ownedBy(world, player.entity, [Door]).length).toBeGreaterThan(0);
    expect(ownedBy(world, player.entity, [Crew])).toHaveLength(3);
    expect(ownedBy(world, player.entity, [Weapon])).toHaveLength(2);

    const systems = ownedBy(world, player.entity, [System]).flatMap((e) => world.get(e, System) ?? []);
    const reactor = world.get(player.entity, Reactor);
    // Sub-systems (PILOTING …) run without reactor power.
    const used    = systems.filter((s) => !isSubsystem(s.type)).reduce((sum, s) => sum + s.currentPower, 0);
    expect(reactor !== undefined && reactor.totalPower - reactor.currentPower).toBe(used);
    expect(systems.find((s) => s.type === 'SHIELDS')?.currentPower).toBeGreaterThan(0);
  });

  it('spawns an enemy next to the player', () => {
    const world = createTestWorld();
    const player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    const enemy  = spawnTestShip(world, 'rebel_a', 'ENEMY');
    expect(enemy.entity).not.toBe(player.entity);
    expect(ownedBy(world, enemy.entity, [Crew]).length).toBeGreaterThan(0);
  });
});
