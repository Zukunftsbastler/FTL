import { AssetLoader } from '../../utils/AssetLoader';
import { Crew } from '../components/CrewComponent';
import { Room } from '../components/RoomComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
import { Weapon } from '../components/WeaponComponent';
import type { AugmentTemplate } from '../data/AugmentTemplate';
import type { DroneTemplate } from '../data/DroneTemplate';
import type { WeaponTemplate } from '../data/WeaponTemplate';
import { ShipFactory } from '../world/ShipFactory';
import { attachSystemParts } from '../world/ShipParts';
import { droneBasePrice } from '../world/StoreGenerator';
import { crewFaction, findPlayerShip, ownedBy, type ShipRef } from './ShipQueries';
import { Run } from '../resources/RunState';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { StoreItem } from '../data/StoreInventory';

/** Maximum augments installed simultaneously on one ship (FTL rule). */
export const MAX_AUGMENTS = 3;
/** Maximum player crew aboard one ship (FTL rule). */
export const MAX_CREW = 8;
/** Maximum drone schematics carried in the drone bay. */
export const MAX_DRONE_SCHEMATICS = 3;

/** Why an item can't be bought right now; null if it can. */
export type PurchaseBlock = 'SOLD' | 'SCRAP' | 'FULL_HULL' | 'NO_ROOM' | 'FULL_AUGMENTS' | 'FULL_CREW' | 'FULL_DRONES' | null;

export function purchaseBlock(world: IWorld, item: StoreItem): PurchaseBlock {
  if (item.sold) return 'SOLD';
  const player = findPlayerShip(world);
  if (player === null || player.ship.scrap < item.price) return 'SCRAP';
  if (item.category === 'RESOURCE' && item.resourceType === 'hull' && player.ship.currentHull >= player.ship.maxHull) {
    return 'FULL_HULL';
  }
  if (item.category === 'SYSTEM' && (item.systemType === undefined || findSystemSlot(world, player.entity, item.systemType) === null)) {
    return 'NO_ROOM';
  }
  if (item.category === 'AUGMENT') {
    if (item.augmentId === undefined || player.ship.augments.length >= MAX_AUGMENTS) return 'FULL_AUGMENTS';
    const tpl = AssetLoader.getJSON<AugmentTemplate[]>('augments')?.find((a) => a.id === item.augmentId);
    if (tpl !== undefined && !tpl.stackable && player.ship.augments.includes(item.augmentId)) return 'FULL_AUGMENTS';
  }
  if (item.category === 'CREW') {
    const livingCrew = ownedBy(world, player.entity, [Crew]).filter((e) => crewFaction(world, e) === 'PLAYER').length;
    if (livingCrew >= MAX_CREW) return 'FULL_CREW';
  }
  if (item.category === 'DRONE') {
    const count = player.ship.droneSchematics?.length ?? 0;
    if (item.droneId === undefined || count >= MAX_DRONE_SCHEMATICS) return 'FULL_DRONES';
  }
  return null;
}

/**
 * Buys an item of the current store: pays, marks it sold and applies it.
 * Returns false (and changes nothing) if the item can't be bought.
 */
