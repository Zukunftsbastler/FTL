import { AssetLoader } from '../../utils/AssetLoader';
import { Crew } from '../components/CrewComponent';
import { Owner, type OwnerComponent } from '../components/OwnerComponent';
import { Position } from '../components/PositionComponent';
import { Reactor } from '../components/ReactorComponent';
import { Room } from '../components/RoomComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
import { Weapon, type WeaponComponent } from '../components/WeaponComponent';
import { computeSafeZone, computeShipOrigin, shipFootprint } from '../logic/CombatLayout';
import { shipOrigin, tileAt } from '../logic/ShipPaths';
import { findPlayerShip, ownedBy } from '../logic/ShipQueries';
import { syncCapacity } from '../logic/SystemDamage';
import { hullSpecOf } from '../art/HullStyle';
import { Run, createRunState, type ActiveQuest } from '../resources/RunState';
import { Settings } from '../resources/Settings';
import { PlanetGenerator, type PlanetTheme } from '../world/PlanetGenerator';
import { ShipFactory } from '../world/ShipFactory';
import { attachSystemParts } from '../world/ShipParts';
import { createRunMetrics, type RunMetrics } from './MetaProfile';
import type { Difficulty } from '../../engine/GameState';
import type { IWorld } from '../../engine/IWorld';
import type { CrewClass } from '../data/CrewClass';
import type { CrewRace } from '../data/CrewRace';
import type { SectorNode } from '../data/SectorNode';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { StarMap } from '../data/StarMap';
import type { SystemType } from '../data/SystemType';
import type { WeaponTemplate } from '../data/WeaponTemplate';
import type { FlagshipPhase } from '../logic/FinalBattle';
import type { RunDeps } from '../logic/RunSetup';

export const SAVE_RUN_STORAGE_KEY = 'ftl_clone_saved_run_v1';

export interface SavedSystemState {
  readonly type:         SystemType;
  readonly level:        number;
  readonly damageAmount: number;
  readonly currentPower: number;
}

export interface SavedWeaponState {
  readonly templateId:  string;
  readonly userPowered: boolean;
}

export interface SavedCrewState {
  readonly name:      string;
  readonly race:      CrewRace;
  readonly crewClass: CrewClass;
  readonly health:    number;
  readonly maxHealth: number;
  readonly skills:    { piloting: number; engineering: number; gunnery: number; repair: number; combat: number };
  readonly roomId:    number;
}

export interface SavedShipSnapshot {
  readonly templateId:   string;
  readonly currentHull:  number;
  readonly maxHull:      number;
  readonly fuel:         number;
  readonly scrap:        number;
  readonly missiles:     number;
  readonly droneParts:   number;
  readonly cargoWeapons:    string[];
  readonly droneSchematics?: string[];
  readonly augments:        string[];
  readonly reactorTotal: number;
  readonly systems:      SavedSystemState[];
  readonly weapons:      SavedWeaponState[];
  readonly crew:         SavedCrewState[];
}

export interface SavedRunSnapshot {
  readonly version:              1;
  readonly savedAtIso:           string;
  readonly difficulty:           Difficulty;
  readonly sectorNumber:         number;
  readonly sectorTree:           SectorNode[];
  readonly currentSectorNodeId:  number;
  readonly starMap:              StarMap;
  readonly jumpsInCurrentSector: number;
  readonly distanceToExit:       number;
  readonly planetTheme:          PlanetTheme | null;
  readonly currentStoryId:       string | null;
  readonly narrativeFlags:       string[];
  readonly activeQuests:         ActiveQuest[];
  readonly stats:                RunMetrics;
  readonly flagshipPhase?:       FlagshipPhase;
  readonly ship:                 SavedShipSnapshot;
}

