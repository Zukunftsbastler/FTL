import { TILE_SIZE } from '../constants';
import { Crew } from '../components/CrewComponent';
import { Owner } from '../components/OwnerComponent';
import { Pathfinding } from '../components/PathfindingComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { Selectable } from '../components/SelectableComponent';
import { System } from '../components/SystemComponent';
import { ownedBy, findPlayerShip, findEnemyShip } from '../logic/ShipQueries';
import type { IInput } from '../../engine/IInput';
import type { IWorld } from '../../engine/IWorld';
import type { BoarderComponent } from '../components/BoarderComponent';

/**
 * Handles crew teleportation from the player TELEPORTER room to a random enemy room.
 *
 * Key binding: 'T' — teleports all currently-selected player crew that are
 * inside the powered TELEPORTER room.
 *
 * After teleportation:
 *   - The crew's PositionComponent is moved to the center of a random enemy room.
 *   - The crew's OwnerComponent.shipEntity is updated to the enemy ship.
 *   - Pathfinding is cleared so they do not attempt to navigate on the old ship.
 *   - The crew is deselected.
 */
export class TeleportSystem {
  constructor(private readonly input: IInput) {}

  update(world: IWorld): void {
    if (!this.input.isKeyJustPressed('KeyT')) return;

    const playerShipEntity = findPlayerShip(world)?.entity;
    const enemyShipEntity  = findEnemyShip(world)?.entity;
    if (playerShipEntity === undefined || enemyShipEntity === undefined) return;

    // TELEPORTER system must exist and be powered.
    if (!this.isTeleporterPowered(world, playerShipEntity)) return;

    // Get the TELEPORTER room bounding box.
    const teleporterBounds = this.getTeleporterBounds(world, playerShipEntity);
    if (teleporterBounds === null) return;

    // One random tile per enemy room as potential landing spots.
    const landingTiles = this.getEnemyLandingTiles(world, enemyShipEntity);
    if (landingTiles.length === 0) return;

    const { left, top, right, bottom } = teleporterBounds;

    // Teleport every selected player crew member standing in the TELEPORTER room.
    for (const crewEntity of world.query([Crew, Selectable, Position, Owner])) {
      const selectable = world.get(crewEntity, Selectable);
      if (selectable?.isSelected !== true) continue;

      const owner = world.get(crewEntity, Owner);
      if (owner?.shipEntity !== playerShipEntity) continue;

      const pos = world.get(crewEntity, Position);
      if (pos === undefined) continue;

      // Crew must be inside the TELEPORTER room.
      if (pos.x < left || pos.x >= right || pos.y < top || pos.y >= bottom) continue;

      // Pick a random landing tile.
      const dest = landingTiles[Math.floor(Math.random() * landingTiles.length)];

      // Move crew to enemy room.
      pos.x = dest.x;
      pos.y = dest.y;

      // Owner = the ship the crew member stands on (room-based systems rely on it).
      // Allegiance is kept in BoarderComponent so win/lose checks still count them as ours.
      owner.shipEntity = enemyShipEntity;
      const boarder: BoarderComponent = { _type: 'Boarder', homeShip: playerShipEntity };
      world.addComponent(crewEntity, boarder);

      // Clear pathfinding — the old ship's layout is no longer valid.
      const pathComp = world.get(crewEntity, Pathfinding);
      if (pathComp !== undefined) {
        pathComp.path    = [];
        pathComp.targetX = 0;
        pathComp.targetY = 0;
      }

      // Deselect so the player doesn't accidentally redirect teleported crew.
      selectable.isSelected = false;
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private isTeleporterPowered(world: IWorld, shipEntity: number): boolean {
    for (const roomEntity of ownedBy(world, shipEntity, [System])) {
      const sys = world.get(roomEntity, System);
      if (sys?.type === 'TELEPORTER' && sys.currentPower > 0) return true;
    }
    return false;
  }

  private getTeleporterBounds(
    world: IWorld,
    shipEntity: number,
  ): { left: number; top: number; right: number; bottom: number } | null {
    for (const roomEntity of ownedBy(world, shipEntity, [Room, Position, System])) {
      const sys = world.get(roomEntity, System);
      if (sys?.type !== 'TELEPORTER') continue;
      const pos  = world.get(roomEntity, Position);
      const room = world.get(roomEntity, Room);
      if (pos === undefined || room === undefined) return null;
      return {
        left:   pos.x,
        top:    pos.y,
        right:  pos.x + room.width  * TILE_SIZE,
        bottom: pos.y + room.height * TILE_SIZE,
      };
    }
    return null;
  }

  private getEnemyLandingTiles(
    world: IWorld,
    enemyShipEntity: number,
  ): Array<{ x: number; y: number }> {
    const result: Array<{ x: number; y: number }> = [];
    for (const roomEntity of ownedBy(world, enemyShipEntity, [Room, Position])) {
      const pos  = world.get(roomEntity, Position);
      const room = world.get(roomEntity, Room);
      if (pos === undefined || room === undefined) continue;
      // Land on the centre of a random tile. The room centre of a 2×2 room is a tile
      // corner, which leaves the crew member between four tiles.
      const tx = Math.floor(Math.random() * room.width);
      const ty = Math.floor(Math.random() * room.height);
      result.push({
        x: pos.x + (tx + 0.5) * TILE_SIZE,
        y: pos.y + (ty + 0.5) * TILE_SIZE,
      });
    }
    return result;
  }
}
