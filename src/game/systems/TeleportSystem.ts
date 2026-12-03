import { Boarder, type BoarderComponent } from '../components/BoarderComponent';
import { Crew } from '../components/CrewComponent';
import { Owner } from '../components/OwnerComponent';
import { Pathfinding } from '../components/PathfindingComponent';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { Selectable } from '../components/SelectableComponent';
import { System } from '../components/SystemComponent';
import { Teleporter, type TeleporterComponent } from '../components/TeleporterComponent';
import { systemPower } from '../logic/SystemPower';
import { Time } from '../../engine/Time';
import { crewFaction, ownedBy, findPlayerShip, findEnemyShip } from '../logic/ShipQueries';
import { roomAt, roomTileCentres } from '../logic/ShipRooms';
import type { IInput } from '../../engine/IInput';
import type { IWorld } from '../../engine/IWorld';

/**
 * The player's teleporter, as in the original. Key 'T' (teleporter powered and recharged):
 *   - selected crew standing on the enemy ship (our boarders) come back to the TELEPORTER room;
 *   - otherwise every selected crew member in the TELEPORTER room goes to the enemy room under
 *     the mouse cursor (a random room if the cursor is not over one), each on its own tile.
 *
 * Boarders keep their allegiance in BoarderComponent; `Owner.shipEntity` is the ship they stand
 * on. The teleporter then recharges: 20 / 14 / 9 s at 1 / 2 / 3 power (not while unpowered).
 */
/** Recharge seconds after a teleport, by TELEPORTER power 1–3. */
const TELEPORT_RECHARGE = [20, 14, 9] as const;

export class TeleportSystem {
  constructor(private readonly input: IInput) {}

  update(world: IWorld): void {
    const playerShipEntity = findPlayerShip(world)?.entity;
    if (playerShipEntity === undefined) return;
    const power      = systemPower(world, playerShipEntity, 'TELEPORTER');
    const teleporter = this.teleporterOf(world, playerShipEntity);
    if (teleporter === null) return;
    if (power > 0) teleporter.recharge = Math.max(0, teleporter.recharge - Math.min(Time.deltaTime, 0.1));

    if (!this.input.isKeyJustPressed('KeyT')) return;
    const enemyShipEntity = findEnemyShip(world)?.entity;
    const padRoom         = this.teleporterRoom(world, playerShipEntity);
    if (enemyShipEntity === undefined || padRoom === null || power <= 0 || teleporter.recharge > 0) return;

    const returning = this.selectedCrewOn(world, enemyShipEntity).filter((e) => crewFaction(world, e) === 'PLAYER');
    const sent = returning.length > 0
      ? this.moveCrew(world, returning, padRoom, playerShipEntity)
      : this.moveCrew(world, this.selectedCrewIn(world, playerShipEntity, padRoom),
          this.targetRoom(world, enemyShipEntity), enemyShipEntity);
    if (sent) teleporter.recharge = TELEPORT_RECHARGE[Math.min(power, TELEPORT_RECHARGE.length) - 1];
  }

  /** The ship's teleporter state, created on first use; null if it has no TELEPORTER system. */
  private teleporterOf(world: IWorld, shipEntity: number): TeleporterComponent | null {
    const existing = world.get(shipEntity, Teleporter);
    if (existing !== undefined) return existing;
    if (this.teleporterRoom(world, shipEntity) === null) return null;
    const created: TeleporterComponent = { _type: 'Teleporter', recharge: 0 };
    world.addComponent(shipEntity, created);
    return created;
  }

  private teleporterRoom(world: IWorld, shipEntity: number): number | null {
    return ownedBy(world, shipEntity, [Room, System]).find((e) => world.get(e, System)?.type === 'TELEPORTER') ?? null;
  }

  /** The enemy room under the mouse cursor, else a random one. */
  private targetRoom(world: IWorld, enemyShipEntity: number): number | null {
    const mouse   = this.input.getMousePosition();
    const hovered = roomAt(world, enemyShipEntity, mouse.x, mouse.y);
    if (hovered !== null) return hovered;
    const rooms = ownedBy(world, enemyShipEntity, [Room, Position]);
    return rooms.length > 0 ? rooms[Math.floor(Math.random() * rooms.length)] : null;
  }

  /** Selected crew standing on a ship. */
  private selectedCrewOn(world: IWorld, shipEntity: number): number[] {
    return ownedBy(world, shipEntity, [Crew, Selectable, Position])
      .filter((e) => world.get(e, Selectable)?.isSelected === true);
  }

  /** Our selected crew standing inside a given room of our ship. */
  private selectedCrewIn(world: IWorld, shipEntity: number, roomEntity: number): number[] {
    return this.selectedCrewOn(world, shipEntity).filter((e) => {
      const pos = world.get(e, Position);
      return pos !== undefined && crewFaction(world, e) === 'PLAYER' && roomAt(world, shipEntity, pos.x, pos.y) === roomEntity;
    });
  }

  /**
   * Teleports crew into a room of `shipEntity`, one tile each (sharing tiles only if the room is
   * too small). Arriving on the enemy ship makes them boarders; coming home ends that.
   * Returns true if anyone moved.
   */
  private moveCrew(world: IWorld, crew: number[], roomEntity: number | null, shipEntity: number): boolean {
    if (roomEntity === null || crew.length === 0) return false;
    const tiles = roomTileCentres(world, roomEntity);
    if (tiles.length === 0) return false;
    const home = findPlayerShip(world)?.entity;

    crew.forEach((crewEntity, i) => {
      const pos   = world.get(crewEntity, Position);
      const owner = world.get(crewEntity, Owner);
      if (pos === undefined || owner === undefined) return;
      const tile = tiles[i % tiles.length];
      pos.x = tile.x;
      pos.y = tile.y;
      owner.shipEntity = shipEntity;
      if (shipEntity === home) {
        world.removeComponent(crewEntity, Boarder);
      } else if (home !== undefined) {
        const boarder: BoarderComponent = { _type: 'Boarder', homeShip: home };
        world.addComponent(crewEntity, boarder);
      }
      // The old ship's path is meaningless on the new one.
      const path = world.get(crewEntity, Pathfinding);
      if (path !== undefined) { path.path = []; path.targetX = 0; path.targetY = 0; }
      const selectable = world.get(crewEntity, Selectable);
      if (selectable !== undefined) selectable.isSelected = false;
    });
    return true;
  }
}
