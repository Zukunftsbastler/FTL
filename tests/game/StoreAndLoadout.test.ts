import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { createTestWorld } from './TestWorld.ts';
import { Cloak } from '../../src/game/components/CloakComponent.ts';
import { Shield } from '../../src/game/components/ShieldComponent.ts';
import { System } from '../../src/game/components/SystemComponent.ts';
import { Weapon } from '../../src/game/components/WeaponComponent.ts';
import { playerWeapons } from '../../src/game/logic/PlayerWeapons.ts';
import { MAX_WEAPONS, equipFromCargo, unequipToCargo } from '../../src/game/logic/ShipLoadout.ts';
import { MAX_AUGMENTS, buyStoreItem, purchaseBlock } from '../../src/game/logic/StorePurchase.ts';
import { Run } from '../../src/game/resources/RunState.ts';
import { AssetLoader } from '../../src/utils/AssetLoader.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { RoomComponent } from '../../src/game/components/RoomComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';
import type { StoreItem } from '../../src/game/data/StoreInventory.ts';

const WEAPONS = [
  { id: 'laser', name: 'Laser', type: 'LASER', powerCost: 1, cooldown: 8, projectiles: 1, missileCost: 0,
    damage: { hull: 1, system: 1, ion: 0, crew: 15 }, accuracy: 1, neverMisses: false, fireChance: 0, breachChance: 0 },
];

const AUGMENTS = [
  { id: 'long_ranged_scanners', name: 'Long-Ranged Scanners', description: '', cost: 30, stackable: false, effect: 'REVEAL_ADJACENT' },
  { id: 'weapon_pre_igniter', name: 'Weapon Pre-Igniter', description: '', cost: 120, stackable: false, effect: 'PRE_IGNITE_WEAPONS' },
];

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true, status: 200, json: async () => (url.includes('augments') ? AUGMENTS : WEAPONS),
  }));
  await AssetLoader.loadJSON('weapons', 'weapons.json');
  await AssetLoader.loadJSON('augments', 'augments.json');
  vi.unstubAllGlobals();
});

function spawnPlayer(world: World): { entity: Entity; ship: ShipComponent } {
  const entity = world.createEntity();
  const ship: ShipComponent = {
    _type: 'Ship', id: 'test', name: 'Test', maxHull: 30, currentHull: 25,
    fuel: 5, scrap: 100, missiles: 3, droneParts: 1, cargoWeapons: [], evasion: 0, augments: [],
    ftlCharge: 0,
  };
  const faction: FactionComponent = { _type: 'Faction', id: 'PLAYER' };
  world.addComponent(entity, ship);
  world.addComponent(entity, faction);
  return { entity, ship };
}

function own(world: World, e: Entity, shipEntity: Entity): void {
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, owner);
}

function spawnRoom(world: World, shipEntity: Entity, roomId: number, slot?: SystemComponent['type']): Entity {
  const e = world.createEntity();
  const room: RoomComponent = { _type: 'Room', roomId, x: 0, y: 0, width: 1, height: 1, system: slot,
    hasFire: false, fireHealth: 0, hasBreach: false, breachHealth: 0 };
  world.addComponent(e, room);
  own(world, e, shipEntity);
  return e;
}

function stock(world: World, ...items: StoreItem[]): void {
  world.resource(Run).currentStore = { items };
}

