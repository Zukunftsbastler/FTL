import { getRaceStats } from '../logic/CrewStats';
import { Cloak, type CloakComponent } from '../components/CloakComponent';
import { Shield, type ShieldComponent } from '../components/ShieldComponent';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { SystemType } from '../data/SystemType';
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

/**
 * Adds the ship-level state a system needs (shield layers for SHIELDS, cloak timers for
 * CLOAKING) if the ship does not have it yet. Used at spawn and when a system is bought.
 */
export function attachSystemParts(world: IWorld, shipEntity: Entity, type: SystemType): void {
  if (type === 'SHIELDS' && !world.has(shipEntity, Shield)) {
    const shield: ShieldComponent = { _type: 'Shield', currentLayers: 0, maxLayers: 0 };
    world.addComponent(shipEntity, shield);
  }
  if (type === 'CLOAKING' && !world.has(shipEntity, Cloak)) world.addComponent(shipEntity, createCloak());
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
