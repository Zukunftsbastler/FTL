import { Reactor } from '../components/ReactorComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
import { deallocatePower } from './PowerMath';
import { ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/**
 * Systems that lose power first when a storm takes reactor bars: the reverse of the order in
 * which ships power up (ShipFactory), so life support and shields keep power longest.
 */
const POWER_LOSS_ORDER: readonly SystemComponent['type'][] = [
  'TELEPORTER', 'HACKING', 'DRONE_CONTROL', 'CLOAKING', 'MEDBAY',
  'WEAPONS', 'ENGINES', 'SHIELDS', 'OXYGEN', // sub-systems hold no reactor power
];

/**
 * As in the original, an ion storm halves a ship's reactor (rounded down) for as long as the
 * ship is at the storm beacon. Locks bars while `active`, taking power from systems when not
 * enough is free, and gives the bars back as free power once the storm is over. Idempotent:
 * call it every frame (HazardSystem) and after every jump (StarMapNavigation).
 */
export function applyIonStorm(world: IWorld, shipEntity: Entity, active: boolean): void {
  const reactor = world.get(shipEntity, Reactor);
  if (reactor === undefined) return;
  const target = active ? Math.floor(reactor.totalPower / 2) : 0;

  while (reactor.stormLocked > target) {
    reactor.stormLocked  -= 1;
    reactor.currentPower += 1;
  }
  while (reactor.stormLocked < target) {
    if (reactor.currentPower <= 0 && !freeOneBar(world, shipEntity)) return;
    reactor.currentPower -= 1;
    reactor.stormLocked  += 1;
  }
}

/** Takes one bar from the first powered system in POWER_LOSS_ORDER back to the reactor. */
function freeOneBar(world: IWorld, shipEntity: Entity): boolean {
  const reactor = world.get(shipEntity, Reactor);
  if (reactor === undefined) return false;
  for (const type of POWER_LOSS_ORDER) {
    for (const entity of ownedBy(world, shipEntity, [System])) {
      const sys = world.get(entity, System);
      if (sys?.type === type && deallocatePower(reactor, sys)) return true;
    }
  }
  return false;
}
