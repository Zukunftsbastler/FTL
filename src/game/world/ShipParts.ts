import { getRaceStats } from '../logic/CrewStats';
import type { CloakComponent } from '../components/CloakComponent';
import type { CrewComponent } from '../components/CrewComponent';
import type { CrewTemplate } from '../data/CrewTemplate';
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

/** A crew member at full health; maximum health depends on the race (crew_stats.json). */
export function createCrew(tpl: CrewTemplate): CrewComponent {
  const maxHealth = getRaceStats(tpl.race).maxHealth;
  return {
    _type:     'Crew',
    name:      tpl.name,
    race:      tpl.race,
    crewClass: tpl.crewClass,
    health:    maxHealth,
    maxHealth,
    skills:    { ...tpl.skills },
    xp:        { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
  };
}
