import { AssetLoader } from '../../utils/AssetLoader';
import { ShipFactory } from '../world/ShipFactory';
import { findPlayerShip, ownedBy } from './ShipQueries';
import { damageSystem } from './SystemDamage';
import { advanceRebels, delayRebels, revealAllNodes } from './StarMapNavigation';
import { Crew } from '../components/CrewComponent';
import { Owner } from '../components/OwnerComponent';
import { System } from '../components/SystemComponent';
import { computePerkBonuses } from '../meta/FleetPerks';
import { Profile } from '../resources/Profile';
import { Run, type RunState } from '../resources/RunState';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { ShipComponent } from '../components/ShipComponent';
import type { CrewClass } from '../data/CrewClass';
import type { CrewRace } from '../data/CrewRace';
import type { EventReward } from '../data/EventTemplate';
import type { WeaponTemplate } from '../data/WeaponTemplate';
import type { Reward } from './RewardGenerator';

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
export function applyEventReward(world: IWorld, reward: EventReward): void {
  const player = findPlayerShip(world);
  if (player === null) return;
  const { entity: shipEntity, ship } = player;

  // ── Ship resources ───────────────────────────────────────────────────────
  if (reward.scrap !== undefined) {
    // scrap_recovery_arm: 10 % more scrap per stack + optional Fleet Scrap Recovery perk.
    const arms = ship.augments.filter((a) => a === 'scrap_recovery_arm').length;
    const perkMult = reward.scrap > 0 ? perkScrapMultiplier(world) : 1;
    const delta = Math.round(reward.scrap * (1 + arms * 0.1) * perkMult);
    ship.scrap = Math.max(0, ship.scrap + delta);
    if (delta > 0) world.resource(Run).stats.scrapCollected += delta;
  }
  if (reward.fuel     !== undefined) ship.fuel     += reward.fuel;
  if (reward.missiles !== undefined) ship.missiles += reward.missiles;
  if (reward.hullRepair !== undefined) {
    ship.currentHull = Math.min(ship.maxHull, Math.max(0, ship.currentHull + reward.hullRepair));
  }
  if (reward.droneParts !== undefined) ship.droneParts = Math.max(0, ship.droneParts + reward.droneParts);
  if (reward.weaponId !== undefined) addCargoWeapon(world.resource(Run), ship, reward.weaponId);
  if (reward.randomWeapon === true) {
    const weapons = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
    if (weapons.length > 0) addCargoWeapon(world.resource(Run), ship, pick(weapons).id);
  }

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
        if (sys?.type === sysType) { damageSystem(world, e, amount); break; }
      }
    }
  }

  // ── Map / rebel fleet ────────────────────────────────────────────────────
  const map = world.resource(Run).starMap;
  if (map !== null) {
    if (reward.revealMap        === true)      revealAllNodes(map);
    if (reward.delayRebels      !== undefined) delayRebels(map, reward.delayRebels);
    if (reward.fleetAdvancement !== undefined) advanceRebels(map, reward.fleetAdvancement);
  }
}

/** Applies the loot of a won fight (resources, dropped weapon, new crew) to the player ship. */
export function applyCombatReward(world: IWorld, reward: Reward): void {
  const player = findPlayerShip(world);
  if (player === null) return;
  const { entity: shipEntity, ship } = player;

  const scrapGain = Math.round(reward.scrap * perkScrapMultiplier(world));
  ship.scrap      += scrapGain;
  if (scrapGain > 0) world.resource(Run).stats.scrapCollected += scrapGain;
  ship.fuel       += reward.fuel;
  ship.missiles   += reward.missiles;
  ship.droneParts += reward.droneParts;
  if (reward.weaponId !== undefined) addCargoWeapon(world.resource(Run), ship, reward.weaponId);
  if (reward.newCrew  !== undefined) ShipFactory.spawnCrewMember(world, reward.newCrew, shipEntity);
}

function perkScrapMultiplier(world: IWorld): number {
  try { return computePerkBonuses(world.resource(Profile)).scrapMultiplier; } catch { return 1; }
}
