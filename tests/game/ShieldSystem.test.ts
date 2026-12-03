import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { frame, loadGameData, roomOf, setPower, spawnTestShip } from './ShipFixture.ts';
import { Shield, type ShieldComponent } from '../../src/game/components/ShieldComponent.ts';
import { ShieldSystem } from '../../src/game/systems/ShieldSystem.ts';
import type { ShipRef } from '../../src/game/logic/ShipQueries.ts';

beforeAll(loadGameData);

describe('ShieldSystem', () => {
  let world: World;
  let player: ShipRef;
  let shield: ShieldComponent;
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) { frame(0.1); new ShieldSystem().update(world); }
  };

  beforeEach(() => {
    world  = createTestWorld();
    player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    const s = world.get(player.entity, Shield);
    if (s === undefined) throw new Error('ship without shield component');
    shield = s;
    shield.currentLayers = 0;
  });

  it('one layer per two bars, recharging one layer every 2 s', () => {
    setPower(roomOf(world, player, 'SHIELDS').sys, 4);
    run(0.1);
    expect(shield.maxLayers).toBe(2);
    run(1.9);
    expect(shield.currentLayers).toBeCloseTo(1, 6);
    run(4);
    expect(shield.currentLayers).toBe(2);
  });

  it('removing power drops layers at once and stops the recharge', () => {
    const sys = roomOf(world, player, 'SHIELDS').sys;
    setPower(sys, 4);
    shield.currentLayers = 2;
    sys.currentPower = 1;
    run(3);
    expect(shield.maxLayers).toBe(0);
    expect(shield.currentLayers).toBe(0);
  });

  it('a Zoltan bar counts towards the layers', () => {
    const sys = roomOf(world, player, 'SHIELDS').sys;
    setPower(sys, 2);
    sys.currentPower = 1;
    sys.zoltanBonus  = 1;
    run(0.1);
    expect(shield.maxLayers).toBe(1);
  });
});
