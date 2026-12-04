import { Time } from '../../engine/Time';
import { World } from '../../engine/World';
import { System } from '../components/SystemComponent';
import { Weapon } from '../components/WeaponComponent';
import { startEncounter } from '../logic/EncounterSetup';
import { resolveEventChoice } from '../logic/EventChoices';
import { stageEvent, stageRandomEvent } from '../logic/EventDeck';
import { FLAGSHIP_ID, retreatFlagshipOnMap } from '../logic/FinalBattle';
import { applyCombatReward, applyEventReward } from '../logic/RewardApplier';
import { startNewRun } from '../logic/RunSetup';
import { findEnemyShip, findPlayerShip, ownedBy } from '../logic/ShipQueries';
import { assignQuestNodes, enterSector, jumpTo, waitForRescue, type MapOutcome } from '../logic/StarMapNavigation';
import { createDefaultProfile, type MetaProfile } from '../meta/MetaProfile';
import { Profile } from '../resources/Profile';
import { Run } from '../resources/RunState';
import { Settings, createSettings } from '../resources/Settings';
import { Targeting, createTargetingState } from '../resources/TargetingState';
import { Tutorial, createTutorialState } from '../resources/TutorialState';
import { UiAnchors } from '../resources/UiAnchors';
import { AugmentSystem } from '../systems/AugmentSystem';
import { CloakingSystem } from '../systems/CloakingSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { CrewCombatSystem } from '../systems/CrewCombatSystem';
import { CrewSystem } from '../systems/CrewSystem';
import { DroneControlSystem } from '../systems/DroneControlSystem';
import { EnemyAISystem } from '../systems/EnemyAISystem';
import { EvasionSystem } from '../systems/EvasionSystem';
import { ExplosionSystem } from '../systems/ExplosionSystem';
import { FtlDriveSystem, canFtlEscape } from '../systems/FtlDriveSystem';
import { HackingSystem } from '../systems/HackingSystem';
import { HazardSystem } from '../systems/HazardSystem';
import { IonSystem } from '../systems/IonSystem';
import { ManningSystem } from '../systems/ManningSystem';
import { MovementSystem } from '../systems/MovementSystem';
import { OxygenSystem } from '../systems/OxygenSystem';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { RepairSystem } from '../systems/RepairSystem';
import { ShieldSystem } from '../systems/ShieldSystem';
import { TeleportSystem } from '../systems/TeleportSystem';
import { VictorySystem } from '../systems/VictorySystem';
import { ZoltanPowerSystem } from '../systems/ZoltanPowerSystem';
import { StoreGenerator } from '../world/StoreGenerator';
import { AutoplayBot } from './AutoplayBot';
import type { Difficulty } from '../../engine/GameState';
import type { IInput } from '../../engine/IInput';

const CANVAS_SIZE = { width: 1280, height: 720 };
const COMBAT_DT   = 0.1;  // 10 Hz deterministic simulation step (matches MAX_DELTA_TIME)
const MAX_FIGHT_S = 140;  // safety cap per fight
const MAX_JUMPS   = 220;  // safety cap per run

export type DeathReason = 'VICTORY' | 'HULL_DESTROYED' | 'CREW_WIPED' | 'OUT_OF_FUEL' | 'STALEMATE';

export interface RunReport {
  readonly shipId:         string;
  readonly difficulty:     Difficulty;
  readonly seed:           number;
  readonly won:            boolean;
  readonly deathReason:    DeathReason;
  readonly sectorReached:  number;
  readonly beaconsVisited: number;
  readonly fightsWon:      number;
  readonly fightsFled:     number;
  readonly storesVisited:  number;
  readonly scrapEarned:    number;
  readonly scrapSpent:     number;
  readonly hullRemaining:  number;
  readonly killedByShip:   string | null;
  readonly finalWeapons:   readonly string[];
  readonly finalSystems:   Readonly<Record<string, number>>;
  readonly hullBySector:   Readonly<Record<number, number>>;
  readonly trace:          readonly string[];
}

export interface BatchSummary {
  readonly shipId:          string;
  readonly difficulty:      Difficulty;
  readonly runs:            number;
  readonly wins:            number;
  readonly winRate:         number;
  readonly avgSector:       number;
  readonly avgBeacons:      number;
  readonly avgFightsWon:    number;
  readonly avgScrapEarned:  number;
  readonly avgHullOnWin:    number;
  readonly deathBreakdown:  Readonly<Record<DeathReason, number>>;
  readonly topKillers:      readonly { shipId: string; count: number }[];
  readonly sectorReachRate: Readonly<Record<number, number>>;
  readonly reports:         readonly RunReport[];
}

