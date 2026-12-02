import { componentKey } from '../../engine/ComponentKey';
import type { Component } from '../../engine/Component';
import type { Entity } from '../../engine/Entity';

/**
 * Marks a crew member who is currently aboard a ship other than their own
 * (teleported boarding party).
 *
 * `OwnerComponent.shipEntity` keeps meaning "the ship this crew member is standing on",
 * which is what room-based systems (oxygen, damage, repair) need. Allegiance comes from
 * `homeShip`: win/lose checks count a boarder for the home ship's side.
 */
export interface BoarderComponent extends Component {
  readonly _type: 'Boarder';
  /** The ship entity this crew member belongs to and returns to. */
  readonly homeShip: Entity;
}

/** Typed key: `world.get(entity, Boarder)`. */
export const Boarder = componentKey<BoarderComponent>('Boarder');
