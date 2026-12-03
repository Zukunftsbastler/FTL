import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { loadGameData, spawnTestShip } from './ShipFixture.ts';
import { Owner } from '../../src/game/components/OwnerComponent.ts';
import { Weapon, type WeaponComponent } from '../../src/game/components/WeaponComponent.ts';
import { ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import { EnemyAISystem } from '../../src/game/systems/EnemyAISystem.ts';

beforeAll(loadGameData);

describe('enemy weapon targeting', () => {
  let world: World;
  let player: ShipRef;
  let weapon: WeaponComponent;

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    const enemy = spawnTestShip(world, 'rebel_a', 'ENEMY');
    const w = ownedBy(world, enemy.entity, [Weapon]).map((e) => world.get(e, Weapon))[0];
    if (w === undefined) throw new Error('enemy without weapon');
    weapon = w;
  });

  it('only a charged weapon gets a target, and it is a room of the player ship', () => {
    const ai = new EnemyAISystem();
    weapon.charge = 0;
    ai.update(world);
    expect(weapon.targetRoomEntity).toBeUndefined();

    weapon.charge = weapon.maxCharge;
    ai.update(world);
    expect(weapon.isPowered).toBe(true);
    const target = weapon.targetRoomEntity;
    expect(target).toBeDefined();
    if (target !== undefined) expect(world.get(target, Owner)?.shipEntity).toBe(player.entity);
  });

  it('never fires at the same room twice in a row', () => {
    const ai = new EnemyAISystem();
    weapon.charge = weapon.maxCharge;
    let last: number | undefined;
    for (let i = 0; i < 30; i++) {
      weapon.targetRoomEntity = undefined; // fired: CombatSystem clears the target
      ai.update(world);
      expect(weapon.targetRoomEntity).not.toBe(last);
      last = weapon.targetRoomEntity;
    }
  });
});
