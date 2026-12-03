import { TILE_SIZE } from '../constants';
import { Crew } from '../components/CrewComponent';
import { Owner } from '../components/OwnerComponent';
import { Position } from '../components/PositionComponent';
import { Selectable } from '../components/SelectableComponent';
import { crewFaction } from '../logic/ShipQueries';
import { shipOrigin } from '../logic/ShipPaths';
import type { IInput } from '../../engine/IInput';
import type { IWorld } from '../../engine/IWorld';

/**
 * Handles crew selection via left mouse click.
 *
 * Rules:
 *  - Only our crew may be selected (crewFaction: also our boarders on the enemy ship).
 *    ENEMY crew are always deselected.
 *  - On every left-click, derives each crew member's ship pixel origin dynamically
 *    (via OwnerComponent → any owned room) so the grid conversion is correct for
 *    any ship position — fixing the bug where selection coords were hardcoded to
 *    the player ship's spawn position.
 */
export class SelectionSystem {
  private readonly input: IInput;

  constructor(input: IInput) {
    this.input = input;
  }

  update(world: IWorld): void {
    const mouse = this.input.getMousePosition();

    // ── Cursor: pointer when hovering a PLAYER crew member ───────────────────
    for (const entity of world.query([Crew, Selectable, Position, Owner])) {
      if (crewFaction(world, entity) !== 'PLAYER') continue;

      const pos = world.get(entity, Position);
      if (pos === undefined) continue;
      const dx = mouse.x - pos.x;
      const dy = mouse.y - pos.y;
      if (dx * dx + dy * dy <= 14 * 14) {
        this.input.setCursor('pointer');
        break;
      }
    }

    if (!this.input.isMouseJustPressed(0)) return;

    const entities = world.query([Crew, Selectable, Position, Owner]);

    for (const entity of entities) {
      const ownerComp  = world.get(entity, Owner);
      const selectable = world.get(entity, Selectable);
      if (ownerComp === undefined || selectable === undefined) continue;

      if (crewFaction(world, entity) !== 'PLAYER') {
        // Enemy crew can never be selected; our boarders on the enemy ship can.
        selectable.isSelected = false;
        continue;
      }

      // Derive ship pixel origin from any room owned by this crew's parent ship.
      const origin = shipOrigin(world, ownerComp.shipEntity);
      if (origin === null) { selectable.isSelected = false; continue; }

      // Convert click pixel → grid tile using the crew member's own ship origin.
      const clickGridX = Math.floor((mouse.x - origin.x) / TILE_SIZE);
      const clickGridY = Math.floor((mouse.y - origin.y) / TILE_SIZE);

      const pos = world.get(entity, Position);
      if (pos === undefined) { selectable.isSelected = false; continue; }

      const crewGridX = Math.floor((pos.x - origin.x) / TILE_SIZE);
      const crewGridY = Math.floor((pos.y - origin.y) / TILE_SIZE);

      selectable.isSelected = crewGridX === clickGridX && crewGridY === clickGridY;
    }
  }
}
