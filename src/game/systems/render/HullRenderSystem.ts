import { TILE_SIZE } from '../../constants';
import { HULL_PAD, ShipGenerator } from '../../world/ShipGenerator';
import { fillHullSilhouette } from '../../world/HullSilhouette';
import { Faction } from '../../components/FactionComponent';
import { Position } from '../../components/PositionComponent';
import { Room } from '../../components/RoomComponent';
import { Ship, type ShipComponent } from '../../components/ShipComponent';
import { ownedBy } from '../../logic/ShipQueries';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/**
 * Ship hulls and the dark "cutaway" room floors.
 * Order: black silhouette undercoat → hull sprite → black room footprints → cutaway floor.
 * The hull sprite is generated from the ship's rooms on first draw and cached per ship, so
 * spawning a ship needs no canvas (tests spawn ships without a DOM).
 */
export class HullRenderSystem {
  private readonly renderer: IRenderer;
  private readonly sprites = new WeakMap<ShipComponent, HTMLCanvasElement>();

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    this.drawHulls(world);
    this.drawCutaway(world);
  }

  private drawHulls(world: IWorld): void {
    const ctx = this.renderer.getContext();

    for (const shipEntity of world.query([Ship, Faction])) {
      const ship    = world.get(shipEntity, Ship);
      const faction = world.get(shipEntity, Faction);
      if (ship === undefined || faction === undefined) continue;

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

      ctx.drawImage(this.hullSprite(world, shipEntity, ship, faction.id), minX - HULL_PAD, minY - HULL_PAD);

      // Solid black room footprints so the semi-transparent cutaway never shows the background.
      for (const r of rooms) ctx.fillRect(r.x, r.y, r.w, r.h);
    }
  }

  private hullSprite(world: IWorld, shipEntity: Entity, ship: ShipComponent, faction: string): HTMLCanvasElement {
    let sprite = this.sprites.get(ship);
    if (sprite === undefined) {
      const rooms = ownedBy(world, shipEntity, [Room]).flatMap((e) => world.get(e, Room) ?? []);
      sprite = ShipGenerator.generateShipSprite(rooms, faction, 0, 0);
      this.sprites.set(ship, sprite);
    }
    return sprite;
  }

  /** Nearly-black room floors with a subtle border — the "sliced-open roof" look. */
  private drawCutaway(world: IWorld): void {
    const ctx = this.renderer.getContext();
    for (const entity of world.query([Room, Position])) {
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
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
    for (const re of ownedBy(world, shipEntity, [Room, Position])) {
      const pos  = world.get(re, Position);
      const room = world.get(re, Room);
      if (pos === undefined || room === undefined) continue;
      rects.push({ x: pos.x, y: pos.y, w: room.width * TILE_SIZE, h: room.height * TILE_SIZE });
    }
    return rects;
  }
}