export interface SimulateRunOptions {
  readonly shipId:       string;
  readonly difficulty:   Difficulty;
  readonly seed:         number;
  readonly verbose?:     boolean;
  /** Optional MetaProfile (Fleet Perks). Defaults to Purist / 0 perks. */
  readonly metaProfile?: MetaProfile;
}

/** Deterministic Mulberry32 PRNG replacing Math.random cleanly during a callback. */
export function withSeededRandom<T>(seed: number, fn: () => T): T {
  const orig = Math.random;
  let state = (seed >>> 0) || 1;
  Math.random = (): number => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try { return fn(); } finally { Math.random = orig; }
}

/** Minimal headless IInput allowing the bot to trigger KeyC (cloak) and KeyD (drone). */
class BotInput implements IInput {
  private readonly pressed = new Set<string>();
  triggerKey(code: string): void { this.pressed.add(code); }
  clearFrame(): void { this.pressed.clear(); }
  isKeyDown(code: string): boolean { return this.pressed.has(code); }
  isKeyJustPressed(code: string): boolean { return this.pressed.has(code); }
  getMousePosition(): { x: number; y: number } { return { x: -1000, y: -1000 }; }
  isMouseDown(): boolean { return false; }
  isMouseJustPressed(): boolean { return false; }
  consumeMouse(): void {}
  setCursor(): void {}
}

/** Runs one complete headless FTL run using the real ECS simulation and AutoplayBot. */
export function simulateRun(opts: SimulateRunOptions): RunReport {
  return withSeededRandom(opts.seed, () => runOnce(opts));
}

