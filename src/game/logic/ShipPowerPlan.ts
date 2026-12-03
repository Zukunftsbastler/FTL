import { Reactor } from '../components/ReactorComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
import { allocatePower, type ReactorState } from './PowerMath';
import { ownedBy } from './ShipQueries';
import { isSubsystem } from './SystemPower';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** Order in which free reactor power fills systems (at spawn, and for enemy ships every frame). */
export const POWER_PRIORITY: readonly SystemComponent['type'][] = [
  'OXYGEN', 'SHIELDS', 'WEAPONS', 'ENGINES', 'MEDBAY',
  'CLOAKING', 'DRONE_CONTROL', 'TELEPORTER', 'HACKING',
];

function rank(type: SystemComponent['type']): number {
  const i = POWER_PRIORITY.indexOf(type);
  return i === -1 ? POWER_PRIORITY.length : i;
}

/**
 * Puts free reactor power into systems, highest priority first, each up to its capacity.
 * Sub-systems are skipped: they need no reactor power.
 */
export function fillByPriority(reactor: ReactorState, systems: readonly SystemComponent[]): void {
  const order = systems.filter((s) => !isSubsystem(s.type)).sort((a, b) => rank(a.type) - rank(b.type));
  for (const sys of order) {
    while (allocatePower(reactor, sys)) { /* fill this system before the next one */ }
  }
}

/**
 * Re-powers a ship's systems from its free reactor power. The enemy AI calls this every frame,
 * so bars repaired, freed from ion or returned after a storm go straight back into use.
 */
export function repowerShip(world: IWorld, shipEntity: Entity): void {
  const reactor = world.get(shipEntity, Reactor);
  if (reactor === undefined || reactor.currentPower <= 0) return;
  const systems = ownedBy(world, shipEntity, [System]).flatMap((e) => world.get(e, System) ?? []);
  fillByPriority(reactor, systems);
}
