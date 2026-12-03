import { isSubsystem } from './SystemPower';
import { System, type SystemComponent } from '../components/SystemComponent';
import { findPlayerShip, ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { SystemType } from '../data/SystemType';

/**
 * Preferred display order for systems in the power panel.
 * Systems not in this list are appended at the end in query order.
 */
const PANEL_ORDER: SystemType[] = [
  'OXYGEN', 'SHIELDS', 'ENGINES', 'WEAPONS', 'MEDBAY',
  'CLOAKING', 'TELEPORTER', 'DRONE_CONTROL', 'HACKING',
];

/** Sub-systems in the console's last columns (no reactor power, no conduit). */
const SUBSYSTEM_ORDER: SystemType[] = ['PILOTING', 'SENSORS', 'DOORS'];

/** One column of the power panel. */
export interface PanelSystem {
  readonly entity: Entity;
  readonly system: SystemComponent;
}

/**
 * The player's power-consuming systems in panel order (sub-systems excluded).
 * Column i of the panel shows entry i.
 */
export function playerPanelSystems(world: IWorld): PanelSystem[] {
  const player = findPlayerShip(world);
  if (player === null) return [];

  const all: PanelSystem[] = [];
  for (const entity of ownedBy(world, player.entity, [System])) {
    const system = world.get(entity, System);
    if (system === undefined || isSubsystem(system.type)) continue; // no reactor power: not in the panel
    all.push({ entity, system });
  }
  const rank = (t: SystemType): number => {
    const i = PANEL_ORDER.indexOf(t);
    return i === -1 ? PANEL_ORDER.length : i;
  };
  // Array.sort is stable: unlisted types keep their query order.
  return all.sort((a, b) => rank(a.system.type) - rank(b.system.type));
}

/** The player's sub-systems (piloting, sensors, doors) in console order. */
export function playerSubsystems(world: IWorld): PanelSystem[] {
  const player = findPlayerShip(world);
  if (player === null) return [];
  const subs: PanelSystem[] = [];
  for (const entity of ownedBy(world, player.entity, [System])) {
    const system = world.get(entity, System);
    if (system !== undefined && isSubsystem(system.type)) subs.push({ entity, system });
  }
  return subs.sort((a, b) => SUBSYSTEM_ORDER.indexOf(a.system.type) - SUBSYSTEM_ORDER.indexOf(b.system.type));
}
