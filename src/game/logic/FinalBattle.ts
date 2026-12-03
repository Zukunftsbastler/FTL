import type { StarMap } from '../data/StarMap';

/** Ship template of the boss waiting at the exit beacon of the last sector (data/ships.json). */
export const FLAGSHIP_ID = 'rebel_flagship';

/**
 * True in the last sector of a run (the BOSS sector). As in the original, its exit beacon
 * does not lead on to another sector: the flagship waits there, and destroying it wins the run.
 */
export function isFinalSector(map: StarMap | null): boolean {
  return map?.sector?.type === 'BOSS';
}
