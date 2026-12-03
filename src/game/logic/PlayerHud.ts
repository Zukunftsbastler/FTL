import { computePowerConsole, computeWeaponRack, type PowerConsoleLayout, type WeaponRackLayout } from './CombatHud';
import { playerPanelSystems, playerSubsystems, type PanelSystem } from './PowerPanel';
import { playerWeapons, type PlayerWeapon } from './PlayerWeapons';
import { findPlayerShip } from './ShipQueries';
import { Reactor } from '../components/ReactorComponent';
import type { IWorld } from '../../engine/IWorld';

/** The player's power console: its layout and the systems in its columns. */
export interface PlayerConsole {
  readonly layout: PowerConsoleLayout;
  /** Column i shows systems[i]. */
  readonly systems: readonly PanelSystem[];
  readonly subsystems: readonly PanelSystem[];
}

export function playerConsole(world: IWorld, canvasH: number): PlayerConsole {
  const player   = findPlayerShip(world);
  const reactor  = player !== null ? world.get(player.entity, Reactor) : undefined;
  const systems  = playerPanelSystems(world);
  const subsystems = playerSubsystems(world);
  const layout = computePowerConsole(
    canvasH, reactor?.totalPower ?? 0, systems.map(({ system }) => system.level), subsystems.length,
  );
  return { layout, systems, subsystems };
}

/** The player's weapon rack: its layout and the weapon in each slot. */
export interface PlayerRack {
  readonly layout: WeaponRackLayout;
  /** Slot i holds weapons[i]. */
  readonly weapons: readonly PlayerWeapon[];
}

export function playerRack(world: IWorld, canvasH: number, console: PlayerConsole = playerConsole(world, canvasH)): PlayerRack {
  const weapons = playerWeapons(world);
  const right = console.layout.plate.x + console.layout.plate.w;
  return { layout: computeWeaponRack(right, canvasH, weapons.length), weapons };
}