export function buyStoreItem(world: IWorld, itemId: string): boolean {
  const item   = world.resource(Run).currentStore?.items.find((it) => it.id === itemId);
  const player = findPlayerShip(world);
  if (item === undefined || player === null || purchaseBlock(world, item) !== null) return false;

  const ship = player.ship;
  ship.scrap -= item.price;
  item.sold   = true;

  if (item.category === 'RESOURCE') {
    const amount = item.resourceAmount ?? 1;
    switch (item.resourceType) {
      case 'fuel':       ship.fuel       += amount; break;
      case 'missiles':   ship.missiles   += amount; break;
      case 'droneParts': ship.droneParts += amount; break;
      case 'hull':       ship.currentHull = Math.min(ship.maxHull, ship.currentHull + amount); break;
    }
  } else if (item.category === 'WEAPON' && item.weaponId !== undefined) {
    ship.cargoWeapons.push(item.weaponId);
  } else if (item.category === 'SYSTEM' && item.systemType !== undefined) {
    installSystem(world, player, item.systemType);
  } else if (item.category === 'AUGMENT' && item.augmentId !== undefined) {
    ship.augments.push(item.augmentId);
  } else if (item.category === 'CREW' && item.crewRace !== undefined) {
    ShipFactory.spawnCrewMember(world, {
      name: item.crewName ?? 'Recruit',
      race: item.crewRace,
      crewClass: item.crewClass ?? 'ENGINEER',
      skills: { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
      roomId: 0,
    }, player.entity);
  } else if (item.category === 'DRONE' && item.droneId !== undefined) {
    ship.droneSchematics ??= [];
    ship.droneSchematics.push(item.droneId);
  }
  return true;
}

// ── Selling owned gear (50% scrap refund, classic FTL rule) ───────────────────

export function weaponSellPrice(weaponId: string): number {
  const tpl = AssetLoader.getJSON<WeaponTemplate[]>('weapons')?.find((w) => w.id === weaponId);
  const base = tpl !== undefined ? tpl.powerCost * 40 + 25 : 40;
  return Math.max(10, Math.floor(base * 0.5));
}

export function droneSellPrice(droneId: string): number {
  const tpl = AssetLoader.getJSON<DroneTemplate[]>('drones')?.find((d) => d.id === droneId);
  const base = tpl !== undefined ? droneBasePrice(tpl) : 50;
  return Math.max(10, Math.floor(base * 0.5));
}

export function augmentSellPrice(augmentId: string): number {
  const tpl = AssetLoader.getJSON<AugmentTemplate[]>('augments')?.find((a) => a.id === augmentId);
  return Math.max(15, Math.floor((tpl?.cost ?? 40) * 0.5));
}

/** Sells a cargo weapon at index `idx` for 50% scrap value. */
export function sellCargoWeapon(world: IWorld, idx: number): number {
  const player = findPlayerShip(world);
  if (player === null || idx < 0 || idx >= player.ship.cargoWeapons.length) return 0;
  const [weaponId] = player.ship.cargoWeapons.splice(idx, 1);
  const refund = weaponSellPrice(weaponId);
  player.ship.scrap += refund;
  return refund;
}

/** Sells an equipped weapon entity for 50% scrap value. */
export function sellEquippedWeapon(world: IWorld, weaponEntity: Entity): number {
  const player = findPlayerShip(world);
  if (player === null || !ownedBy(world, player.entity, [Weapon]).includes(weaponEntity)) return 0;
  const weapon = world.get(weaponEntity, Weapon);
  if (weapon === undefined) return 0;
  const refund = weaponSellPrice(weapon.templateId);
  world.destroyEntity(weaponEntity);
  player.ship.scrap += refund;
  return refund;
}

/** Sells a drone schematic at index `idx` for 50% scrap value. */
export function sellDroneSchematic(world: IWorld, idx: number): number {
  const player = findPlayerShip(world);
  const list = player?.ship.droneSchematics;
  if (player === null || list === undefined || idx < 0 || idx >= list.length) return 0;
  const [droneId] = list.splice(idx, 1);
  const refund = droneSellPrice(droneId);
  player.ship.scrap += refund;
  return refund;
}

/** Sells an installed augment at index `idx` for 50% scrap value. */
export function sellAugment(world: IWorld, idx: number): number {
  const player = findPlayerShip(world);
  if (player === null || idx < 0 || idx >= player.ship.augments.length) return 0;
  const [augId] = player.ship.augments.splice(idx, 1);
  const refund = augmentSellPrice(augId);
  player.ship.scrap += refund;
  return refund;
}

/** Installs a bought system in its slot room (SHIELDS starts at Lv 2 for 1 immediate bubble). */
function installSystem(world: IWorld, player: ShipRef, type: SystemComponent['type']): void {
  const roomEntity = findSystemSlot(world, player.entity, type);
  const room       = roomEntity === null ? undefined : world.get(roomEntity, Room);
  if (roomEntity === null || room === undefined) return;
  const startLevel = type === 'SHIELDS' ? 2 : 1;
  const sys: SystemComponent = {
    _type: 'System', type, level: startLevel, maxCapacity: startLevel, currentPower: 0,
    roomId: room.roomId, damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
  };
  world.addComponent(roomEntity, sys);
  attachSystemParts(world, player.entity, type);
}

/**
 * The ship's empty room reserved for a system (as in the original, every system has its own
 * room, `Room.system`, empty until the system is bought), or null if there is none.
 */
export function findSystemSlot(world: IWorld, shipEntity: Entity, type: SystemComponent['type']): Entity | null {
  return ownedBy(world, shipEntity, [Room])
    .find((e) => world.get(e, Room)?.system === type && !world.has(e, System)) ?? null;
}
