import { componentKey } from '../../engine/ComponentKey';
import type { Component } from '../../engine/Component';
import type { SystemType } from '../data/SystemType';

/**
 * Stores the grid-space identity and dimensions of a ship room.
 * Pixel coordinates live in the paired PositionComponent.
 * Grid values multiplied by TILE_SIZE give the on-screen rectangle size.
 */
export interface RoomComponent extends Component {
  readonly _type: 'Room';
  /** Unique room ID within the parent ship (matches the JSON blueprint). */
  readonly roomId: number;
  /** Grid X coordinate of the room's top-left corner. */
  readonly x: number;
  /** Grid Y coordinate of the room's top-left corner. */
  readonly y: number;
  /** Room width in grid tiles. */
  readonly width: number;
  /** Room height in grid tiles. */
  readonly height: number;
  /**
   * The system slot of this room (as in the original, each system has its own room), or
   * undefined for a plain room. The system itself is installed only if the room also has a
   * SystemComponent; an empty slot waits for the system to be bought.
   */
  readonly system: SystemType | undefined;
  /** True when the room is on fire; causes periodic crew and system damage. */
  hasFire: boolean;
  /**
   * Remaining "health" of the active fire.  Crew reduce this each frame;
   * when it reaches 0 `hasFire` is set to false.  Meaningless when hasFire === false.
   */
  fireHealth: number;
  /** True when the room has a hull breach; oxygen vents continuously. */
  hasBreach: boolean;
  /**
   * Remaining "health" of the active breach.  Crew reduce this each frame;
   * when it reaches 0 `hasBreach` is set to false.  Meaningless when hasBreach === false.
   */
  breachHealth: number;
}

/** Typed key: `world.get(entity, Room)`. */
export const Room = componentKey<RoomComponent>('Room');
