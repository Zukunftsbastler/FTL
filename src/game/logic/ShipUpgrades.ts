import { syncCapacity } from './SystemDamage';
import { Reactor, type ReactorComponent } from '../components/ReactorComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
import { REACTOR_MAX_POWER, SYSTEM_UPGRADE_COSTS, reactorUpgradeCostAt } from '../data/SystemUpgrades';
import { Run } from '../resources/RunState';
import { findPlayerShip, ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** Scrap price of the system's next level; null at maximum level. */
export function systemUpgradeCost(sys: SystemComponent): number | null {
  return SYSTEM_UPGRADE_COSTS[sys.type][sys.level - 1] ?? null;
}

/** Scrap price of the next reactor bar; null at the cap. */
export function reactorUpgradeCost(reactor: ReactorComponent): number | null {
  return reactor.totalPower >= REACTOR_MAX_POWER ? null : reactorUpgradeCostAt(reactor.totalPower);
}

/**
 * Buys one level of a player system: one more bar of capacity, but no extra power — the
 * reactor is upgraded separately. Damage bars stay damaged. Returns false if it isn't a player
 * system, is at maximum level or the player can't pay.
 */
export function upgradeSystem(world: IWorld, systemEntity: Entity): boolean {
  const player = findPlayerShip(world);
  if (player === null || !ownedBy(world, player.entity, [System]).includes(systemEntity)) return false;
  const sys  = world.get(systemEntity, System);
  const cost = sys === undefined ? null : systemUpgradeCost(sys);
  if (sys === undefined || cost === null || player.ship.scrap < cost) return false;
  player.ship.scrap -= cost;
  sys.level += 1;
  syncCapacity(world, systemEntity);
  world.resource(Run).stats.upgradesBought += 1;
  return true;
}

/** Buys one reactor bar (added as free power). Returns false at the cap or without enough scrap. */
export function upgradeReactor(world: IWorld): boolean {
  const player  = findPlayerShip(world);
  const reactor = player === null ? undefined : world.get(player.entity, Reactor);
  const cost    = reactor === undefined ? null : reactorUpgradeCost(reactor);
  if (player === null || reactor === undefined || cost === null || player.ship.scrap < cost) return false;
  player.ship.scrap    -= cost;
  reactor.totalPower   += 1;
  reactor.currentPower += 1;
  world.resource(Run).stats.upgradesBought += 1;
  return true;
}
