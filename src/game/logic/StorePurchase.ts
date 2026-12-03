import { Room } from '../components/RoomComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
import { createCloak } from '../world/ShipParts';
import { findPlayerShip, ownedBy, type ShipRef } from './ShipQueries';
import { Run } from '../resources/RunState';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { StoreItem } from '../data/StoreInventory';

/** Why an item can't be bought right now; null if it can. */
export type PurchaseBlock = 'SOLD' | 'SCRAP' | 'NO_ROOM' | null;

export function purchaseBlock(world: IWorld, item: StoreItem): PurchaseBlock {
  if (item.sold) return 'SOLD';
  const player = findPlayerShip(world);
  if (player === null || player.ship.scrap < item.price) return 'SCRAP';
  if (item.category === 'SYSTEM' && findEmptyRoom(world, player) === null) return 'NO_ROOM';
  return null;
}

/**
 * Buys an item of the current store: pays, marks it sold and applies it. Resources are
 * added at once, weapons go to cargo, systems are installed in the first empty room.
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
  }
  return true;
}

function installSystem(world: IWorld, player: ShipRef, type: SystemComponent['type']): void {
  const roomEntity = findEmptyRoom(world, player);
  const room       = roomEntity === null ? undefined : world.get(roomEntity, Room);
  if (roomEntity === null || room === undefined) return;
  const sys: SystemComponent = {
    _type: 'System', type, level: 1, maxCapacity: 1, currentPower: 0,
    roomId: room.roomId, damageAmount: 0, zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
  };
  world.addComponent(roomEntity, sys);
  if (type === 'CLOAKING') world.addComponent(player.entity, createCloak());
}

function findEmptyRoom(world: IWorld, player: ShipRef): Entity | null {
  return ownedBy(world, player.entity, [Room]).find((e) => !world.has(e, System)) ?? null;
}
