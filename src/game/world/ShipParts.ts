import type { CloakComponent } from '../components/CloakComponent';
import type { WeaponComponent } from '../components/WeaponComponent';
import type { WeaponTemplate } from '../data/WeaponTemplate';

/** A fresh, unpowered, uncharged weapon built from its template. */
export function createWeapon(tpl: WeaponTemplate): WeaponComponent {
  return {
    _type:                'Weapon',
    templateId:           tpl.id,
    charge:               0,
    maxCharge:            tpl.cooldown,
    powerRequired:        tpl.powerCost,
    userPowered:          false,
    isPowered:            false,
    targetRoomEntity:     undefined,
    chargeRateMultiplier: 1.0,
  };
}

/** Cloak state for a ship with a CLOAKING system: 5 s active, 10 s cooldown. */
export function createCloak(): CloakComponent {
  return {
    _type:         'Cloak',
    isActive:      false,
    durationTimer: 0,
    cooldownTimer: 0,
    maxDuration:   5.0,
    maxCooldown:   10.0,
  };
}
