import { Time } from '../../../engine/Time';
import { COLOR, healthColor, withAlpha } from '../../../engine/ui/Theme';
import { HAZARD_ART } from '../../art/ArtPalette';
import { drawCrewFigure } from '../../art/ArtSprites';
import { isCrewVisible } from '../../logic/CrewVisibility';
import { crewFaction } from '../../logic/ShipQueries';
import { roomAt } from '../../logic/ShipRooms';
import { Crew } from '../../components/CrewComponent';
import { Owner } from '../../components/OwnerComponent';
import { Position } from '../../components/PositionComponent';
import { Room } from '../../components/RoomComponent';
import { Selectable } from '../../components/SelectableComponent';
import { System } from '../../components/SystemComponent';
import type { CrewFrame } from '../../art/CrewArt';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Crew Position is the tile centre; the figure's feet stand this far below it. */
const FEET_OFFSET = 18;
/** Walk-cycle steps per second while a crew member moves. */
const STEPS_PER_SECOND = 6;
const HEALTH_BAR_W = 22;
const HEALTH_BAR_H = 3;

/**
 * Crew members on the ships as figures (art/CrewArt) in their faction's uniform, stepping while
 * they move. Selected crew stand on a green ring; a health bar shows when hurt or selected.
 * Enemy crew stays hidden unless aboard our ship (no Sensors yet).
 */
export class CrewRenderSystem {
  private readonly renderer: IRenderer;
  /** Position of each crew member last frame, to tell walking from standing. */
  private readonly lastPos = new Map<Entity, { x: number; y: number }>();

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const seen = new Set<Entity>();
    const step = Math.floor(Time.totalTime * STEPS_PER_SECOND);

    for (const entity of world.query([Crew, Selectable, Position, Owner])) {
      // Our crew everywhere (boarders too); enemy crew only when aboard our ship.
      if (!isCrewVisible(world, entity)) continue;

      const pos        = world.get(entity, Position);
      const selectable = world.get(entity, Selectable);
      const crew       = world.get(entity, Crew);
      if (pos === undefined || selectable === undefined || crew === undefined) continue;
      seen.add(entity);

      const last   = this.lastPos.get(entity);
      const moving = last !== undefined && (last.x !== pos.x || last.y !== pos.y);
      this.lastPos.set(entity, { x: pos.x, y: pos.y });
      const frame: CrewFrame = moving ? (step % 2 === 0 ? 1 : 2) : 0;

      const owner = world.get(entity, Owner);
      const faction = crewFaction(world, entity) ?? 'PLAYER';
      const feetY = pos.y + FEET_OFFSET;
      if (selectable.isSelected) {
        this.renderer.drawEllipse(pos.x, feetY, 14, 4.5, COLOR.positive, false, 2);
      }
      drawCrewFigure(this.renderer, crew.race, faction, frame, pos.x, feetY);

      // Subtle action VFX when standing still and working (extinguishing, repairing, or melee).
      if (!moving && owner !== undefined) {
        const roomEntity = roomAt(world, owner.shipEntity, pos.x, pos.y);
        if (roomEntity !== null) {
          this.drawActionEffect(world, roomEntity, pos.x, pos.y, faction, step);
        }
      }

      if (selectable.isSelected || crew.health < crew.maxHealth) {
        const frac = Math.max(0, Math.min(1, crew.health / crew.maxHealth));
        const x = Math.round(pos.x - HEALTH_BAR_W / 2);
        const y = Math.round(feetY - 46);
        this.renderer.drawRect(x - 1, y - 1, HEALTH_BAR_W + 2, HEALTH_BAR_H + 2, COLOR.inset, true);
        this.renderer.drawRect(x, y, Math.max(1, Math.round(HEALTH_BAR_W * frac)), HEALTH_BAR_H, healthColor(frac), true);
      }
    }

    for (const e of this.lastPos.keys()) if (!seen.has(e)) this.lastPos.delete(e);
  }

  /** Flickering spark/spray cues while a standing crew member extinguishes fire, repairs, or fights. */
  private drawActionEffect(
    world: IWorld, roomEntity: Entity, x: number, y: number, faction: 'PLAYER' | 'ENEMY', tick: number,
  ): void {
    const room = world.get(roomEntity, Room);
    if (room === undefined) return;
    if (room.hasFire) {
      // Cool mist puffs toward the flames.
      const dx = tick % 2 === 0 ? 10 : 13;
      this.renderer.drawLine(x + 4, y - 4, x + dx, y - 8, withAlpha(COLOR.accent, 0.75), 2);
      this.renderer.drawCircle(x + dx, y - 8, 2.5, withAlpha(COLOR.text, 0.55), true);
      return;
    }
    const sys = world.get(roomEntity, System);
    if ((room.hasBreach || (sys !== undefined && sys.damageAmount > 0)) && tick % 2 === 0) {
      // Golden welding sparks.
      const sx = x + (faction === 'PLAYER' ? 9 : -9);
      const sy = y - 6;
      this.renderer.drawCircle(sx, sy, 2.2, HAZARD_ART.spark, true);
      this.renderer.drawLine(sx, sy, sx + 4, sy - 4, HAZARD_ART.spark, 1.2);
      this.renderer.drawLine(sx, sy, sx + 4, sy + 3, HAZARD_ART.flameOuter, 1.2);
    }
  }
}
