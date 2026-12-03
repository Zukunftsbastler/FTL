import type { SystemType } from './SystemType';

/**
 * Scrap price of each system level. `costs[i]` buys level i + 2 (the step from level i + 1);
 * the maximum level is `costs.length + 1`. Main systems go to 8, subsystems and special
 * systems to 3, as in the original's structure (prices are this game's own).
 */
export const SYSTEM_UPGRADE_COSTS: Record<SystemType, readonly number[]> = {
  SHIELDS:       [50, 60, 80, 100, 120, 140, 160],
  ENGINES:       [20, 30, 40, 60, 80, 110, 140],
  WEAPONS:       [40, 50, 60, 80, 100, 120, 150],
  DRONE_CONTROL: [10, 20, 30, 45, 60, 80, 100],
  OXYGEN:        [25, 50],
  MEDBAY:        [35, 45],
  PILOTING:      [20, 50],
  SENSORS:       [40, 80],
  DOORS:         [35, 50],
  CLOAKING:      [30, 60],
  TELEPORTER:    [15, 30],
  HACKING:       [40, 60],
};

/** Reactor power cap. */
export const REACTOR_MAX_POWER = 25;

/** Price of the next reactor bar when the reactor has `totalPower` bars: 30, rising by 5 every 5 bars. */
export function reactorUpgradeCostAt(totalPower: number): number {
  return 30 + 5 * Math.max(0, Math.floor((totalPower - 5) / 5));
}
