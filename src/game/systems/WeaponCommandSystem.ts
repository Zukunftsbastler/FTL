import { Weapon } from '../components/WeaponComponent';
import { WeaponPowerRequest } from '../intents/WeaponPowerRequest';
import { WeaponTargetRequest } from '../intents/WeaponTargetRequest';
import { canPowerWeapon } from '../logic/PlayerWeapons';
import type { IWorld } from '../../engine/IWorld';

/**
 * Executes the player's weapon orders: switching weapons on (only if the WEAPONS system has
 * enough free power) or off, and aiming them at a room.
 */
export class WeaponCommandSystem {
  update(world: IWorld): void {
    for (const req of world.read(WeaponPowerRequest)) {
      const weapon = world.get(req.weaponEntity, Weapon);
      if (weapon === undefined) continue;
      if (!req.on)                           weapon.userPowered = false;
      else if (canPowerWeapon(world, weapon)) weapon.userPowered = true;
    }
    for (const req of world.read(WeaponTargetRequest)) {
      const weapon = world.get(req.weaponEntity, Weapon);
      if (weapon !== undefined) weapon.targetRoomEntity = req.roomEntity;
    }
  }
}
