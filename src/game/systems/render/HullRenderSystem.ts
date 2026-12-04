import { TILE_SIZE } from '../../constants';
import { drawSvg } from '../../../engine/svg/DrawSvg';
import { HAZARD_ART, ROOM } from '../../art/ArtPalette';
import { collectHullAddons } from '../../art/HullAddonArt';
import { hullSpecOf } from '../../art/HullStyle';
import { buildShipArt, shipArtKey, type ShipArtResult } from '../../art/ShipArt';
import { Cloak } from '../../components/CloakComponent';
import { Faction } from '../../components/FactionComponent';
import { Position } from '../../components/PositionComponent';
import { Room, type RoomComponent } from '../../components/RoomComponent';
import { Ship } from '../../components/ShipComponent';
import { System } from '../../components/SystemComponent';
import { ownedBy } from '../../logic/ShipQueries';
import type { SystemType } from '../../data/SystemType';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Ship pictures kept built; a run sees a handful of layouts. */
const MAX_CACHED_SHIPS = 24;

/**
 * Ship bodies with their room floors (art/ShipArt, one SVG picture per layout and hull style).
 * Rooms keep their grid positions; the picture is placed so its grid sits on them. While a
 * picture is still decoding, plain floors stand in for it.
 */
export class HullRenderSystem {
  private readonly renderer: IRenderer;
  private readonly arts = new Map<string, ShipArtResult>();

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    for (const shipEntity of world.query([Ship, Faction])) {
      const ship    = world.get(shipEntity, Ship);
      const faction = world.get(shipEntity, Faction);
      if (ship === undefined || faction === undefined) continue;

      const rooms: Array<{ room: RoomComponent; x: number; y: number }> = [];
      let originX = Infinity, originY = Infinity;
      for (const e of ownedBy(world, shipEntity, [Room, Position])) {
        const room = world.get(e, Room);
        const pos  = world.get(e, Position);
        if (room === undefined || pos === undefined) continue;
        rooms.push({ room, x: pos.x, y: pos.y });
        originX = Math.min(originX, pos.x - room.x * TILE_SIZE);
        originY = Math.min(originY, pos.y - room.y * TILE_SIZE);
      }
      if (rooms.length === 0) continue;

      const layout = rooms.map((r) => r.room);
      const installedSystems: SystemType[] = [];
      for (const e of ownedBy(world, shipEntity, [System])) {
        const sys = world.get(e, System);
        if (sys !== undefined) installedSystems.push(sys.type);
      }
      const addons  = collectHullAddons(installedSystems, ship.augments);
      const spec    = hullSpecOf(ship.id, faction.id);
      const key     = shipArtKey(layout, spec, addons);
      const art     = this.art(key, () => buildShipArt(layout, spec, addons));
      const cloaked = world.get(shipEntity, Cloak)?.isActive === true;

      const ctx = this.renderer.getContext();
      if (cloaked) { ctx.save(); ctx.globalAlpha = 0.45; }

      const drawn = drawSvg(this.renderer, key, () => art, originX - art.originX, originY - art.originY);
      if (!drawn) {
        for (const r of rooms) {
          this.renderer.drawRect(r.x, r.y, r.room.width * TILE_SIZE, r.room.height * TILE_SIZE, ROOM.floor, true);
        }
      }

      // Progressive battle-damage scorch marks & hull cracks below 67 % and 34 % hull.
      const hullFrac = ship.maxHull > 0 ? ship.currentHull / ship.maxHull : 1;
      if (hullFrac < 0.67) {
        this.drawHullDamage(originX, originY, layout, hullFrac < 0.34 ? 2 : 1);
      }

      if (cloaked) ctx.restore();
    }
  }

  /** Deterministic hull scorch & hairline cracks along the outer edge of the deck. */
  private drawHullDamage(originX: number, originY: number, rooms: readonly RoomComponent[], tier: 1 | 2): void {
    const gridW = Math.max(1, ...rooms.map((r) => r.x + r.width)) * TILE_SIZE;
    const gridH = Math.max(1, ...rooms.map((r) => r.y + r.height)) * TILE_SIZE;
    const marks: ReadonlyArray<[number, number, number]> = tier === 2
      ? [[0.22, -0.06, 9], [0.76, 1.06, 10], [0.52, -0.08, 8], [0.18, 1.04, 8]]
      : [[0.22, -0.06, 8], [0.76, 1.06, 8]];
    const ctx = this.renderer.getContext();
    ctx.save();
    for (const [fx, fy, r] of marks) {
      const cx = originX + gridW * fx;
      const cy = originY + gridH * fy;
      ctx.globalAlpha = 0.42;
      this.renderer.drawCircle(cx, cy, r, HAZARD_ART.scorch, true);
      ctx.globalAlpha = 0.78;
      this.renderer.drawLine(cx - r * 0.8, cy - r * 0.4, cx + r * 0.2, cy + r * 0.1, HAZARD_ART.crack, 1.4);
      this.renderer.drawLine(cx + r * 0.2, cy + r * 0.1, cx + r * 0.9, cy + r * 0.6, HAZARD_ART.crack, 1.1);
      this.renderer.drawLine(cx + r * 0.1, cy - r * 0.1, cx + r * 0.5, cy - r * 0.7, HAZARD_ART.crack, 1.0);
    }
    ctx.restore();
  }

  private art(key: string, build: () => ShipArtResult): ShipArtResult {
    let art = this.arts.get(key);
    if (art === undefined) {
      if (this.arts.size >= MAX_CACHED_SHIPS) this.arts.clear();
      art = build();
      this.arts.set(key, art);
    }
    return art;
  }
}
