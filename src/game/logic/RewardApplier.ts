import { ShipFactory } from '../world/ShipFactory';
import { findPlayerShip, ownedBy } from './ShipQueries';
import { Crew } from '../components/CrewComponent';
import { Owner } from '../components/OwnerComponent';
import { System } from '../components/SystemComponent';
import { Run, type RunState } from '../resources/RunState';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { ShipComponent } from '../components/ShipComponent';
import type { CrewClass } from '../data/CrewClass';
import type { CrewRace } from '../data/CrewRace';
import type { EventReward } from '../data/EventTemplate';
import type { MapSystem } from '../systems/MapSystem';
import type { Reward } from './RewardGenerator';

/** The map operations an event reward can trigger. */
type MapEffects = Pick<MapSystem, 'revealAllNodes' | 'delayRebels' | 'advanceRebels'>;

const EVENT_CREW_RACES:   CrewRace[]  = ['HUMAN', 'ENGI', 'MANTIS'];
const EVENT_CREW_CLASSES: CrewClass[] = ['ENGINEER', 'GUNNER', 'PILOT', 'SECURITY'];
const EVENT_CREW_NAMES = ['Ally', 'Crest', 'Dorn', 'Exa', 'Fyra'];

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** Adds a looted weapon to cargo and remembers the first one for the equip tutorial. */
function addCargoWeapon(run: RunState, ship: ShipComponent, weaponId: string): void {
  ship.cargoWeapons.push(weaponId);
  if (run.tutorialFirstLootWeaponId === null) {
    run.tutorialFirstLootWeaponId = weaponId;
  }
}

function crewOf(world: IWorld, shipEntity: Entity): Entity[] {
  const crew: Entity[] = [];
  for (const e of world.query([Crew, Owner])) {
    if (world.get(e, Owner)?.shipEntity === shipEntity) crew.push(e);
  }
  return crew;
}

/**
 * Applies every effect of an event reward to the player ship and the map.
 * Does not change the game state; the caller decides where to go next.
 */
export function applyEventReward(world: IWorld, reward: EventReward, map: MapEffects): void {
  const player = findPlayerShip(world);
  if (player === null) return;
  const { entity: shipEntity, ship } = player;

  // ── Ship resources ───────────────────────────────────────────────────────
  if (reward.scrap !== undefined) {
    // scrap_recovery_arm: 10 % more scrap per stack.
    const arms = ship.augments.filter((a) => a === 'scrap_recovery_arm').length;
    ship.scrap = Math.max(0, ship.scrap + Math.round(reward.scrap * (1 + arms * 0.1)));
  }
  if (reward.fuel     !== undefined) ship.fuel     += reward.fuel;
  if (reward.missiles !== undefined) ship.missiles += reward.missiles;
  if (reward.hullRepair !== undefined) {
    ship.currentHull = Math.min(ship.maxHull, Math.max(0, ship.currentHull + reward.hullRepair));
  }
  if (reward.weaponId !== undefined) addCargoWeapon(world.resource(Run), ship, reward.weaponId);

  // ── Crew ─────────────────────────────────────────────────────────────────
  if (reward.crewMember === true) {
    ShipFactory.spawnCrewMember(world, {
      name:      pick(EVENT_CREW_NAMES),
      race:      pick(EVENT_CREW_RACES),
      crewClass: pick(EVENT_CREW_CLASSES),
      skills:    { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
      roomId:    0,
    }, shipEntity);
  }
  if (reward.loseCrewMember === true) {
    const crew = crewOf(world, shipEntity);
    if (crew.length > 0) world.destroyEntity(pick(crew));
  }
  if (reward.crewDamage !== undefined) {
    const crew = crewOf(world, shipEntity);
    if (crew.length > 0) {
      const target = pick(crew);
      const member = world.get(target, Crew);
      if (member !== undefined) {
        member.health -= reward.crewDamage;
        if (member.health <= 0) world.destroyEntity(target);
      }
    }
  }

  // ── System damage ────────────────────────────────────────────────────────
  if (reward.systemDamage !== undefined) {
    for (const [sysType, amount] of Object.entries(reward.systemDamage)) {
      for (const e of ownedBy(world, shipEntity, [System])) {
        const sys = world.get(e, System);
        if (sys?.type === sysType) { sys.damageAmount += amount; break; }
      }
    }
  }

  // ── Map / rebel fleet ────────────────────────────────────────────────────
  if (reward.revealMap        === true)      map.revealAllNodes();
  if (reward.delayRebels      !== undefined) map.delayRebels(reward.delayRebels);
  if (reward.fleetAdvancement !== undefined) map.advanceRebels(reward.fleetAdvancement);
}

/** Applies the loot of a won fight (resources, dropped weapon, new crew) to the player ship. */
export function applyCombatReward(world: IWorld, reward: Reward): void {
  const player = findPlayerShip(world);
  if (player === null) return;
  const { entity: shipEntity, ship } = player;

  ship.scrap      += reward.scrap;
  ship.fuel       += reward.fuel;
  ship.missiles   += reward.missiles;
  ship.droneParts += reward.droneParts;
  if (reward.weaponId !== undefined) addCargoWeapon(world.resource(Run), ship, reward.weaponId);
  if (reward.newCrew  !== undefined) ShipFactory.spawnCrewMember(world, reward.newCrew, shipEntity);
}
