import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { loadGameData, spawnTestShip } from './ShipFixture.ts';
import sectorsJson from '../../data/sectors.json';
import { FLAGSHIP_ID, isFinalSector } from '../../src/game/logic/FinalBattle.ts';
import { generateStarMap } from '../../src/game/logic/StarMapGenerator.ts';
import { jumpTo } from '../../src/game/logic/StarMapNavigation.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import { Crew } from '../../src/game/components/CrewComponent.ts';
import { crewFaction } from '../../src/game/logic/ShipQueries.ts';
import { VictorySystem } from '../../src/game/systems/VictorySystem.ts';
import type { SectorTemplate } from '../../src/game/data/SectorTemplate.ts';
import type { StarMap } from '../../src/game/data/StarMap.ts';
import type { ShipRef } from '../../src/game/logic/ShipQueries.ts';

const sectors: SectorTemplate[] = sectorsJson as SectorTemplate[];
const bossSector = sectors.find((s) => s.type === 'BOSS');
const normalSector = sectors.find((s) => s.type !== 'BOSS');

beforeAll(loadGameData);

/** A two-beacon map: START (visited) next to the EXIT. */
function exitNextDoor(sector: SectorTemplate | undefined): StarMap {
  if (sector === undefined) throw new Error('sector missing in sectors.json');
  return {
    sector, currentNodeId: 0, rebelFleetX: -250,
    nodes: [
      { id: 0, x: 0,   y: 0, label: 'START', isExit: false, hazard: null, visibility: 'VISITED', nodeType: 'EVENT' },
      { id: 1, x: 100, y: 0, label: 'EXIT',  isExit: true,  hazard: null, visibility: 'VISIBLE', nodeType: 'EVENT' },
    ],
    edges: [[0, 1]],
  };
}

/** P1-22: the last sector ends in a fight against the flagship; destroying it wins the run. */
describe('final battle (P1-22)', () => {
  let world: World;
  let player: ShipRef;
  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
  });

  it('only the boss sector is the final sector; its exit beacon is labelled for the flagship', () => {
    expect(isFinalSector(exitNextDoor(bossSector))).toBe(true);
    expect(isFinalSector(exitNextDoor(normalSector))).toBe(false);
    const map = generateStarMap(bossSector ?? null, 1440, 900);
    expect(map.nodes.find((n) => n.isExit)).toMatchObject({ label: 'FLAGSHIP', nodeType: 'COMBAT' });
  });

  it('the exit of a normal sector leads to the next sector', () => {
    world.resource(Run).starMap = exitNextDoor(normalSector);
    expect(jumpTo(world, 1)).toEqual({ kind: 'EXIT' });
  });

  it('the exit of the final sector starts the fight against the flagship', () => {
    world.resource(Run).starMap = exitNextDoor(bossSector);
    expect(jumpTo(world, 1)).toEqual({ kind: 'COMBAT', shipId: FLAGSHIP_ID });
  });

  it('destroying the flagship wins the run; other ships give the usual reward', () => {
    const enemy   = spawnTestShip(world, FLAGSHIP_ID, 'ENEMY');
    const victory = new VictorySystem();
    expect(victory.checkCombatEnd(world)).toBeNull();
    enemy.ship.currentHull = 0;
    expect(victory.checkCombatEnd(world)).toBe('RUN_WON');
    expect(player.ship.currentHull).toBeGreaterThan(0);
  });

  it('killing the flagship crew wins the run too', () => {
    spawnTestShip(world, FLAGSHIP_ID, 'ENEMY');
    const victory = new VictorySystem();
    expect(victory.checkCombatEnd(world)).toBeNull(); // sees the crew
    const enemyCrew = world.query([Crew]).filter((e) => crewFaction(world, e) === 'ENEMY');
    expect(enemyCrew.length).toBeGreaterThan(0);
    for (const e of enemyCrew) world.destroyEntity(e);
    expect(victory.checkCombatEnd(world)).toBe('RUN_WON');
  });
});
