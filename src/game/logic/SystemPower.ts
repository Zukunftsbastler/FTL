import { System, type SystemComponent } from '../components/SystemComponent';
import { ownedBy } from './ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/**
 * Effective power of a ship's system (allocated power + Zoltan bonus); 0 if the ship has no
 * such system. Every system scales its effect with this value.
 */
export function systemPower(world: IWorld, shipEntity: Entity, type: SystemComponent['type']): number {
  for (const entity of ownedBy(world, shipEntity, [System])) {
    const sys = world.get(entity, System);
    if (sys?.type === type) return sys.currentPower + sys.zoltanBonus;
  }
  return 0;
}
