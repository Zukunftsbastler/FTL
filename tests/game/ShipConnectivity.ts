import type { ShipTemplate } from '../../src/game/data/ShipTemplate';

/** Room ids not reachable from room 0 through interior doors. */
export function unreachableRooms(t: ShipTemplate): number[] {
  const seen = new Set<number>([0]);
  const todo = [0];
  while (todo.length > 0) {
    const r = todo.pop() as number;
    for (const d of t.doors) {
      if (d.roomA === 'SPACE' || d.roomB === 'SPACE') continue;
      const other = d.roomA === r ? d.roomB : d.roomB === r ? d.roomA : null;
      if (other !== null && !seen.has(other)) { seen.add(other); todo.push(other); }
    }
  }
  return t.rooms.map((room) => room.roomId).filter((id) => !seen.has(id));
}
