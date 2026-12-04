import { beforeAll, describe, expect, it } from 'vitest';
import { Time } from '../../src/engine/Time.ts';
import { Hacking } from '../../src/game/components/HackingComponent.ts';
import { Shield } from '../../src/game/components/ShieldComponent.ts';
import { System } from '../../src/game/components/SystemComponent.ts';
import { Weapon } from '../../src/game/components/WeaponComponent.ts';
import { ownedBy } from '../../src/game/logic/ShipQueries.ts';
import {
  buyStoreItem, sellAugment, sellCargoWeapon, sellDroneSchematic,
} from '../../src/game/logic/StorePurchase.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import { Settings } from '../../src/game/resources/Settings.ts';
import { CombatSystem } from '../../src/game/systems/CombatSystem.ts';
import { HackingSystem } from '../../src/game/systems/HackingSystem.ts';
import { loadGameData, spawnTestShip } from './ShipFixture.ts';
import { createTestWorld } from './TestWorld.ts';
import type { IInput } from '../../src/engine/IInput.ts';

beforeAll(loadGameData);

function keyInput(pressedKey: string | null): IInput {
  return {
    isKeyDown: (k) => k === pressedKey,
    isKeyJustPressed: (k) => k === pressedKey,
    getMousePosition: () => ({ x: 0, y: 0 }),
    isMouseDown: () => false,
    isMouseJustPressed: () => false,
    consumeMouse: () => {},
    setCursor: () => {},
  };
}

describe('HackingSystem, Store Crew/Drones/Selling, and Autofire toggle', () => {
  it('activates Hacking with KeyH, spends 1 drone part, and drains enemy shields', () => {
    const world  = createTestWorld();
    const player = spawnTestShip(world, 'slug_a', 'PLAYER'); // starts with HACKING Lv 1 & 6 droneParts
    const enemy  = spawnTestShip(world, 'rebel_a', 'ENEMY');

    // Power player HACKING to 1
    const hackRoom = ownedBy(world, player.entity, [System]).find((e) => world.get(e, System)?.type === 'HACKING')!;
    world.get(hackRoom, System)!.currentPower = 1;
    // Give enemy 2 active shield layers
    const enemyShield = world.get(enemy.entity, Shield)!;
    enemyShield.maxLayers = 2;
    enemyShield.currentLayers = 2;

    const dronePartsBefore = player.ship.droneParts;
    const hacking = new HackingSystem(keyInput('KeyH'));
    Time.tick(100, 0);
    hacking.update(world);

    const hackComp = world.get(player.entity, Hacking)!;
    expect(hackComp.isActive).toBe(true);
    expect(hackComp.targetSystem).toBe('SHIELDS');
    expect(player.ship.droneParts).toBe(dronePartsBefore - 1);
    expect(enemyShield.currentLayers).toBeLessThan(2);
  });

  it('buys crew and drone schematics and sells weapons, drones, and augments at 50% scrap', () => {
    const world  = createTestWorld();
    const player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    player.ship.scrap = 300;
    player.ship.cargoWeapons.push('burst_laser_2');
    player.ship.augments.push('long_ranged_scanners');

    world.resource(Run).currentStore = {
      items: [
        { id: 'c1', label: 'Vex (ENGI)', price: 50, sold: false, category: 'CREW', crewRace: 'ENGI', crewName: 'Vex', crewClass: 'ENGINEER' },
        { id: 'd1', label: 'Combat Drone Mark I', price: 70, sold: false, category: 'DRONE', droneId: 'combat_drone_1' },
      ],
    };

    expect(buyStoreItem(world, 'c1')).toBe(true);
    expect(buyStoreItem(world, 'd1')).toBe(true);
    expect(player.ship.droneSchematics).toContain('combat_drone_1');
    expect(player.ship.scrap).toBe(180);

    const wRefund = sellCargoWeapon(world, 0);
    const dRefund = sellDroneSchematic(world, 0);
    const aRefund = sellAugment(world, 0);
    expect(wRefund).toBeGreaterThan(0);
    expect(dRefund).toBeGreaterThan(0);
    expect(aRefund).toBeGreaterThan(0);
    expect(player.ship.cargoWeapons).toHaveLength(0);
    expect(player.ship.droneSchematics).toHaveLength(0);
    expect(player.ship.augments).toHaveLength(0);
    expect(player.ship.scrap).toBe(180 + wRefund + dRefund + aRefund);
  });

  it('clears player weapon target after firing when Autofire is OFF, keeps it when ON', () => {
    const world  = createTestWorld();
    const player = spawnTestShip(world, 'kestrel_a', 'PLAYER');
    const enemy  = spawnTestShip(world, 'rebel_a', 'ENEMY');
    const combat = new CombatSystem();

    const wE = ownedBy(world, player.entity, [Weapon])[0];
    const w  = world.get(wE, Weapon)!;
    const enemyRoom = ownedBy(world, enemy.entity, [System])[0];
    const wSys = ownedBy(world, player.entity, [System]).find((e) => world.get(e, System)?.type === 'WEAPONS')!;
    world.get(wSys, System)!.currentPower = 2;

    // Autofire OFF: target clears after shot
    world.resource(Settings).autofire = false;
    w.userPowered = true;
    w.charge = w.maxCharge;
    w.targetRoomEntity = enemyRoom;
    Time.tick(50, 0);
    combat.update(world);
    expect(w.targetRoomEntity).toBeUndefined();

    // Autofire ON: target stays locked after shot
    world.resource(Settings).autofire = true;
    w.charge = w.maxCharge;
    w.targetRoomEntity = enemyRoom;
    Time.tick(100, 50);
    combat.update(world);
    expect(w.targetRoomEntity).toBe(enemyRoom);
  });
});
