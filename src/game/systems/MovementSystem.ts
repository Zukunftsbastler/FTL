import { Time } from '../../engine/Time';
import { TILE_SIZE } from '../constants';
import { getRaceStats } from '../logic/CrewStats';
import { Crew } from '../components/CrewComponent';
import { Owner } from '../components/OwnerComponent';
import { Pathfinding } from '../components/PathfindingComponent';
import { Position } from '../components/PositionComponent';
import { Selectable } from '../components/SelectableComponent';
import { crewFaction, findEnemyShip, findPlayerShip, ownedBy } from '../logic/ShipQueries';
import { shipOrigin, shipPathfinder, tileAt } from '../logic/ShipPaths';
import type { IInput } from '../../engine/IInput';
import type { IWorld } from '../../engine/IWorld';

/** Base linear movement speed in pixels per second (~2.3 tiles/s at TILE_SIZE=35). */
const CREW_SPEED = 80;

/**
 * Moves crew entities along A*-computed paths, tile by tile.
 *
 * Right-click on a room of either ship: every selected crew member of ours standing on that
 * ship (our crew at home, boarders on the enemy ship) gets an A* path there (logic/ShipPaths;
 * through doors only, as in the original).
 *
 * Per-frame lerp:
 *   - Each crew uses its OWN parent ship's pixel origin to convert waypoints.
 *   - This fixes the bug where enemy crew flew to the player ship's coordinates.
 */
export class MovementSystem {
  private readonly input: IInput;

  constructor(input: IInput) {
    this.input = input;
  }

  update(world: IWorld): void {
    this.handleRightClick(world);
    this.advanceCrewAlongPaths(world);
  }

  // ── Right-click: compute and assign A* path ──────────────────────────────────

  private handleRightClick(world: IWorld): void {
    if (!this.input.isMouseJustPressed(2)) return;
    const mouse = this.input.getMousePosition();

    // The ship whose room was clicked: our own, or the enemy ship our boarders stand on.
    for (const ship of [findPlayerShip(world), findEnemyShip(world)]) {
      if (ship === null) continue;
      const origin     = shipOrigin(world, ship.entity);
      const pathfinder = shipPathfinder(world, ship.entity);
      if (origin === null || pathfinder === null) continue;
      const target = tileAt(origin, mouse.x, mouse.y);
      if (!pathfinder.hasTile(target.x, target.y)) continue;

      for (const entity of ownedBy(world, ship.entity, [Crew, Selectable, Pathfinding, Position])) {
        if (crewFaction(world, entity) !== 'PLAYER') continue;
        if (world.get(entity, Selectable)?.isSelected !== true) continue;
        const pathfinding = world.get(entity, Pathfinding);
        const pos         = world.get(entity, Position);
        if (pathfinding === undefined || pos === undefined) continue;

        const start   = tileAt(origin, pos.x, pos.y);
        const newPath = pathfinder.findPath(start.x, start.y, target.x, target.y);
        // null → unreachable, crew stays put; [] → already there.
        if (newPath === null) continue;
        pathfinding.path    = newPath;
        pathfinding.targetX = target.x;
        pathfinding.targetY = target.y;
      }
      return;
    }
  }

  // ── Per-frame: lerp crew toward next path waypoint ──────────────────────────

  private advanceCrewAlongPaths(world: IWorld): void {
    const dt = Time.deltaTime;
    const entities = world.query([Crew, Pathfinding, Position, Owner]);

    for (const entity of entities) {
      const ownerComp   = world.get(entity, Owner);
      if (ownerComp === undefined) continue;

      const crew        = world.get(entity, Crew);
      const pos         = world.get(entity, Position);
      const pathfinding = world.get(entity, Pathfinding);
      if (pos === undefined || pathfinding === undefined) continue;
      if (pathfinding.path.length === 0) continue; // nothing to do

      // Derive pixel origin from the crew's actual parent ship (fixes enemy crew flying bug).
      const origin = shipOrigin(world, ownerComp.shipEntity);
      if (origin === null) continue;

      // Apply racial movement speed multiplier from crew_stats.json.
      const speedMult = crew !== undefined ? getRaceStats(crew.race).movementSpeed : 1.0;

      // Lerp toward the FIRST remaining waypoint.
      const waypoint = pathfinding.path[0];
      const targetPx = origin.x + waypoint.x * TILE_SIZE + TILE_SIZE / 2;
      const targetPy = origin.y + waypoint.y * TILE_SIZE + TILE_SIZE / 2;

      const dx   = targetPx - pos.x;
      const dy   = targetPy - pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 1) {
        // Arrived — snap to exact tile centre and advance to next waypoint.
        pos.x = targetPx;
        pos.y = targetPy;
        pathfinding.path.shift();
        continue;
      }

      const step = CREW_SPEED * speedMult * dt;
      if (step >= dist) {
        pos.x = targetPx;
        pos.y = targetPy;
        pathfinding.path.shift();
      } else {
        pos.x += (dx / dist) * step;
        pos.y += (dy / dist) * step;
      }
    }
  }
}
