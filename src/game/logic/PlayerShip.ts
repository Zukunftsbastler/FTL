import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { FactionComponent } from '../components/FactionComponent';
import type { ShipComponent } from '../components/ShipComponent';

/**
 * Returns the player's ship root entity and its ShipComponent, or null if there is none
 * (e.g. in the hangar before the first run).
 */
export function findPlayerShip(world: IWorld): { entity: Entity; ship: ShipComponent } | null {
  for (const entity of world.query(['Ship', 'Faction'])) {
    const faction = world.getComponent<FactionComponent>(entity, 'Faction');
    if (faction?.id !== 'PLAYER') continue;
    const ship = world.getComponent<ShipComponent>(entity, 'Ship');
    if (ship !== undefined) return { entity, ship };
  }
  return null;
}
