import { Crew } from '../components/CrewComponent';
import { System } from '../components/SystemComponent';
import { findPlayerShip, ownedBy } from './ShipQueries';
import { Run, type RunState } from '../resources/RunState';
import type { IWorld } from '../../engine/IWorld';
import type { ChoiceRequirement, EventChoice, EventReward } from '../data/EventTemplate';

/** What the scene has to do after a choice was made. */
export type EventOutcome =
  | { readonly kind: 'COMBAT';     readonly shipId: string; readonly reward?: EventReward }
  | { readonly kind: 'STORE' }
  | { readonly kind: 'NEXT_EVENT'; readonly eventId: string }
  | { readonly kind: 'REWARD';     readonly reward: EventReward; readonly nextEventId?: string }
  | { readonly kind: 'CONTINUE' };

/** True if the player meets the choice's requirements, so the choice is shown. */
export function isChoiceAvailable(world: IWorld, choice: EventChoice): boolean {
  if (choice.requirementId !== undefined && !meetsRequirementId(world, choice.requirementId)) return false;
  if (choice.requirement   !== undefined && !meetsRequirement(world, choice.requirement))     return false;
  return true;
}

/** "Blue option": a choice unlocked by a system, crew race or legacy requirement. */
export function isBlueChoice(choice: EventChoice): boolean {
  return choice.requirementId !== undefined
    || choice.requirement?.system   !== undefined
    || choice.requirement?.crewRace !== undefined;
}

/**
 * Applies the choice's run-state effects (narrative flag, quest marker) and returns what
 * the scene has to do next. Rewards are not applied here: the outcome carries them.
 * @param roll random number in [0, 1) used for `randomOutcomes`.
 */
export function resolveEventChoice(run: RunState, choice: EventChoice, roll: number = Math.random()): EventOutcome {
  for (const flag of choice.setFlags ?? []) {
    if (!run.narrativeFlags.includes(flag)) run.narrativeFlags.push(flag);
  }
  if (choice.addQuest !== undefined) {
    run.activeQuests.push({
      nodeId:     null,   // assignQuestNodes binds a beacon lazily
      eventId:    choice.addQuest.targetEventId,
      markerType: choice.addQuest.markerType,
      jumpsAway:  choice.addQuest.jumpsAway,
    });
  }

  if (choice.triggerCombatWithShipId !== undefined) {
    // Inline reward effects (e.g. system damage) are applied before the fight starts.
    return { kind: 'COMBAT', shipId: choice.triggerCombatWithShipId, reward: choice.reward };
  }
  if (choice.openStore === true) return { kind: 'STORE' };
  if (choice.randomOutcomes !== undefined && choice.randomOutcomes.length > 0) {
    let accumulated = 0;
    for (const outcome of choice.randomOutcomes) {
      accumulated += outcome.chance;
      if (roll < accumulated) return { kind: 'NEXT_EVENT', eventId: outcome.nextEventId };
    }
    // Float imprecision fallback — use the last outcome.
    return { kind: 'NEXT_EVENT', eventId: choice.randomOutcomes[choice.randomOutcomes.length - 1].nextEventId };
  }
  if (choice.reward !== undefined) {
    return choice.nextEventId !== undefined
      ? { kind: 'REWARD', reward: choice.reward, nextEventId: choice.nextEventId }
      : { kind: 'REWARD', reward: choice.reward };
  }
  if (choice.nextEventId !== undefined) return { kind: 'NEXT_EVENT', eventId: choice.nextEventId };
  return { kind: 'CONTINUE' };
}

/**
 * Legacy string requirement:
 *   crew:RACE           — player has at least one crew member of that race
 *   system:TYPE:LEVEL   — player has that system at maxCapacity >= LEVEL
 *   scrap:AMOUNT        — player has scrap >= AMOUNT
 *   drone:…             — drone schematics are not implemented; never met
 */
function meetsRequirementId(world: IWorld, reqId: string): boolean {
  const [kind, a, b] = reqId.split(':');
  if (kind === 'crew')   return hasCrewRace(world, a);
  if (kind === 'system') return hasSystem(world, a, parseInt(b, 10));
  if (kind === 'scrap')  return (findPlayerShip(world)?.ship.scrap ?? 0) >= parseInt(a, 10);
  return false;
}

/** Structured requirement: every specified condition must hold. */
function meetsRequirement(world: IWorld, req: ChoiceRequirement): boolean {
  if (req.flags !== undefined) {
    const flags = world.resource(Run).narrativeFlags;
    if (!req.flags.every((flag) => flags.includes(flag))) return false;
  }
  if (req.system   !== undefined && !hasSystem(world, req.system.type, req.system.minLevel)) return false;
  if (req.crewRace !== undefined && !hasCrewRace(world, req.crewRace)) return false;

  if (req.resource !== undefined || req.maxHullPercent !== undefined) {
    const ship = findPlayerShip(world)?.ship;
    if (ship === undefined) return false;
    const r = req.resource;
    if (r?.scrap      !== undefined && ship.scrap      < r.scrap)      return false;
    if (r?.fuel       !== undefined && ship.fuel       < r.fuel)       return false;
    if (r?.missiles   !== undefined && ship.missiles   < r.missiles)   return false;
    if (r?.droneParts !== undefined && ship.droneParts < r.droneParts) return false;
    if (req.maxHullPercent !== undefined) {
      const hullPct = (ship.currentHull / Math.max(ship.maxHull, 1)) * 100;
      if (hullPct > req.maxHullPercent) return false;
    }
  }
  return true;
}

/** Only the player's own ship counts (an enemy left behind by an FTL escape may still exist). */
function hasCrewRace(world: IWorld, race: string): boolean {
  const player = findPlayerShip(world);
  if (player === null) return false;
  return ownedBy(world, player.entity, [Crew]).some((e) => world.get(e, Crew)?.race === race);
}

function hasSystem(world: IWorld, type: string, minLevel: number): boolean {
  const player = findPlayerShip(world);
  if (player === null) return false;
  return ownedBy(world, player.entity, [System]).some((e) => {
    const sys = world.get(e, System);
    return sys !== undefined && sys.type === type && sys.maxCapacity >= minLevel;
  });
}