/** Captures the active run into a serialisable JSON snapshot, or null if no active run exists. */
export function buildSavedRunSnapshot(world: IWorld): SavedRunSnapshot | null {
  const run    = world.resource(Run);
  const player = findPlayerShip(world);
  if (player === null || run.starMap === null || run.playerShipTemplateId === '') return null;

  const { entity: shipEntity, ship } = player;
  if (ship.currentHull <= 0) return null;

  const reactor = world.get(shipEntity, Reactor);
  const systems: SavedSystemState[] = ownedBy(world, shipEntity, [System])
    .map((e) => world.get(e, System))
    .filter((s): s is SystemComponent => s !== undefined)
    .map((s) => ({
      type: s.type, level: s.level, damageAmount: s.damageAmount, currentPower: s.currentPower,
    }));

  const weapons: SavedWeaponState[] = ownedBy(world, shipEntity, [Weapon])
    .map((e) => world.get(e, Weapon))
    .filter((w) => w !== undefined)
    .map((w) => ({ templateId: w.templateId, userPowered: w.userPowered }));

  const origin = shipOrigin(world, shipEntity);
  const rooms  = ownedBy(world, shipEntity, [Room])
    .map((e) => world.get(e, Room))
    .filter((r) => r !== undefined);

  const crew: SavedCrewState[] = ownedBy(world, shipEntity, [Crew, Position])
    .map((e) => {
      const c = world.get(e, Crew)!;
      const p = world.get(e, Position)!;
      let roomId = 0;
      if (origin !== null) {
        const t = tileAt(origin, p.x, p.y);
        const found = rooms.find((r) => t.x >= r.x && t.x < r.x + r.width && t.y >= r.y && t.y < r.y + r.height);
        if (found !== undefined) roomId = found.roomId;
      }
      return {
        name: c.name, race: c.race, crewClass: c.crewClass,
        health: c.health, maxHealth: c.maxHealth,
        skills: { ...c.skills }, roomId,
      };
    });

  if (crew.length === 0) return null;

  return {
    version:              1,
    savedAtIso:           new Date().toISOString(),
    difficulty:           world.resource(Settings).difficulty,
    sectorNumber:         run.sectorNumber,
    sectorTree:           run.sectorTree,
    currentSectorNodeId:  run.currentSectorNodeId,
    starMap:              run.starMap,
    jumpsInCurrentSector: run.jumpsInCurrentSector,
    distanceToExit:       run.distanceToExit,
    planetTheme:          run.planetTheme,
    currentStoryId:       run.currentStoryId,
    narrativeFlags:       [...run.narrativeFlags],
    activeQuests:         run.activeQuests.map((q) => ({ ...q })),
    stats:                { ...run.stats },
    flagshipPhase:        run.flagshipPhase,
    ship: {
      templateId:   run.playerShipTemplateId,
      currentHull:  ship.currentHull,
      maxHull:      ship.maxHull,
      fuel:         ship.fuel,
      scrap:        ship.scrap,
      missiles:     ship.missiles,
      droneParts:   ship.droneParts,
      cargoWeapons:    [...ship.cargoWeapons],
      droneSchematics: [...(ship.droneSchematics ?? [])],
      augments:        [...ship.augments],
      reactorTotal: reactor?.totalPower ?? 8,
      systems,
      weapons,
      crew,
    },
  };
}

