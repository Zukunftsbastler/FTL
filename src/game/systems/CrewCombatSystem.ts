import { Time } from '../../engine/Time';
import { awardXP } from '../logic/CrewXP';
import { getRaceStats } from '../logic/CrewStats';
import { roomAt } from '../logic/ShipRooms';
import { crewFaction } from '../logic/ShipQueries';
import { damageSystem } from '../logic/SystemDamage';
import { Crew, type CrewComponent } from '../components/CrewComponent';
import { Faction } from '../components/FactionComponent';
import { Owner } from '../components/OwnerComponent';
import { Position } from '../components/PositionComponent';
import { System } from '../components/SystemComponent';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** Health per second a Human with combat skill 0 deals in melee. */
export const MELEE_DPS = 6;
/** Extra melee damage per combat skill level (+10 % at level 1, +20 % at level 2). */
export const COMBAT_SKILL_BONUS = 0.1;
/** System bars per second one boarder with combatDamage 1.0 breaks while undisturbed. */
export const SABOTAGE_BARS_PER_SECOND = 0.2;
/** Melee damage dealt per combat XP point. */
const DAMAGE_PER_COMBAT_XP = 10;

/**
 * Crew fights and sabotage, as in the original:
 *   - Crew of both sides in the same room fight. Each hits the weakest opponent for
 *     MELEE_DPS × race combatDamage × (1 + combat skill × 10 %) per second and gains combat XP.
 *   - Boarders alone in a room with a system break it, one bar at a time.
 * Deaths are handled by CrewSystem (health ≤ 0), which runs after this system.
 */
export class CrewCombatSystem {
  /** Fractional combat XP per crew member. */
  private readonly xpProgress = new Map<Entity, number>();
  /** Fractional sabotage progress (bars) per room. */
  private readonly sabotage = new Map<Entity, number>();

  update(world: IWorld): void {
    const dt = Math.min(Time.deltaTime, 0.1);
    const rooms = this.crewByRoom(world);
    const damage = new Map<Entity, number>();
    const sabotaged = new Set<Entity>();

    for (const [roomEntity, { ship, crew }] of rooms) {
      const ours   = crew.filter((e) => crewFaction(world, e) === 'PLAYER');
      const theirs = crew.filter((e) => crewFaction(world, e) === 'ENEMY');

      if (ours.length > 0 && theirs.length > 0) {
        this.melee(world, ours, theirs, dt, damage);
        this.melee(world, theirs, ours, dt, damage);
        continue;
      }
      // Undisturbed boarders: crew whose side is not the ship's own.
      const shipFaction = world.get(ship, Faction)?.id;
      const boarders = crew.filter((e) => crewFaction(world, e) !== shipFaction);
      if (boarders.length === 0 || boarders.length !== crew.length || !world.has(roomEntity, System)) continue;
      sabotaged.add(roomEntity);
      this.sabotageRoom(world, roomEntity, boarders, dt);
    }

    for (const [entity, amount] of damage) {
      const crew = world.get(entity, Crew);
      if (crew !== undefined) crew.health -= amount;
    }
    for (const roomEntity of [...this.sabotage.keys()]) {
      if (!sabotaged.has(roomEntity)) this.sabotage.delete(roomEntity);
    }
  }

  /** Living crew grouped by the room they stand in (with the ship that room belongs to). */
  private crewByRoom(world: IWorld): Map<Entity, { ship: Entity; crew: Entity[] }> {
    const rooms = new Map<Entity, { ship: Entity; crew: Entity[] }>();
    for (const entity of world.query([Crew, Position, Owner])) {
      const crew  = world.get(entity, Crew);
      const pos   = world.get(entity, Position);
      const owner = world.get(entity, Owner);
      if (crew === undefined || pos === undefined || owner === undefined || crew.health <= 0) continue;
      const room = roomAt(world, owner.shipEntity, pos.x, pos.y);
      if (room === null) continue;
      const group = rooms.get(room) ?? { ship: owner.shipEntity, crew: [] };
      group.crew.push(entity);
      rooms.set(room, group);
    }
    return rooms;
  }

  /** Every attacker hits the weakest defender; damage is applied after all rooms are resolved. */
  private melee(world: IWorld, attackers: Entity[], defenders: Entity[], dt: number, damage: Map<Entity, number>): void {
    const target = defenders.reduce((weakest, e) =>
      (world.get(e, Crew)?.health ?? Infinity) < (world.get(weakest, Crew)?.health ?? Infinity) ? e : weakest);
    for (const attacker of attackers) {
      const crew = world.get(attacker, Crew);
      if (crew === undefined) continue;
      const dealt = meleeDps(crew) * dt;
      damage.set(target, (damage.get(target) ?? 0) + dealt);
      this.gainCombatXp(attacker, crew, dealt);
    }
  }

  private gainCombatXp(entity: Entity, crew: CrewComponent, dealt: number): void {
    const progress = (this.xpProgress.get(entity) ?? 0) + dealt / DAMAGE_PER_COMBAT_XP;
    const whole    = Math.floor(progress);
    this.xpProgress.set(entity, progress - whole);
    if (whole > 0) awardXP(crew, 'combat', whole);
  }

  private sabotageRoom(world: IWorld, roomEntity: Entity, boarders: Entity[], dt: number): void {
    const sys = world.get(roomEntity, System);
    if (sys === undefined || sys.damageAmount >= sys.level) { this.sabotage.delete(roomEntity); return; }
    const rate = boarders.reduce((sum, e) => {
      const crew = world.get(e, Crew);
      return sum + (crew === undefined ? 0 : getRaceStats(crew.race).combatDamage * SABOTAGE_BARS_PER_SECOND);
    }, 0);
    let progress = (this.sabotage.get(roomEntity) ?? 0) + rate * dt;
    if (progress >= 1) {
      damageSystem(world, roomEntity, 1);
      progress -= 1;
    }
    this.sabotage.set(roomEntity, progress);
  }
}

/** Melee damage per second of one crew member. */
function meleeDps(crew: CrewComponent): number {
  return MELEE_DPS * getRaceStats(crew.race).combatDamage * (1 + crew.skills.combat * COMBAT_SKILL_BONUS);
}
