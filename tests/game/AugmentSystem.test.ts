import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { crewNamed, frame, loadGameData, placeIn, roomOf, setPower, spawnTestShip } from './ShipFixture.ts';
import { Crew, type CrewComponent } from '../../src/game/components/CrewComponent.ts';
import { Weapon } from '../../src/game/components/WeaponComponent.ts';
import { applyEventReward } from '../../src/game/logic/RewardApplier.ts';
import { ownedBy, type ShipRef } from '../../src/game/logic/ShipQueries.ts';
import { AugmentSystem } from '../../src/game/systems/AugmentSystem.ts';
import type { BoarderComponent } from '../../src/game/components/BoarderComponent.ts';

beforeAll(loadGameData);

describe('augments', () => {
  let world: World;
  let player: ShipRef;
  const crewOf = (name: string): CrewComponent => {
    const c = world.get(crewNamed(world, name), Crew);
    if (c === undefined) throw new Error('no crew');
    return c;
  };

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
  });

  it('automated reloader: +10 % charge rate per copy', () => {
    player.ship.augments.push('automated_reloader', 'automated_reloader');
    frame(0.1);
    new AugmentSystem().update(world);
    const mults = ownedBy(world, player.entity, [Weapon]).map((e) => world.get(e, Weapon)?.chargeRateMultiplier ?? 0);
    expect(mults.every((m) => Math.abs(m - 1.2) < 1e-9)).toBe(true);
  });

  it('med-bot dispersal heals our crew anywhere while the medbay has power, not intruders', () => {
    player.ship.augments.push('engi_medbot_dispersal');
    setPower(roomOf(world, player, 'MEDBAY').sys, 1);
    crewOf('Ari').health = 50;
    const intruder = crewNamed(world, 'Caden');
    placeIn(world, intruder, roomOf(world, player, 'SHIELDS').entity);
    const boarder: BoarderComponent = { _type: 'Boarder', homeShip: player.entity + 1000 };
    world.addComponent(intruder, boarder);
    crewOf('Caden').health = 50;

    for (let i = 0; i < 10; i++) { frame(0.1); new AugmentSystem().update(world); }
    expect(crewOf('Ari').health).toBeCloseTo(51, 6);
    expect(crewOf('Caden').health).toBe(50);

    roomOf(world, player, 'MEDBAY').sys.currentPower = 0;
    for (let i = 0; i < 10; i++) { frame(0.1); new AugmentSystem().update(world); }
    expect(crewOf('Ari').health).toBeCloseTo(51, 6);
  });

  it('scrap recovery arm: +10 % scrap per copy', () => {
    player.ship.augments.push('scrap_recovery_arm');
    player.ship.scrap = 0;
    applyEventReward(world, { scrap: 50 });
    expect(player.ship.scrap).toBe(55);
  });
});