/** Saves the current active run to localStorage (permadeath auto-save on star map). */
export function saveActiveRun(world: IWorld): boolean {
  const snap = buildSavedRunSnapshot(world);
  if (snap === null) return false;
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return false;
    window.localStorage.setItem(SAVE_RUN_STORAGE_KEY, JSON.stringify(snap));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedRun(): SavedRunSnapshot | null {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return null;
    const raw = window.localStorage.getItem(SAVE_RUN_STORAGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Partial<SavedRunSnapshot>;
    if (parsed === null || typeof parsed !== 'object' || parsed.version !== 1) return null;
    if (parsed.starMap === undefined || parsed.ship === undefined) return null;
    return parsed as SavedRunSnapshot;
  } catch {
    return null;
  }
}

export function hasSavedRun(): boolean {
  return loadSavedRun() !== null;
}

/** Clears any saved run (called on Permadeath, Victory, or starting a brand-new run). */
export function clearSavedRun(): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.removeItem(SAVE_RUN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Rebuilds the ECS world from a SavedRunSnapshot and positions the ship cleanly. */
export function restoreSavedRun(
  world: IWorld,
  deps: RunDeps,
  snapshot: SavedRunSnapshot,
  canvasSize: { width: number; height: number },
): 'STAR_MAP' {
  // Clean previous run entities
  deps.victory.reset();
  deps.victory.destroyEnemyShip(world);
  deps.drones.recallPlayerDrones(world);

  const oldPlayer = findPlayerShip(world);
  if (oldPlayer !== null) {
    for (const owned of world.query([Owner])) {
      if (world.get(owned, Owner)?.shipEntity === oldPlayer.entity) world.destroyEntity(owned);
    }
    world.destroyEntity(oldPlayer.entity);
  }

  // Restore settings difficulty and RunState
  world.resource(Settings).difficulty = snapshot.difficulty;
  const run = createRunState();
  run.playerShipTemplateId = snapshot.ship.templateId;
  run.sectorNumber         = snapshot.sectorNumber;
  run.sectorTree           = snapshot.sectorTree;
  run.currentSectorNodeId  = snapshot.currentSectorNodeId;
  run.starMap              = snapshot.starMap;
  run.jumpsInCurrentSector = snapshot.jumpsInCurrentSector;
  run.distanceToExit       = snapshot.distanceToExit;
  run.planetTheme          = snapshot.planetTheme;
  run.cachedPlanet         = snapshot.planetTheme !== null && typeof document !== 'undefined'
    ? PlanetGenerator.generatePlanet(snapshot.planetTheme, 300, Math.floor(Math.random() * 999983))
    : null;
  run.currentStoryId       = snapshot.currentStoryId;
  run.narrativeFlags       = [...snapshot.narrativeFlags];
  run.activeQuests         = snapshot.activeQuests.map((q) => ({ ...q }));
  run.stats                = { ...createRunMetrics(), ...snapshot.stats };
  run.flagshipPhase        = snapshot.flagshipPhase ?? 1;
  world.setResource(Run, run);

  // Spawn base ship template for geometry/doors/rooms, then overwrite live state
  const shipTpl = (AssetLoader.getJSON<ShipTemplate[]>('ships') ?? []).find((s) => s.id === snapshot.ship.templateId);
  const origin  = computeShipOrigin(
    'PLAYER',
    shipFootprint(shipTpl?.rooms ?? [], hullSpecOf(snapshot.ship.templateId, 'PLAYER')),
    computeSafeZone(canvasSize.width, canvasSize.height),
  );
  ShipFactory.spawnShip(world, snapshot.ship.templateId, origin.x, origin.y, 'PLAYER');

  const player = findPlayerShip(world);
  if (player === null) return 'STAR_MAP';
  const { entity: shipEntity, ship } = player;

  ship.currentHull  = Math.min(ship.maxHull, snapshot.ship.currentHull);
  ship.fuel         = snapshot.ship.fuel;
  ship.scrap        = snapshot.ship.scrap;
  ship.missiles     = snapshot.ship.missiles;
  ship.droneParts   = snapshot.ship.droneParts;
  ship.cargoWeapons    = [...snapshot.ship.cargoWeapons];
  ship.droneSchematics = [...(snapshot.ship.droneSchematics ?? [])];
  ship.augments        = [...snapshot.ship.augments];

  // Reactor & Systems
  const reactor = world.get(shipEntity, Reactor);
  if (reactor !== undefined) {
    reactor.totalPower   = snapshot.ship.reactorTotal;
    reactor.currentPower = snapshot.ship.reactorTotal;
  }

  // Zero out default powers before applying saved systems
  for (const sysE of ownedBy(world, shipEntity, [System])) {
    const sys = world.get(sysE, System);
    if (sys !== undefined) sys.currentPower = 0;
  }

  let usedPower = 0;
  for (const savedSys of snapshot.ship.systems) {
    let roomEntity = ownedBy(world, shipEntity, [Room]).find((e) => world.get(e, Room)?.system === savedSys.type);
    if (roomEntity === undefined) continue;
    let sys = world.get(roomEntity, System);
    if (sys === undefined) {
      const room = world.get(roomEntity, Room)!;
      sys = {
        _type: 'System', type: savedSys.type, level: savedSys.level, maxCapacity: savedSys.level,
        currentPower: 0, roomId: room.roomId, damageAmount: savedSys.damageAmount,
        zoltanBonus: 0, ionDamage: 0, ionTimer: 0,
      };
      world.addComponent(roomEntity, sys);
      attachSystemParts(world, shipEntity, savedSys.type);
    } else {
      sys.level        = savedSys.level;
      sys.damageAmount = savedSys.damageAmount;
    }
    syncCapacity(world, roomEntity);
    const clampedPower = Math.min(savedSys.currentPower, sys.maxCapacity, Math.max(0, (reactor?.totalPower ?? 0) - usedPower));
    sys.currentPower = clampedPower;
    usedPower += clampedPower;
  }
  if (reactor !== undefined) reactor.currentPower = Math.max(0, reactor.totalPower - usedPower);

  // Replace starting weapons with saved weapons
  for (const wE of ownedBy(world, shipEntity, [Weapon])) world.destroyEntity(wE);
  const allWeapons = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
  for (const sw of snapshot.ship.weapons) {
    const tpl = allWeapons.find((w) => w.id === sw.templateId);
    if (tpl === undefined) continue;
    const wE = world.createEntity();
    const wComp: WeaponComponent = {
      _type: 'Weapon', templateId: tpl.id, charge: 0, maxCharge: tpl.cooldown,
      powerRequired: tpl.powerCost, userPowered: sw.userPowered, isPowered: false,
      targetRoomEntity: undefined, chargeRateMultiplier: 1.0,
    };
    const oComp: OwnerComponent = { _type: 'Owner', shipEntity };
    world.addComponent(wE, wComp);
    world.addComponent(wE, oComp);
  }

  // Replace starting crew with saved crew
  for (const cE of ownedBy(world, shipEntity, [Crew])) world.destroyEntity(cE);
  for (const sc of snapshot.ship.crew) {
    const before = new Set(ownedBy(world, shipEntity, [Crew]));
    ShipFactory.spawnCrewMember(world, {
      name: sc.name, race: sc.race, crewClass: sc.crewClass,
      skills: { ...sc.skills }, roomId: sc.roomId,
    }, shipEntity);
    const created = ownedBy(world, shipEntity, [Crew]).find((e) => !before.has(e));
    if (created !== undefined) {
      const comp = world.get(created, Crew);
      if (comp !== undefined) {
        comp.health = Math.min(comp.maxHealth, Math.max(1, sc.health));
      }
    }
  }

  return 'STAR_MAP';
}
