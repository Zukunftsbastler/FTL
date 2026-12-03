import type { GridCoord } from '../game/data/GridCoord';

// ── Internal A* node ─────────────────────────────────────────────────────────

interface AStarNode {
  readonly x: number;
  readonly y: number;
  g: number;           // cost from start (each tile step = 1)
  readonly h: number;  // Manhattan distance to goal
  f: number;           // g + h
  parent: AStarNode | null;
}

// Cardinal movement offsets: East, West, South, North.
const NEIGHBORS: ReadonlyArray<readonly [number, number]> = [
  [ 1,  0],
  [-1,  0],
  [ 0,  1],
  [ 0, -1],
];

/** A room as the pathfinder sees it (grid tiles). RoomTemplate and RoomComponent fit. */
export interface PathRoom {
  readonly roomId: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * A door at a grid wall position: a vertical door at (x, y) joins tiles (x−1, y) and (x, y),
 * a horizontal one joins (x, y−1) and (x, y). Doors to 'SPACE' are airlocks and never walkable.
 */
export interface PathDoor {
  readonly x: number;
  readonly y: number;
  readonly vertical: boolean;
  readonly roomA: number | 'SPACE';
  readonly roomB: number | 'SPACE';
}

/**
 * A* over one ship's tiles. As in the original:
 *  - tiles of one room are connected to each other;
 *  - crew cross into another room only through a door tile (open or closed: doors open for
 *    their own crew), never through a wall and never through an airlock.
 */
export class Pathfinder {
  private readonly tileToRoom = new Map<string, number>();
  /** "x1,y1|x2,y2" for both directions of every interior door. */
  private readonly doorSteps = new Set<string>();

  constructor(rooms: readonly PathRoom[], doors: readonly PathDoor[]) {
    for (const room of rooms) {
      for (let ty = room.y; ty < room.y + room.height; ty++) {
        for (let tx = room.x; tx < room.x + room.width; tx++) {
          this.tileToRoom.set(`${tx},${ty}`, room.roomId);
        }
      }
    }
    for (const door of doors) {
      if (door.roomA === 'SPACE' || door.roomB === 'SPACE') continue;
      const a = door.vertical ? `${door.x - 1},${door.y}` : `${door.x},${door.y - 1}`;
      const b = `${door.x},${door.y}`;
      this.doorSteps.add(`${a}|${b}`);
      this.doorSteps.add(`${b}|${a}`);
    }
  }

  /** True if the grid tile belongs to one of the ship's rooms. */
  hasTile(x: number, y: number): boolean {
    return this.tileToRoom.has(`${x},${y}`);
  }

  findPath(
    startX: number,
    startY: number,
    targetX: number,
    targetY: number,
  ): GridCoord[] | null {
    // Both endpoints must be inside the ship.
    if (!this.tileToRoom.has(`${startX},${startY}`)) return null;
    if (!this.tileToRoom.has(`${targetX},${targetY}`)) return null;

    if (startX === targetX && startY === targetY) return [];

    const h0 = this.manhattan(startX, startY, targetX, targetY);
    const startNode: AStarNode = { x: startX, y: startY, g: 0, h: h0, f: h0, parent: null };

    const openSet: AStarNode[] = [startNode];
    /** "x,y" keys of nodes that have been fully expanded. */
    const closedSet = new Set<string>();

    while (openSet.length > 0) {
      // Pop the node with the lowest f-score (linear scan — fine for ~15 tiles).
      let bestIdx = 0;
      for (let i = 1; i < openSet.length; i++) {
        if (openSet[i].f < openSet[bestIdx].f) bestIdx = i;
      }
      const current = openSet[bestIdx];
      openSet.splice(bestIdx, 1);

      const currentKey = `${current.x},${current.y}`;
      if (closedSet.has(currentKey)) continue;
      closedSet.add(currentKey);

      if (current.x === targetX && current.y === targetY) {
        return this.reconstructPath(current);
      }

      for (const [dx, dy] of NEIGHBORS) {
        const nx = current.x + dx;
        const ny = current.y + dy;
        const nKey = `${nx},${ny}`;

        if (closedSet.has(nKey)) continue;
        if (!this.isPassable(current.x, current.y, nx, ny)) continue;

        const g = current.g + 1;
        const existing = openSet.find((n) => n.x === nx && n.y === ny);

        if (existing !== undefined) {
          // Relax if we found a cheaper route to this node.
          if (g < existing.g) {
            existing.g = g;
            existing.f = g + existing.h;
            existing.parent = current;
          }
        } else {
          const h = this.manhattan(nx, ny, targetX, targetY);
          openSet.push({ x: nx, y: ny, g, h, f: g + h, parent: current });
        }
      }
    }

    return null; // No path exists.
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  /**
   * Returns true if a crew member can step from (fromX, fromY) into (toX, toY).
   * The destination must be in a room, and if the two tiles are in different rooms
   * a door must connect those rooms.
   */
  private isPassable(fromX: number, fromY: number, toX: number, toY: number): boolean {
    const fromRoom = this.tileToRoom.get(`${fromX},${fromY}`);
    const toRoom   = this.tileToRoom.get(`${toX},${toY}`);
    if (fromRoom === undefined || toRoom === undefined) return false;
    if (fromRoom === toRoom) return true;
    return this.doorSteps.has(`${fromX},${fromY}|${toX},${toY}`);
  }

  private manhattan(ax: number, ay: number, bx: number, by: number): number {
    return Math.abs(ax - bx) + Math.abs(ay - by);
  }

  /** Walks the parent chain and returns the path EXCLUDING the start node. */
  private reconstructPath(node: AStarNode): GridCoord[] {
    const path: GridCoord[] = [];
    let cur: AStarNode | null = node;
    while (cur !== null) {
      path.unshift({ x: cur.x, y: cur.y });
      cur = cur.parent;
    }
    path.shift(); // remove start tile — crew is already there
    return path;
  }
}
