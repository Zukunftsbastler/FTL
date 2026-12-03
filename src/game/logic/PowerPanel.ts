import { System, type SystemComponent } from '../components/SystemComponent';
import { findPlayerShip, ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { SystemType } from '../data/SystemType';

// ── System power panel layout ─────────────────────────────────────────────────
// Shared by the power panel's input system, render layer and tooltips.

/** Left edge of the system power panel — now positioned right of the reactor. */
export const SYSPANEL_X = 68;

/** @deprecated Use canvas.height - BOTTOM_HUD_H + 6 for actual Y. */
export const SYSPANEL_Y0 = 0;

/** Height of each system row (px). */
export const SYSPANEL_ROW_H = 22;

/** Total clickable width of each row (px). */
export const SYSPANEL_W = 185;

/** Pixel offset from the left edge where the name label ends and pips begin. */
export const SYSPANEL_LABEL_W = 86;

/** Width of each power pip square. */
export const SYSPANEL_PIP_W = 9;

/** Height of each power pip square. */
export const SYSPANEL_PIP_H = 9;

/** Gap between consecutive pip squares. */
export const SYSPANEL_PIP_GAP = 2;

/** Width of each system column in the horizontal system panel. */
export const SYSTEM_COL_W = 28;

/**
 * System types that do NOT draw from the reactor power pool (sub-systems).
 * These are omitted from the clickable power panel.
 */
export const SUBSYSTEM_TYPES = new Set<SystemType>(['PILOTING', 'SENSORS', 'DOORS']);

/**
 * Preferred display order for systems in the power panel.
 * Systems not in this list are appended at the end in query order.
 */
const PANEL_ORDER: SystemType[] = [
  'OXYGEN', 'SHIELDS', 'ENGINES', 'WEAPONS', 'MEDBAY',
  'CLOAKING', 'TELEPORTER', 'DRONE_CONTROL', 'HACKING',
];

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
    if (system === undefined || SUBSYSTEM_TYPES.has(system.type)) continue;
    all.push({ entity, system });
  }
  const rank = (t: SystemType): number => {
    const i = PANEL_ORDER.indexOf(t);
    return i === -1 ? PANEL_ORDER.length : i;
  };
  // Array.sort is stable: unlisted types keep their query order.
  return all.sort((a, b) => rank(a.system.type) - rank(b.system.type));
}