/** Runs N headless runs (seeds `baseSeed .. baseSeed + runs - 1`) and aggregates balancing metrics. */
export function simulateBatch(
  shipId: string, difficulty: Difficulty, runs: number, baseSeed = 1,
): BatchSummary {
  const reports: RunReport[] = [];
  for (let i = 0; i < runs; i++) {
    reports.push(simulateRun({ shipId, difficulty, seed: baseSeed + i }));
  }
  const wins = reports.filter((r) => r.won).length;
  const avg = (sel: (r: RunReport) => number): number =>
    reports.length === 0 ? 0 : reports.reduce((s, r) => s + sel(r), 0) / reports.length;
  const winReports = reports.filter((r) => r.won);
  const avgHullOnWin = winReports.length === 0 ? 0 : winReports.reduce((s, r) => s + r.hullRemaining, 0) / winReports.length;

  const deathBreakdown: Record<DeathReason, number> = {
    VICTORY: 0, HULL_DESTROYED: 0, CREW_WIPED: 0, OUT_OF_FUEL: 0, STALEMATE: 0,
  };
  const killerCounts = new Map<string, number>();
  const sectorReachRate: Record<number, number> = {};
  for (let s = 1; s <= 8; s++) {
    sectorReachRate[s] = reports.filter((r) => r.sectorReached >= s).length / Math.max(1, reports.length);
  }
  for (const r of reports) {
    deathBreakdown[r.deathReason] += 1;
    if (r.killedByShip !== null) {
      killerCounts.set(r.killedByShip, (killerCounts.get(r.killedByShip) ?? 0) + 1);
    }
  }
  const topKillers = [...killerCounts.entries()]
    .map(([ship, count]) => ({ shipId: ship, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    shipId, difficulty, runs, wins,
    winRate:        reports.length === 0 ? 0 : wins / reports.length,
    avgSector:      avg((r) => r.sectorReached),
    avgBeacons:     avg((r) => r.beaconsVisited),
    avgFightsWon:   avg((r) => r.fightsWon),
    avgScrapEarned: avg((r) => r.scrapEarned),
    avgHullOnWin,
    deathBreakdown,
    topKillers,
    sectorReachRate,
    reports,
  };
}

function runOnce(opts: SimulateRunOptions): RunReport {
  const world = new World();
  world.setResource(Profile, opts.metaProfile ?? createDefaultProfile());
  world.setResource(Settings, { ...createSettings(), difficulty: opts.difficulty, tutorialEnabled: false });
  world.setResource(Tutorial, createTutorialState());
  world.setResource(UiAnchors, {});
  world.setResource(Targeting, createTargetingState());

  const input = new BotInput();
  const bot   = new AutoplayBot();
  const sys   = {
    ion:        new IonSystem(),
    zoltan:     new ZoltanPowerSystem(),
    evasion:    new EvasionSystem(),
    manning:    new ManningSystem(),
    augments:   new AugmentSystem(),
    cloaking:   new CloakingSystem(input),
    hacking:    new HackingSystem(input),
    teleport:   new TeleportSystem(input),
    drones:     new DroneControlSystem(input),
    hazards:    new HazardSystem(),
    shields:    new ShieldSystem(),
    enemyAI:    new EnemyAISystem(),
    combat:     new CombatSystem(),
    projectiles: new ProjectileSystem(),
    explosions: new ExplosionSystem(),
    oxygen:     new OxygenSystem(),
    crewCombat: new CrewCombatSystem(),
    crew:       new CrewSystem(),
    repair:     new RepairSystem(),
    movement:   new MovementSystem(input),
    ftlDrive:   new FtlDriveSystem(),
    victory:    new VictorySystem(),
  };

  const trace: string[] = [];
  const log = (msg: string): void => { if (opts.verbose === true) trace.push(msg); };

  const initial = startNewRun(world, { victory: sys.victory, drones: sys.drones }, opts.shipId, CANVAS_SIZE);
  const run = world.resource(Run);

  let beaconsVisited = 0;
  let fightsWon      = 0;
  let fightsFled     = 0;
  let storesVisited  = 0;
  let scrapEarned    = 0;
  let scrapSpent     = 0;
  let killedByShip: string | null = null;
  let deathReason: DeathReason = 'STALEMATE';
  let won = false;
  const hullBySector: Record<number, number> = {};

  const recordHull = (): void => {
    const p = findPlayerShip(world);
    if (p !== null && hullBySector[run.sectorNumber] === undefined) {
      hullBySector[run.sectorNumber] = p.ship.currentHull;
    }
  };
  recordHull();

  const resolveEventLoop = (): 'OK' | 'COMBAT' | 'STORE' | 'DEAD' => {
    let safety = 0;
    while (run.currentEvent !== null && safety++ < 15) {
      const event  = run.currentEvent;
      const choice = bot.pickEventChoice(world, event);
      if (choice === null) { run.currentEvent = null; return 'OK'; }

      const pBefore = findPlayerShip(world)?.ship.scrap ?? 0;
      const outcome = resolveEventChoice(run, choice);
      if (outcome.kind === 'COMBAT') {
        run.currentEvent = null;
        if (outcome.reward !== undefined) applyEventReward(world, outcome.reward);
        const pAfter = findPlayerShip(world);
        scrapEarned += Math.max(0, (pAfter?.ship.scrap ?? 0) - pBefore);
        if (pAfter === null || pAfter.ship.currentHull <= 0) { deathReason = 'HULL_DESTROYED'; return 'DEAD'; }
        startEncounter(world, { victory: sys.victory, drones: sys.drones }, outcome.shipId, CANVAS_SIZE);
        log(`S${run.sectorNumber} Event '${event.id}' -> Combat vs ${outcome.shipId}`);
        return 'COMBAT';
      }
      if (outcome.kind === 'REWARD') {
        run.currentEvent = null;
        applyEventReward(world, outcome.reward);
        const pAfter = findPlayerShip(world);
        scrapEarned += Math.max(0, (pAfter?.ship.scrap ?? 0) - pBefore);
        if (pAfter === null || pAfter.ship.currentHull <= 0) { deathReason = 'HULL_DESTROYED'; return 'DEAD'; }
        if (outcome.nextEventId === undefined || !stageEvent(run, outcome.nextEventId)) return 'OK';
      } else if (outcome.kind === 'NEXT_EVENT') {
        if (!stageEvent(run, outcome.eventId)) { run.currentEvent = null; return 'OK'; }
      } else if (outcome.kind === 'STORE') {
        run.currentEvent = null;
        return 'STORE';
      } else {
        run.currentEvent = null;
        return 'OK';
      }
    }
    run.currentEvent = null;
    return 'OK';
  };

  let simClockMs = 0;
  const tickSim = (dtSec: number): void => {
    const next = simClockMs + dtSec * 1000;
    Time.tick(next, simClockMs);
    simClockMs = next;
  };

  const runCombat = (): 'WON_FIGHT' | 'WON_RUN' | 'FLED' | 'DEAD' => {
    const enemyBefore = findEnemyShip(world);
    const enemyId = enemyBefore?.ship.id ?? 'unknown';
    const fightCapS = enemyId === FLAGSHIP_ID ? 240 : MAX_FIGHT_S;
    let elapsed = 0;
    let botTimer = 0;

    while (elapsed < fightCapS) {
      tickSim(COMBAT_DT);
      elapsed += COMBAT_DT;
      botTimer -= COMBAT_DT;
      input.clearFrame();

      if (botTimer <= 0) {
        botTimer = 0.5;
        const orders = bot.stepCombat(world);
        if (orders.triggerCloak)    input.triggerKey('KeyC');
        if (orders.triggerHack)     input.triggerKey('KeyH');
        if (orders.triggerTeleport) input.triggerKey('KeyT');
        if (orders.deployDrone)     input.triggerKey('KeyD');
        if (orders.flee && canFtlEscape(world)) {
          sys.drones.recallPlayerDrones(world);
          sys.victory.destroyEnemyShip(world);
          fightsFled += 1;
          log(`S${run.sectorNumber} Fled from ${enemyId}`);
          return 'FLED';
        }
      }

      sys.movement.update(world);
      sys.drones.update(world);
      sys.ion.update(world);
      sys.zoltan.update(world);
      sys.evasion.update(world);
      sys.manning.update(world);
      sys.augments.update(world);
      sys.cloaking.update(world);
      sys.hacking.update(world);
      sys.teleport.update(world);
      sys.hazards.update(world);
      sys.shields.update(world);
      sys.enemyAI.update(world);
      sys.combat.update(world);
      sys.projectiles.update(world);
      sys.explosions.update(world);
      sys.oxygen.update(world);
      sys.crewCombat.update(world);
      sys.crew.update(world);
      sys.repair.update(world);
      sys.ftlDrive.update(world);
      world.flushEvents();

      const res = sys.victory.checkCombatEnd(world);
      if (res === 'VICTORY') {
        const reward = sys.victory.getReward();
        if (reward !== null) {
          scrapEarned += reward.scrap;
          applyCombatReward(world, reward);
        }
        if (sys.victory.wasFlagshipPhaseClear()) {
          const p = findPlayerShip(world);
          if (p !== null) p.ship.currentHull = Math.min(p.ship.maxHull, p.ship.currentHull + 6);
          retreatFlagshipOnMap(run);
        }
        sys.victory.destroyEnemyShip(world);
        sys.drones.recallPlayerDrones(world);
        fightsWon += 1;
        log(`S${run.sectorNumber} Defeated ${enemyId} (${elapsed.toFixed(1)}s, hull ${findPlayerShip(world)?.ship.currentHull ?? 0})`);
        return 'WON_FIGHT';
      }
      if (res === 'RUN_WON') {
        fightsWon += 1;
        won = true;
        deathReason = 'VICTORY';
        log(`S${run.sectorNumber} VICTORY vs ${enemyId} (${elapsed.toFixed(1)}s)`);
        return 'WON_RUN';
      }
      if (res === 'GAME_OVER') {
        const p = findPlayerShip(world);
        deathReason = p !== null && p.ship.currentHull <= 0 ? 'HULL_DESTROYED' : 'CREW_WIPED';
        killedByShip = enemyId;
        log(`S${run.sectorNumber} LOST (${deathReason}) vs ${enemyId}`);
        return 'DEAD';
      }
    }

    // Timeout stalemate: flee non-flagship fights, else count as stalemate loss
    if (enemyId !== FLAGSHIP_ID) {
      sys.drones.recallPlayerDrones(world);
      sys.victory.destroyEnemyShip(world);
      fightsFled += 1;
      log(`S${run.sectorNumber} Timeout disengage vs ${enemyId}`);
      return 'FLED';
    }
    deathReason = 'STALEMATE';
    killedByShip = enemyId;
    return 'DEAD';
  };

  const handleStore = (): void => {
    storesVisited += 1;
    run.currentStore = StoreGenerator.generateStore(world, run.sectorNumber);
    scrapSpent += bot.shopAtStore(world);
    run.currentStore = null;
    log(`S${run.sectorNumber} Visited store (hull ${findPlayerShip(world)?.ship.currentHull ?? 0}, scrap ${findPlayerShip(world)?.ship.scrap ?? 0})`);
  };

  const handleOutcome = (outcome: MapOutcome): 'CONTINUE' | 'DONE' => {
    if (outcome.kind === 'COMBAT') {
      startEncounter(world, { victory: sys.victory, drones: sys.drones }, outcome.shipId, CANVAS_SIZE);
      const r = runCombat();
      return r === 'DEAD' || r === 'WON_RUN' ? 'DONE' : 'CONTINUE';
    }
    if (outcome.kind === 'STORE') {
      handleStore();
      return 'CONTINUE';
    }
    if (outcome.kind === 'EXIT') {
      const next = bot.pickNextSector(world);
      if (next === null) { deathReason = 'STALEMATE'; return 'DONE'; }
      run.currentSectorNodeId = next.node.id;
      run.sectorNumber        = next.node.level;
      enterSector(run, CANVAS_SIZE.width, CANVAS_SIZE.height, next.template);
      recordHull();
      log(`>>> Entered Sector ${run.sectorNumber}: ${next.template.name}`);
      return 'CONTINUE';
    }
    // EVENT
    const staged = (outcome.eventId !== undefined && stageEvent(run, outcome.eventId)) || stageRandomEvent(run);
    if (!staged) return 'CONTINUE';
    const evRes = resolveEventLoop();
    if (evRes === 'DEAD') return 'DONE';
    if (evRes === 'STORE') handleStore();
    if (evRes === 'COMBAT') {
      const r = runCombat();
      if (r === 'DEAD' || r === 'WON_RUN') return 'DONE';
    }
    return 'CONTINUE';
  };

  // Intro story event (if any)
  if (initial === 'EVENT') {
    const evRes = resolveEventLoop();
    if (evRes === 'DEAD') return buildReport();
    if (evRes === 'STORE') handleStore();
    if (evRes === 'COMBAT') {
      const r = runCombat();
      if (r === 'DEAD' || r === 'WON_RUN') return buildReport();
    }
  }

  // Main star-map exploration loop
  let outOfFuelWaits = 0;
  for (let jump = 0; jump < MAX_JUMPS; jump++) {
    assignQuestNodes(run);
    scrapSpent += bot.manageShipBetweenJumps(world);

    const player = findPlayerShip(world);
    if (player === null || player.ship.currentHull <= 0) { deathReason = 'HULL_DESTROYED'; break; }

    // Allow crew to finish healing/repairs briefly between beacons (as in real FTL)
    for (let t = 0; t < 40; t++) {
      tickSim(0.1);
      sys.oxygen.update(world);
      sys.repair.update(world);
      sys.crew.update(world);
      world.flushEvents();
    }

    let outcome: MapOutcome | null = null;
    if (player.ship.fuel <= 0) {
      outOfFuelWaits += 1;
      if (outOfFuelWaits > 8) { deathReason = 'OUT_OF_FUEL'; break; }
      outcome = waitForRescue(world);
    } else {
      outOfFuelWaits = 0;
      const targetId = bot.pickNextNode(world);
      if (targetId === null) { deathReason = 'STALEMATE'; break; }
      outcome = jumpTo(world, targetId);
    }
    if (outcome === null) { deathReason = 'STALEMATE'; break; }

    beaconsVisited += 1;
    if (handleOutcome(outcome) === 'DONE') break;
  }

  return buildReport();

  function buildReport(): RunReport {
    const p = findPlayerShip(world);
    const finalWeapons = p === null ? [] : ownedBy(world, p.entity, [Weapon])
      .map((e) => world.get(e, Weapon)?.templateId ?? '')
      .filter((id) => id !== '');
    const finalSystems: Record<string, number> = {};
    if (p !== null) {
      for (const e of ownedBy(world, p.entity, [System])) {
        const s = world.get(e, System);
        if (s !== undefined) finalSystems[s.type] = s.level;
      }
    }
    return {
      shipId: opts.shipId,
      difficulty: opts.difficulty,
      seed: opts.seed,
      won,
      deathReason,
      sectorReached: run.sectorNumber,
      beaconsVisited,
      fightsWon,
      fightsFled,
      storesVisited,
      scrapEarned,
      scrapSpent,
      hullRemaining: p?.ship.currentHull ?? 0,
      killedByShip,
      finalWeapons,
      finalSystems,
      hullBySector,
      trace,
    };
  }
}
