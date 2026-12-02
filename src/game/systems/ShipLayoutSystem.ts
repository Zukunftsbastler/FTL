import { TILE_SIZE } from '../constants';
import { computeSafeZone, computeShipOrigin } from '../logic/CombatLayout';
import { Ship } from '../components/ShipComponent';
import { Door } from '../components/DoorComponent';
import { Crew } from '../components/CrewComponent';
import { Faction } from '../components/FactionComponent';
import { Position } from '../components/PositionComponent';
import { Projectile } from '../components/ProjectileComponent';
import { Room } from '../components/RoomComponent';
import { ownedBy } from '../logic/ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** Component types whose Position sits on a ship's grid and moves with the ship. */
const GRID_BOUND_TYPES = [Room, Door, Crew];

/**
 * Keeps every ship centred in its half of the combat safe zone.
 *
 * Ship entities store absolute pixel positions (rooms, doors, crew). When the canvas size
 * changes, this system moves each ship's grid-bound entities by the difference between the
 * ship's current origin (pixel position of grid tile 0,0) and the origin the layout asks
 * for. Projectiles aimed at a moved ship get the same shift so they still hit their room.
 *
 * Drones are left alone: DroneControlSystem recomputes their positions from the ships
 * every frame. Ship origins are derived from rooms, as everywhere else in the code, so a
 * pass with an unchanged canvas size changes nothing.
 */
export class ShipLayoutSystem {
  update(world: IWorld, canvasW: number, canvasH: number): void {
    const safe = computeSafeZone(canvasW, canvasH);

    for (const shipEntity of world.query([Ship, Faction])) {
      const faction = world.get(shipEntity, Faction);
      if (faction === undefined) continue;

      const current = this.measureShip(world, shipEntity);
      if (current === null) continue;

      const target = computeShipOrigin(faction.id, current.grid, safe);
      const dx = target.x - current.originX;
      const dy = target.y - current.originY;
      if (dx === 0 && dy === 0) continue;

      this.shiftShip(world, shipEntity, dx, dy);
    }
  }

  /** Current origin (tile 0,0 in pixels) and grid size of a ship, from its rooms. */
  private measureShip(
    world: IWorld,
    shipEntity: Entity,
  ): { originX: number; originY: number; grid: { w: number; h: number } } | null {
    let originX = Infinity;
    let originY = Infinity;
    let w = 0;
    let h = 0;

    for (const e of ownedBy(world, shipEntity, [Room, Position])) {
      const room = world.get(e, Room);
      const pos  = world.get(e, Position);
      if (room === undefined || pos === undefined) continue;

      originX = Math.min(originX, pos.x - room.x * TILE_SIZE);
      originY = Math.min(originY, pos.y - room.y * TILE_SIZE);
      w = Math.max(w, room.x + room.width);
      h = Math.max(h, room.y + room.height);
    }

    if (originX === Infinity) return null;
    return { originX, originY, grid: { w, h } };
  }

  private shiftShip(world: IWorld, shipEntity: Entity, dx: number, dy: number): void {
    const movedRooms = new Set<Entity>();

    for (const type of GRID_BOUND_TYPES) {
      for (const e of ownedBy(world, shipEntity, [type, Position])) {
        const pos = world.get(e, Position);
        if (pos === undefined) continue;
        pos.x += dx;
        pos.y += dy;
        if (type === Room) movedRooms.add(e);
      }
    }

    for (const e of world.query([Projectile])) {
      const proj = world.get(e, Projectile);
      if (proj?.targetRoomEntity === undefined || !movedRooms.has(proj.targetRoomEntity)) continue;
      proj.targetX += dx;
      proj.targetY += dy;
    }
  }
}
