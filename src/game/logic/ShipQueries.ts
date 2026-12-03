import { Faction, type FactionComponent } from '../components/FactionComponent';
import { Boarder } from '../components/BoarderComponent';
import { Owner } from '../components/OwnerComponent';
import { Ship, type ShipComponent } from '../components/ShipComponent';
import type { Entity } from '../../engine/Entity';
import type { AnyComponentKey, IWorld } from '../../engine/IWorld';

/** A ship root entity together with its ShipComponent. */
export interface ShipRef {
  readonly entity: Entity;
  readonly ship: ShipComponent;
}

/** The ship of the given faction, or null if there is none (e.g. no enemy outside combat). */
export function findShip(world: IWorld, faction: FactionComponent['id']): ShipRef | null {
  for (const entity of world.query([Ship, Faction])) {
    if (world.get(entity, Faction)?.id !== faction) continue;
    const ship = world.get(entity, Ship);
    if (ship !== undefined) return { entity, ship };
  }
  return null;
}

/** The player's ship, or null before the first run (hangar). */
export function findPlayerShip(world: IWorld): ShipRef | null {
  return findShip(world, 'PLAYER');
}

/** The current enemy ship, or null outside combat. */
export function findEnemyShip(world: IWorld): ShipRef | null {
  return findShip(world, 'ENEMY');
}

/**
 * Entities that belong to `shipEntity` (Owner.shipEntity) and own all of `keys`.
 * Replaces the "query, get Owner, skip other ships" loop.
 *
 * Owner means "stands on / is part of this ship", so boarders count for the ship they are on.
 */
export function ownedBy(world: IWorld, shipEntity: Entity, keys: readonly AnyComponentKey[]): Entity[] {
  return world.query([...keys, Owner]).filter((e) => world.get(e, Owner)?.shipEntity === shipEntity);
}

/**
 * The side a crew member fights for: their home ship's faction. Boarders stand on the other
 * ship (Owner) but belong to `Boarder.homeShip`.
 */
export function crewFaction(world: IWorld, crewEntity: Entity): FactionComponent['id'] | undefined {
  const home = world.get(crewEntity, Boarder)?.homeShip ?? world.get(crewEntity, Owner)?.shipEntity;
  return home === undefined ? undefined : world.get(home, Faction)?.id;
}
