import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { InputStub } from './InputStub.ts';
import { crewNamed, frame, loadGameData, placeIn, roomOf, spawnTestShip, tileCentre } from './ShipFixture.ts';
import { Pathfinding } from '../../src/game/components/PathfindingComponent.ts';
import { Position } from '../../src/game/components/PositionComponent.ts';
import { Selectable } from '../../src/game/components/SelectableComponent.ts';
import { shipPathfinder } from '../../src/game/logic/ShipPaths.ts';
import { MovementSystem } from '../../src/game/systems/MovementSystem.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { BoarderComponent } from '../../src/game/components/BoarderComponent.ts';
import type { ShipRef } from '../../src/game/logic/ShipQueries.ts';

beforeAll(loadGameData);

describe('crew movement (P1-19)', () => {
  let world: World;
  let player: ShipRef;
  let input: InputStub;
  let movement: MovementSystem;
  const select = (crew: Entity, on = true): void => {
    const s = world.get(crew, Selectable);
    if (s !== undefined) s.isSelected = on;
  };
  const rightClick = (x: number, y: number): void => {
    input.click(x, y, 2);
    frame(0.1);
    movement.update(world);
    input.release();
  };
  const pathOf = (crew: Entity): number => world.get(crew, Pathfinding)?.path.length ?? -1;

  beforeEach(() => {
    world    = createTestWorld();
    player   = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    input    = new InputStub();
    movement = new MovementSystem(input);
  });

  it('crew change rooms only through door tiles, never through walls or airlocks', () => {
    const pf = shipPathfinder(world, player.entity);
    if (pf === null) throw new Error('no pathfinder');
    // PILOTING (x 0, 1×2) and SHIELDS (x 1–2) share a wall; the door is in row 0.
    expect(pf.findPath(0, 0, 1, 0)).toEqual([{ x: 1, y: 0 }]);
    expect(pf.findPath(0, 1, 1, 1)).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]);
    expect(pf.findPath(0, 0, -1, 0)).toBeNull(); // the airlock leads into space
  });

  it('a right-click sends the selected crew along the path; others stay', () => {
    const ari = crewNamed(world, 'Ari');
    const bex = crewNamed(world, 'Bex');
    select(ari);
    const target = tileCentre(world, roomOf(world, player, 'SHIELDS').entity);
    rightClick(target.x, target.y);
    expect(pathOf(ari)).toBeGreaterThan(0);
    expect(pathOf(bex)).toBe(0);

    for (let i = 0; i < 30; i++) { frame(0.1); movement.update(world); }
    expect(world.get(ari, Position)).toMatchObject(target);
    expect(pathOf(ari)).toBe(0);
  });

  it('our boarders take orders on the enemy ship; enemy crew never do', () => {
    const enemy  = spawnTestShip(world, 'rebel_a', 'ENEMY');
    const caden  = crewNamed(world, 'Caden');
    placeIn(world, caden, roomOf(world, enemy, 'WEAPONS').entity);
    const boarder: BoarderComponent = { _type: 'Boarder', homeShip: player.entity };
    world.addComponent(caden, boarder);
    select(caden);
    const guard = crewNamed(world, 'Guard');
    select(guard); // even if flagged, enemy crew are not ours to command

    const target = tileCentre(world, roomOf(world, enemy, 'OXYGEN').entity);
    rightClick(target.x, target.y);
    expect(pathOf(caden)).toBeGreaterThan(0);
    expect(pathOf(guard)).toBe(0);
  });
});
