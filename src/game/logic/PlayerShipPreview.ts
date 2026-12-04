import { Crew } from '../components/CrewComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { System } from '../components/SystemComponent';
import { hullSpecOf } from '../art/HullStyle';
import { playerWeapons } from './PlayerWeapons';
import { findPlayerShip, ownedBy } from './ShipQueries';
import { TILE_SIZE } from '../constants';
import type { IWorld } from '../../engine/IWorld';
import type { ConfiguredShipSpec, PreviewCrew, PreviewRoom, ShipHoverPreview } from '../art/ConfiguredShip';

/**
 * Reads the player's live ship from the ECS world into a `ConfiguredShipSpec` so Store and
 * Ship Overview draw the exact current ship (rooms, installed systems, weapons, augments, crew).
 */
export function buildLivePlayerShipPreview(
  world: IWorld,
  hover: ShipHoverPreview | null = null,
): ConfiguredShipSpec | null {
  const player = findPlayerShip(world);
  if (player === null) return null;

  const rooms: PreviewRoom[] = [];
  const roomBounds: Array<{ roomId: number; left: number; top: number; right: number; bottom: number }> = [];
  for (const e of ownedBy(world, player.entity, [Room])) {
    const r = world.get(e, Room);
    if (r === undefined) continue;
    const sys = world.get(e, System);
    rooms.push({
      roomId: r.roomId,
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      system: r.system,
      installedSystem: sys?.type,
    });
    const pos = world.get(e, Position);
    if (pos !== undefined) {
      roomBounds.push({
        roomId: r.roomId,
        left: pos.x,
        top: pos.y,
        right: pos.x + r.width * TILE_SIZE,
        bottom: pos.y + r.height * TILE_SIZE,
      });
    }
  }

  const weapons = playerWeapons(world).map(({ weapon }) => weapon.templateId);

  const crew: PreviewCrew[] = [];
  for (const e of ownedBy(world, player.entity, [Crew])) {
    const c = world.get(e, Crew);
    if (c === undefined || c.health <= 0) continue;
    const pos = world.get(e, Position);
    const matched = pos === undefined ? undefined : roomBounds.find((b) =>
      pos.x >= b.left && pos.x < b.right && pos.y >= b.top && pos.y < b.bottom);
    crew.push({ race: c.race, roomId: matched?.roomId ?? rooms[0]?.roomId ?? 0 });
  }

  return {
    spec: hullSpecOf(player.ship.id, 'PLAYER'),
    rooms,
    weapons,
    augments: player.ship.augments,
    crew,
    hover,
  };
}
