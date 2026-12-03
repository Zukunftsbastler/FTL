import type { SystemType } from '../../data/SystemType';

/** Display name of each system, as rooms show it when it fits. */
export const SYSTEM_NAME: Record<SystemType, string> = {
  SHIELDS: 'SHIELDS', ENGINES: 'ENGINES', WEAPONS: 'WEAPONS', OXYGEN: 'OXYGEN',
  MEDBAY: 'MEDBAY', PILOTING: 'PILOTING', SENSORS: 'SENSORS', DOORS: 'DOORS',
  CLOAKING: 'CLOAKING', TELEPORTER: 'TELEPORTER', DRONE_CONTROL: 'DRONES', HACKING: 'HACKING',
};

/** Short name of each system: power-panel columns and rooms too narrow for the full name. */
export const SYSTEM_ABBREV: Record<SystemType, string> = {
  SHIELDS: 'SHD', ENGINES: 'ENG', WEAPONS: 'WPN', OXYGEN: 'O2',
  MEDBAY: 'MED', PILOTING: 'PLT', SENSORS: 'SNS', DOORS: 'DRS',
  CLOAKING: 'CLK', TELEPORTER: 'TEL', DRONE_CONTROL: 'DRN', HACKING: 'HCK',
};
