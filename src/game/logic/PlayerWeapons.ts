import { System } from '../components/SystemComponent';
import { Weapon, type WeaponComponent } from '../components/WeaponComponent';
import { findPlayerShip, ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** One player weapon; the weapon bar shows them in this order (creation order). */
export interface PlayerWeapon {
  readonly entity: Entity;
  readonly weapon: WeaponComponent;
}

export function playerWeapons(world: IWorld): PlayerWeapon[] {
  const player = findPlayerShip(world);
  if (player === null) return [];
  const result: PlayerWeapon[] = [];
  for (const entity of ownedBy(world, player.entity, [Weapon])) {
    const weapon = world.get(entity, Weapon);
    if (weapon !== undefined) result.push({ entity, weapon });
  }
  return result;
}

/** Power of the player's WEAPONS system not yet claimed by switched-on weapons. */
export function freeWeaponPower(world: IWorld): number {
  const player = findPlayerShip(world);
  if (player === null) return 0;
  let pool = 0;
  for (const entity of ownedBy(world, player.entity, [System])) {
    const sys = world.get(entity, System);
    if (sys?.type === 'WEAPONS') pool = sys.currentPower;
  }
  const used = playerWeapons(world)
    .reduce((sum, { weapon }) => sum + (weapon.userPowered ? weapon.powerRequired : 0), 0);
  return pool - used;
}

/** True if the weapon is off and the WEAPONS system has enough free power to switch it on. */
export function canPowerWeapon(world: IWorld, weapon: WeaponComponent): boolean {
  return !weapon.userPowered && weapon.powerRequired <= freeWeaponPower(world);
}
