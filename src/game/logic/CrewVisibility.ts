import { Crew } from '../components/CrewComponent';
import { Faction } from '../components/FactionComponent';
import { Owner } from '../components/OwnerComponent';
import { Position } from '../components/PositionComponent';
import { crewFaction, ownedBy } from './ShipQueries';
import { roomAt } from './ShipRooms';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/**
 * True if a crew member is drawn, as in the original without sensors: our crew wherever they
 * are (boarders included), enemy crew on our ship, and enemy crew in a room where one of our
 * boarders stands. Other enemy crew on their own ship stay hidden.
 */
export function isCrewVisible(world: IWorld, crewEntity: Entity): boolean {
  if (crewFaction(world, crewEntity) === 'PLAYER') return true;
  const standsOn = world.get(crewEntity, Owner)?.shipEntity;
  if (standsOn === undefined) return false;
  if (world.get(standsOn, Faction)?.id === 'PLAYER') return true;
  const room = roomOf(world, crewEntity, standsOn);
  return room !== null && ownedBy(world, standsOn, [Crew, Position])
    .some((e) => crewFaction(world, e) === 'PLAYER' && roomOf(world, e, standsOn) === room);
}

function roomOf(world: IWorld, crewEntity: Entity, shipEntity: Entity): Entity | null {
  const pos = world.get(crewEntity, Position);
  return pos === undefined ? null : roomAt(world, shipEntity, pos.x, pos.y);
}

/** Our crew, wherever they stand (boarders on the enemy ship included). */
export function playerCrew(world: IWorld): Entity[] {
  return world.query([Crew]).filter((e) => crewFaction(world, e) === 'PLAYER');
}
