import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Time } from '../../src/engine/Time.ts';
import { World } from '../../src/engine/World.ts';
import { Projectile } from '../../src/game/components/ProjectileComponent.ts';
import { CombatSystem } from '../../src/game/systems/CombatSystem.ts';
import { AssetLoader } from '../../src/utils/AssetLoader.ts';
import type { Entity } from '../../src/engine/Entity.ts';
import type { FactionComponent } from '../../src/game/components/FactionComponent.ts';
import type { OwnerComponent } from '../../src/game/components/OwnerComponent.ts';
import type { PositionComponent } from '../../src/game/components/PositionComponent.ts';
import type { RoomComponent } from '../../src/game/components/RoomComponent.ts';
import type { ShipComponent } from '../../src/game/components/ShipComponent.ts';
import type { SystemComponent } from '../../src/game/components/SystemComponent.ts';
import type { WeaponComponent } from '../../src/game/components/WeaponComponent.ts';

const WEAPONS = [
  { id: 'burst', name: 'Burst', type: 'LASER', powerCost: 2, cooldown: 1, projectiles: 3, missileCost: 0,
    damage: { hull: 1, system: 1, ion: 0, crew: 15 }, accuracy: 1, neverMisses: false, fireChance: 0, breachChance: 0 },
  { id: 'single', name: 'Single', type: 'LASER', powerCost: 1, cooldown: 1, projectiles: 1, missileCost: 0,
    damage: { hull: 1, system: 1, ion: 0, crew: 15 }, accuracy: 1, neverMisses: false, fireChance: 0, breachChance: 0 },
];

beforeAll(async () => {
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => WEAPONS }));
  await AssetLoader.loadJSON('weapons', 'weapons.json');
  vi.unstubAllGlobals();
});

function spawnShip(world: World, id: FactionComponent['id']): Entity {
  const e = world.createEntity();
  const ship: ShipComponent = {
    _type: 'Ship', id, name: id, maxHull: 10, currentHull: 10, fuel: 0, scrap: 0, missiles: 0,
    droneParts: 0, cargoWeapons: [], evasion: 0, augments: [], ftlCharge: 0,
  };
  const faction: FactionComponent = { _type: 'Faction', id };
  world.addComponent(e, ship);
  world.addComponent(e, faction);
  return e;
}

function spawnRoom(world: World, shipEntity: Entity, x: number, system?: SystemComponent): Entity {
  const e = world.createEntity();
  const room: RoomComponent = {
    _type: 'Room', roomId: 0, x: 0, y: 0, width: 2, height: 2, system: system?.type,
    hasFire: false, fireHealth: 0, hasBreach: false, breachHealth: 0,
  };
  const pos: PositionComponent = { _type: 'Position', x, y: 100 };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity };
  world.addComponent(e, room);
  world.addComponent(e, pos);
  world.addComponent(e, owner);
  if (system !== undefined) world.addComponent(e, system);
  return e;
}

/** Player ship with a powered WEAPONS room and one fully charged weapon aimed at an enemy room. */
function setup(templateId: string): World {
  const world  = new World();
  const player = spawnShip(world, 'PLAYER');
  const enemy  = spawnShip(world, 'ENEMY');
  spawnRoom(world, player, 100, {
    _type: 'System', type: 'WEAPONS', level: 3, maxCapacity: 3, currentPower: 3, roomId: 0,
    damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
  });
  const target = spawnRoom(world, enemy, 800);
  const weaponEntity = world.createEntity();
  const weapon: WeaponComponent = {
    _type: 'Weapon', templateId, charge: 1, maxCharge: 1, powerRequired: 1, userPowered: true,
    isPowered: true, targetRoomEntity: target, chargeRateMultiplier: 1,
  };
  const owner: OwnerComponent = { _type: 'Owner', shipEntity: player };
  world.addComponent(weaponEntity, weapon);
  world.addComponent(weaponEntity, owner);
  return world;
}

describe('CombatSystem volleys', () => {
  it('a weapon fires as many projectiles as its template says', () => {
    Time.tick(1016, 1000);
    const world = setup('burst');
    new CombatSystem().update(world);
    expect(world.query([Projectile])).toHaveLength(3);
  });

  it('single-shot weapons still fire one projectile', () => {
    Time.tick(1016, 1000);
    const world = setup('single');
    new CombatSystem().update(world);
    expect(world.query([Projectile])).toHaveLength(1);
  });
});
