import type { ShipTemplate } from '../data/ShipTemplate';
import type { StarMap } from '../data/StarMap';
import type { RunState } from '../resources/RunState';

/** Ship template of the boss waiting at the exit beacon of the last sector (data/ships.json). */
export const FLAGSHIP_ID = 'rebel_flagship';

/** Three escalating boss phases as in original FTL. */
export type FlagshipPhase = 1 | 2 | 3;

export const FLAGSHIP_FINAL_PHASE: FlagshipPhase = 3;

export interface FlagshipPhaseConfig {
  readonly phase:         FlagshipPhase;
  readonly name:          string;
  readonly maxHull:       number;
  readonly shieldLevel:   number;
  readonly weapons:       readonly string[];
  readonly superShield:   number;
  /** Seconds between Power/Drone Surges (0 = no surge in Phase 1). */
  readonly surgeInterval: number;
  readonly surgeShots:    number;
  readonly surgeLabel:    string;
}

const PHASE_CONFIGS: Readonly<Record<FlagshipPhase, FlagshipPhaseConfig>> = {
  1: {
    phase:         1,
    name:          'Rebel Flagship (Phase 1/3)',
    maxHull:       20,
    shieldLevel:   6, // 3 shield layers
    weapons:       ['burst_laser_2', 'artemis_missile', 'ion_blast_1'],
    superShield:   0,
    surgeInterval: 0,
    surgeShots:    0,
    surgeLabel:    '',
  },
  2: {
    phase:         2,
    name:          'Flagship — Drone Surge (2/3)',
    maxHull:       22,
    shieldLevel:   6, // 3 shield layers
    weapons:       ['burst_laser_2', 'artemis_missile', 'halberd_beam'],
    superShield:   0,
    surgeInterval: 17,
    surgeShots:    4,
    surgeLabel:    'DRONE SURGE',
  },
  3: {
    phase:         3,
    name:          'Flagship — Power Surge (3/3)',
    maxHull:       20,
    shieldLevel:   6, // 3 shield layers + 8 HP Zoltan Super-Shield
    weapons:       ['burst_laser_3', 'artemis_missile'],
    superShield:   8,
    surgeInterval: 19,
    surgeShots:    6,
    surgeLabel:    'POWER SURGE',
  },
};

export function flagshipPhaseConfig(phase: FlagshipPhase): FlagshipPhaseConfig {
  return PHASE_CONFIGS[phase];
}

/** Builds the phase-specific Rebel Flagship template from the base JSON blueprint. */
export function buildFlagshipTemplate(base: ShipTemplate, phase: FlagshipPhase): ShipTemplate {
  const cfg = PHASE_CONFIGS[phase];
  const tpl = structuredClone(base);
  tpl.name = cfg.name;
  tpl.maxHull = cfg.maxHull;
  tpl.startingWeapons = [...cfg.weapons];
  tpl.startingResources.missiles = 20;

  // Ensure Shields & Weapons levels match the phase configuration and reactor can power everything.
  for (const sys of tpl.systems) {
    if (sys.type === 'SHIELDS') sys.level = cfg.shieldLevel;
    if (sys.type === 'WEAPONS') sys.level = Math.max(sys.level, 6);
  }
  const requiredPower = tpl.systems.reduce((sum, s) => sum + s.level, 0);
  tpl.startingReactorPower = Math.max(tpl.startingReactorPower, requiredPower);
  return tpl;
}

/**
 * True in the last sector of a run (the BOSS sector). As in the original, its exit beacon
 * does not lead on to another sector: the 3-phase flagship waits there.
 */
export function isFinalSector(map: StarMap | null): boolean {
  return map?.sector?.type === 'BOSS';
}

/**
 * After defeating Phase 1 or Phase 2, advances `run.flagshipPhase` and relocates the Flagship
 * beacon 1 hop away on the Sector 8 map so the player can repair/upgrade and re-engage cleanly.
 */
export function retreatFlagshipOnMap(run: RunState): void {
  if (run.flagshipPhase >= FLAGSHIP_FINAL_PHASE) return;
  run.flagshipPhase = (run.flagshipPhase + 1) as FlagshipPhase;

  const map = run.starMap;
  if (map === null) return;
  const curId = map.currentNodeId;
  for (const n of map.nodes) n.isExit = false;

  // Pick a directly connected neighbour so the player can jump straight to the next phase.
  const neighbours: number[] = [];
  for (const [a, b] of map.edges) {
    if (a === curId) neighbours.push(b);
    else if (b === curId) neighbours.push(a);
  }
  const targetId = neighbours.find((id) => map.nodes[id] !== undefined) ?? (curId === 0 ? 1 : 0);
  const target = map.nodes[targetId];
  if (target !== undefined) {
    target.isExit     = true;
    target.visibility = 'VISIBLE';
    target.nodeType   = 'COMBAT';
    target.hazard     = null;
    target.label      = `FLAGSHIP (P${run.flagshipPhase})`;
  }
}
