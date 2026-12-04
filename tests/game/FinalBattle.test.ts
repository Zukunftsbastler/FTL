import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { loadGameData, spawnTestShip } from './ShipFixture.ts';
import sectorsJson from '../../data/sectors.json';
import { FLAGSHIP_ID, isFinalSector, retreatFlagshipOnMap } from '../../src/game/logic/FinalBattle.ts';
import { startEncounter } from '../../src/game/logic/EncounterSetup.ts';
import { Shield } from '../../src/game/components/ShieldComponent.ts';
import { DroneControlSystem } from '../../src/game/systems/DroneControlSystem.ts';
import type { IInput } from '../../src/engine/IInput.ts';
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

  it('flagship runs 3 phases: Phase 1 & 2 retreat with resupply; Phase 3 destroys the flagship and wins the run', () => {
    const run = world.resource(Run);
    run.starMap = exitNextDoor(bossSector);
    const enemy = spawnTestShip(world, FLAGSHIP_ID, 'ENEMY');
    const victory = new VictorySystem();
    expect(victory.checkCombatEnd(world)).toBeNull();

    // Phase 1 defeat -> VICTORY (retreat), not RUN_WON yet
    enemy.ship.currentHull = 0;
    expect(victory.checkCombatEnd(world)).toBe('VICTORY');
    expect(victory.wasFlagshipPhaseClear()).toBe(true);
    retreatFlagshipOnMap(run);
    expect(run.flagshipPhase).toBe(2);

    // Phase 3 defeat -> RUN_WON
    run.flagshipPhase = 3;
    victory.reset();
    expect(victory.checkCombatEnd(world)).toBe('RUN_WON');
    expect(player.ship.currentHull).toBeGreaterThan(0);
  });

  it('killing the flagship crew in Phase 3 wins the run too', () => {
    world.resource(Run).flagshipPhase = 3;
    spawnTestShip(world, FLAGSHIP_ID, 'ENEMY');
    const victory = new VictorySystem();
    expect(victory.checkCombatEnd(world)).toBeNull(); // sees the crew
    const enemyCrew = world.query([Crew]).filter((e) => crewFaction(world, e) === 'ENEMY');
    expect(enemyCrew.length).toBeGreaterThan(0);
    for (const e of enemyCrew) world.destroyEntity(e);
    expect(victory.checkCombatEnd(world)).toBe('RUN_WON');
  });

  it('Phase 3 Flagship spawns with an 8-point Zoltan Super-Shield and player zoltan_shield gets 5 points', () => {
    const noopInput: IInput = {
      isKeyDown: () => false, isKeyJustPressed: () => false, getMousePosition: () => ({ x: 0, y: 0 }),
      isMouseDown: () => false, isMouseJustPressed: () => false, consumeMouse: () => {}, setCursor: () => {},
    };
    player.ship.augments.push('zoltan_shield');
    world.resource(Run).flagshipPhase = 3;
    startEncounter(world, { victory: new VictorySystem(), drones: new DroneControlSystem(noopInput) }, FLAGSHIP_ID, { width: 1280, height: 720 });
    expect(world.get(player.entity, Shield)?.superShield).toBe(5);
    const boss = world.query([Shield]).find((e) => e !== player.entity)!;
    expect(world.get(boss, Shield)?.superShield).toBe(8);
  });
});
