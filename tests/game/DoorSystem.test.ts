import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { TILE_SIZE } from '../../src/game/constants.ts';
import { createTestWorld } from './TestWorld.ts';
import { InputStub } from './InputStub.ts';
import { loadGameData, spawnTestShip } from './ShipFixture.ts';
import { Door, type DoorComponent } from '../../src/game/components/DoorComponent.ts';
import { Position } from '../../src/game/components/PositionComponent.ts';
import { ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import { DoorSystem } from '../../src/game/systems/DoorSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';

beforeAll(loadGameData);

describe('DoorSystem', () => {
  let world: World;
  let player: ShipRef;
  let enemy: ShipRef;
  let input: InputStub;
  const firstInteriorDoor = (ship: ShipRef): { entity: Entity; door: DoorComponent } => {
    for (const entity of ownedBy(world, ship.entity, [Door])) {
      const door = world.get(entity, Door);
      if (door !== undefined && door.roomA !== 'SPACE' && door.roomB !== 'SPACE') return { entity, door };
    }
    throw new Error('no interior door');
  };
  const clickOn = (entity: Entity, door: DoorComponent): void => {
    const pos = world.get(entity, Position);
    if (pos === undefined) throw new Error('door without position');
    const x = door.isVertical ? pos.x : pos.x + TILE_SIZE / 2;
    const y = door.isVertical ? pos.y + TILE_SIZE / 2 : pos.y;
    input.click(x, y, 0);
    new DoorSystem(input).update(world);
  };

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    enemy  = spawnTestShip(world, 'rebel_a', 'ENEMY');
    input  = new InputStub();
  });

  it('a click on one of our doors toggles it and uses up the click', () => {
    const { entity, door } = firstInteriorDoor(player);
    expect(door.isOpen).toBe(true);
    clickOn(entity, door);
    expect(door.isOpen).toBe(false);
    expect(input.isMouseJustPressed(0)).toBe(false); // consumed: crew selection will not see it
  });

  it('enemy doors do not react', () => {
    const { entity, door } = firstInteriorDoor(enemy);
    clickOn(entity, door);
    expect(door.isOpen).toBe(true);
    expect(input.isMouseJustPressed(0)).toBe(true);
  });
});