describe('buyStoreItem', () => {
  let world: World;
  let player: { entity: Entity; ship: ShipComponent };
  beforeEach(() => {
    world  = createTestWorld();
    player = spawnPlayer(world);
  });

  it('pays, marks the item sold and adds the resource (hull capped)', () => {
    stock(world,
      { id: 'f', label: '', price: 8, sold: false, category: 'RESOURCE', resourceType: 'fuel', resourceAmount: 3 },
      { id: 'h', label: '', price: 4, sold: false, category: 'RESOURCE', resourceType: 'hull', resourceAmount: 10 },
    );
    expect(buyStoreItem(world, 'f')).toBe(true);
    expect(buyStoreItem(world, 'h')).toBe(true);
    expect(player.ship.scrap).toBe(88);
    expect(player.ship.fuel).toBe(8);
    expect(player.ship.currentHull).toBe(30);
    expect(buyStoreItem(world, 'f')).toBe(false);   // already sold
    expect(player.ship.scrap).toBe(88);
  });

  it('blocks hull repair when hull is already full (FULL_HULL)', () => {
    player.ship.currentHull = player.ship.maxHull;
    stock(world, { id: 'h', label: 'Hull +4', price: 8, sold: false, category: 'RESOURCE', resourceType: 'hull', resourceAmount: 4 });
    const item = world.resource(Run).currentStore!.items[0];
    expect(purchaseBlock(world, item)).toBe('FULL_HULL');
    expect(buyStoreItem(world, 'h')).toBe(false);
    expect(player.ship.scrap).toBe(100);
  });

  it('refuses when scrap is short', () => {
    stock(world, { id: 'w', label: '', price: 101, sold: false, category: 'WEAPON', weaponId: 'laser' });
    expect(buyStoreItem(world, 'w')).toBe(false);
    expect(player.ship.cargoWeapons).toEqual([]);
    expect(player.ship.scrap).toBe(100);
  });

  // P1-23: as in the original, every system has its own room on the ship (a slot), empty until bought.
  it('installs a bought system in its slot room, unpowered, with its cloak state', () => {
    const occupied = spawnRoom(world, player.entity, 0, 'SHIELDS');
    const shields: SystemComponent = { _type: 'System', type: 'SHIELDS', level: 2, maxCapacity: 2, currentPower: 0, roomId: 0, damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0 };
    world.addComponent(occupied, shields);
    const plain = spawnRoom(world, player.entity, 3);
    const slot  = spawnRoom(world, player.entity, 7, 'CLOAKING');
    stock(world, { id: 'c', label: '', price: 50, sold: false, category: 'SYSTEM', systemType: 'CLOAKING' });

    expect(buyStoreItem(world, 'c')).toBe(true);
    expect(world.get(slot, System)).toMatchObject({ type: 'CLOAKING', level: 1, maxCapacity: 1, currentPower: 0, roomId: 7 });
    expect(world.has(plain, System)).toBe(false);
    expect(world.has(player.entity, Cloak)).toBe(true);
  });

  it('a bought shield system brings its shield state', () => {
    const slot = spawnRoom(world, player.entity, 2, 'SHIELDS');
    stock(world, { id: 's', label: '', price: 50, sold: false, category: 'SYSTEM', systemType: 'SHIELDS' });
    expect(buyStoreItem(world, 's')).toBe(true);
    expect(world.get(slot, System)?.type).toBe('SHIELDS');
    expect(world.get(player.entity, Shield)).toMatchObject({ currentLayers: 0, maxLayers: 0 });
  });

  it('does not take scrap for a system the ship has no free room for', () => {
    spawnRoom(world, player.entity, 1); // a plain room is no teleporter slot
    stock(world, { id: 't', label: '', price: 50, sold: false, category: 'SYSTEM', systemType: 'TELEPORTER' });
    const item = world.resource(Run).currentStore?.items[0];
    expect(item !== undefined && purchaseBlock(world, item)).toBe('NO_ROOM');
    expect(buyStoreItem(world, 't')).toBe(false);
    expect(player.ship.scrap).toBe(100);
  });

  it('installs a bought augment and enforces the 3-augment cap and non-stackable uniqueness', () => {
    stock(world,
      { id: 'a1', label: 'Scanners', price: 30, sold: false, category: 'AUGMENT', augmentId: 'long_ranged_scanners' },
      { id: 'a2', label: 'Scanners 2', price: 30, sold: false, category: 'AUGMENT', augmentId: 'long_ranged_scanners' },
      { id: 'a3', label: 'Pre-Igniter', price: 20, sold: false, category: 'AUGMENT', augmentId: 'weapon_pre_igniter' },
    );
    expect(buyStoreItem(world, 'a1')).toBe(true);
    expect(player.ship.augments).toEqual(['long_ranged_scanners']);
    expect(player.ship.scrap).toBe(70);

    // Duplicate non-stackable augment is blocked (FULL_AUGMENTS)
    const dup = world.resource(Run).currentStore?.items[1];
    expect(dup !== undefined && purchaseBlock(world, dup)).toBe('FULL_AUGMENTS');
    expect(buyStoreItem(world, 'a2')).toBe(false);

    // Fill up to MAX_AUGMENTS and verify FULL_AUGMENTS block
    while (player.ship.augments.length < MAX_AUGMENTS) player.ship.augments.push(`filler_${player.ship.augments.length}`);
    const third = world.resource(Run).currentStore?.items[2];
    expect(third !== undefined && purchaseBlock(world, third)).toBe('FULL_AUGMENTS');
    expect(buyStoreItem(world, 'a3')).toBe(false);
  });
});

describe('ship loadout', () => {
  let world: World;
  let player: { entity: Entity; ship: ShipComponent };
  beforeEach(() => {
    world  = createTestWorld();
    player = spawnPlayer(world);
  });

  it('equips from cargo into a free slot and back', () => {
    player.ship.cargoWeapons.push('laser');
    expect(equipFromCargo(world, 'laser')).toBe(true);
    expect(player.ship.cargoWeapons).toEqual([]);
    const [equipped] = playerWeapons(world);
    expect(world.get(equipped.entity, Weapon)).toMatchObject({ templateId: 'laser', powerRequired: 1, maxCharge: 8 });
    expect(world.resource(Run).tutorialNewlyEquippedWeaponId).toBe('laser');

    expect(unequipToCargo(world, equipped.entity)).toBe(true);
    expect(playerWeapons(world)).toHaveLength(0);
    expect(player.ship.cargoWeapons).toEqual(['laser']);
  });

  it('refuses when all slots are taken or the weapon is not in cargo', () => {
    expect(equipFromCargo(world, 'laser')).toBe(false);
    player.ship.cargoWeapons.push(...Array<string>(MAX_WEAPONS + 1).fill('laser'));
    for (let i = 0; i < MAX_WEAPONS; i++) expect(equipFromCargo(world, 'laser')).toBe(true);
    expect(equipFromCargo(world, 'laser')).toBe(false);
    expect(player.ship.cargoWeapons).toEqual(['laser']);
  });
});
