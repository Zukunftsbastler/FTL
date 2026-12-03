import { AssetLoader } from '../../utils/AssetLoader';
import { createWeapon } from '../world/ShipParts';
import { playerWeapons } from './PlayerWeapons';
import { findPlayerShip } from './ShipQueries';
import { Run } from '../resources/RunState';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { OwnerComponent } from '../components/OwnerComponent';
import type { WeaponTemplate } from '../data/WeaponTemplate';

/** Weapon slots of the player ship (all current hulls have four). */
export const MAX_WEAPONS = 4;

/** True if the player ship has a free weapon slot. */
export function hasFreeWeaponSlot(world: IWorld): boolean {
  return playerWeapons(world).length < MAX_WEAPONS;
}

/**
 * Moves a weapon from cargo into a free slot (spawns the weapon entity).
 * Returns false if the weapon isn't in cargo, no slot is free or the template is unknown.
 */
export function equipFromCargo(world: IWorld, weaponId: string): boolean {
  const player = findPlayerShip(world);
  if (player === null || !hasFreeWeaponSlot(world)) return false;
  const idx = player.ship.cargoWeapons.indexOf(weaponId);
  if (idx === -1) return false;
  const tpl = AssetLoader.getJSON<WeaponTemplate[]>('weapons')?.find((w) => w.id === weaponId);
  if (tpl === undefined) return false;

  player.ship.cargoWeapons.splice(idx, 1);
  const entity = world.createEntity();
  const owner: OwnerComponent = { _type: 'Owner', shipEntity: player.entity };
  world.addComponent(entity, createWeapon(tpl));
  world.addComponent(entity, owner);
  // Tutorial: the next fight highlights the newly equipped weapon.
  world.resource(Run).tutorialNewlyEquippedWeaponId = weaponId;
  return true;
}

/** Moves an equipped player weapon into cargo. Returns false if it isn't a player weapon. */
export function unequipToCargo(world: IWorld, weaponEntity: Entity): boolean {
  const player = findPlayerShip(world);
  if (player === null) return false;
  const equipped = playerWeapons(world).find((w) => w.entity === weaponEntity);
  if (equipped === undefined) return false;
  player.ship.cargoWeapons.push(equipped.weapon.templateId);
  world.destroyEntity(weaponEntity);
  return true;
}

