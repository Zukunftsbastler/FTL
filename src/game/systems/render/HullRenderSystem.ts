import { TILE_SIZE } from '../../constants';
import { HULL_PAD } from '../../world/ShipGenerator';
import { fillHullSilhouette } from '../../world/HullSilhouette';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { FactionComponent } from '../../components/FactionComponent';
import type { OwnerComponent } from '../../components/OwnerComponent';
import type { PositionComponent } from '../../components/PositionComponent';
import type { RoomComponent } from '../../components/RoomComponent';
import type { ShipComponent } from '../../components/ShipComponent';

/**
 * Ship hulls and the dark "cutaway" room floors.
 * Order: black silhouette undercoat → hull sprite → black room footprints → cutaway floor.
 */
export class HullRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    this.drawHulls(world);
    this.drawCutaway(world);
  }

  private drawHulls(world: IWorld): void {
    const ctx = this.renderer.getContext();

    for (const shipEntity of world.query(['Ship', 'Faction'])) {
      const ship    = world.getComponent<ShipComponent>(shipEntity, 'Ship');
      const faction = world.getComponent<FactionComponent>(shipEntity, 'Faction');
      if (ship?.hullSprite === undefined || faction === undefined) continue;

      const rooms = this.roomRects(world, shipEntity);
      if (rooms.length === 0) continue;
      const minX = Math.min(...rooms.map((r) => r.x));
      const minY = Math.min(...rooms.map((r) => r.y));
      const maxX = Math.max(...rooms.map((r) => r.x + r.w));
      const maxY = Math.max(...rooms.map((r) => r.y + r.h));

      // The hull sprite has semi-transparent edges; a solid black silhouette underneath
      // keeps the background planet from bleeding through.
      ctx.fillStyle = '#000000';
      fillHullSilhouette(ctx, faction.id, minX, minY, maxX, maxY);

      ctx.drawImage(ship.hullSprite, minX - HULL_PAD, minY - HULL_PAD);

      // Solid black room footprints so the semi-transparent cutaway never shows the background.
      for (const r of rooms) ctx.fillRect(r.x, r.y, r.w, r.h);
    }
  }

  /** Nearly-black room floors with a subtle border — the "sliced-open roof" look. */
  private drawCutaway(world: IWorld): void {
    const ctx = this.renderer.getContext();
    for (const entity of world.query(['Room', 'Position'])) {
      const pos  = world.getComponent<PositionComponent>(entity, 'Position');
      const room = world.getComponent<RoomComponent>(entity, 'Room');
      if (pos === undefined || room === undefined) continue;

      const pw = room.width  * TILE_SIZE;
      const ph = room.height * TILE_SIZE;
      ctx.fillStyle = 'rgba(5, 6, 16, 0.92)';
      ctx.fillRect(pos.x, pos.y, pw, ph);
      ctx.strokeStyle = '#1e1f2c';
      ctx.lineWidth   = 2;
      ctx.strokeRect(pos.x + 0.5, pos.y + 0.5, pw - 1, ph - 1);
    }
  }

  private roomRects(world: IWorld, shipEntity: Entity): Array<{ x: number; y: number; w: number; h: number }> {
    const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (const re of world.query(['Room', 'Position', 'Owner'])) {
      if (world.getComponent<OwnerComponent>(re, 'Owner')?.shipEntity !== shipEntity) continue;
      const pos  = world.getComponent<PositionComponent>(re, 'Position');
      const room = world.getComponent<RoomComponent>(re, 'Room');
      if (pos === undefined || room === undefined) continue;
      rects.push({ x: pos.x, y: pos.y, w: room.width * TILE_SIZE, h: room.height * TILE_SIZE });
    }
    return rects;
  }
}
