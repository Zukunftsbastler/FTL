import { Room } from '../components/RoomComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
import { attachSystemParts } from '../world/ShipParts';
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
  if (item.category === 'SYSTEM' && (item.systemType === undefined || findSystemSlot(world, player.entity, item.systemType) === null)) {
    return 'NO_ROOM';
  }
  return null;
}

/**
 * Buys an item of the current store: pays, marks it sold and applies it. Resources are
 * added at once, weapons go to cargo, systems are installed in their slot room.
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

/** Installs a bought system in its slot room: level 1, unpowered, with its ship-level state. */
function installSystem(world: IWorld, player: ShipRef, type: SystemComponent['type']): void {
  const roomEntity = findSystemSlot(world, player.entity, type);
  const room       = roomEntity === null ? undefined : world.get(roomEntity, Room);
  if (roomEntity === null || room === undefined) return;
  const sys: SystemComponent = {
    _type: 'System', type, level: 1, maxCapacity: 1, currentPower: 0,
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
