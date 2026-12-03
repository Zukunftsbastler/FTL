import { TILE_SIZE } from '../constants';
import { computeSafeZone, computeShipOrigin, computeShipOrigins, shipFootprint, type ShipFootprint } from '../logic/CombatLayout';
import { hullSpecOf } from '../art/HullStyle';
import { Ship } from '../components/ShipComponent';
import { Door } from '../components/DoorComponent';
import { Crew } from '../components/CrewComponent';
import { Faction } from '../components/FactionComponent';
import { Position } from '../components/PositionComponent';
import { Projectile } from '../components/ProjectileComponent';
import { Room, type RoomComponent } from '../components/RoomComponent';
import { ownedBy } from '../logic/ShipQueries';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { FactionComponent } from '../components/FactionComponent';

/** A ship's current origin (tile 0,0 in pixels) and grid size. */
interface ShipMeasure {
  readonly originX: number;
  readonly originY: number;
  /** Grid size and drawn hull around it. */
  readonly footprint: ShipFootprint;
}

/** Component types whose Position sits on a ship's grid and moves with the ship. */
const GRID_BOUND_TYPES = [Room, Door, Crew];

/**
 * Keeps the ships placed in the combat safe zone (logic/CombatLayout.computeShipOrigins).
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

    // Measure every ship; the player ship and the (first) enemy ship are placed as a pair.
    const measured: Array<{ entity: Entity; faction: FactionComponent['id']; m: ShipMeasure }> = [];
    for (const shipEntity of world.query([Ship, Faction])) {
      const faction = world.get(shipEntity, Faction);
      const m = this.measureShip(world, shipEntity, faction?.id ?? 'ENEMY');
      if (faction !== undefined && m !== null) measured.push({ entity: shipEntity, faction: faction.id, m });
    }
    const player = measured.find((s) => s.faction === 'PLAYER');
    const enemy  = measured.find((s) => s.faction !== 'PLAYER');
    const pair   = computeShipOrigins(
      player?.m.footprint ?? null,
      enemy?.m.footprint ?? null,
      safe,
    );

    for (const ship of measured) {
      const target = ship === player ? pair.player
        : ship === enemy ? pair.enemy
        : computeShipOrigin(ship.faction, ship.m.footprint, safe);
      if (target === null) continue;
      const dx = target.x - ship.m.originX;
      const dy = target.y - ship.m.originY;
      if (dx !== 0 || dy !== 0) this.shiftShip(world, ship.entity, dx, dy);
    }
  }

  /** Current origin (tile 0,0 in pixels) and footprint of a ship, from its rooms. */
  private measureShip(world: IWorld, shipEntity: Entity, faction: FactionComponent['id']): ShipMeasure | null {
    let originX = Infinity;
    let originY = Infinity;
    const rooms: RoomComponent[] = [];

    for (const e of ownedBy(world, shipEntity, [Room, Position])) {
      const room = world.get(e, Room);
      const pos  = world.get(e, Position);
      if (room === undefined || pos === undefined) continue;

      originX = Math.min(originX, pos.x - room.x * TILE_SIZE);
      originY = Math.min(originY, pos.y - room.y * TILE_SIZE);
      rooms.push(room);
    }

    if (originX === Infinity) return null;
    const shipId = world.get(shipEntity, Ship)?.id ?? '';
    return { originX, originY, footprint: shipFootprint(rooms, hullSpecOf(shipId, faction)) };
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
