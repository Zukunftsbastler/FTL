import type { FactionComponent } from '../components/FactionComponent';

/**
 * Body shape of a ship. The layout of the rooms decides the size and the column-by-column
 * outline; the style decides nose, fins, engines and details.
 */
export type HullStyle = 'CRUISER' | 'FIGHTER' | 'SCOUT' | 'DRONE' | 'RAIDER' | 'FLAGSHIP';

/** What the hull drawing needs to know about a ship besides its rooms. */
export interface HullSpec {
  /** The player's ship flies right (nose right), every other ship left. */
  readonly faction: FactionComponent['id'];
  readonly style: HullStyle;
}

/** Shape parameters of a style, in pixels or tiles (×T) as named. */
export interface HullStyleParams {
  /** Hull metal between the rooms and open space. */
  readonly margin: number;
  /** Corner rounding of the outline. */
  readonly radius: number;
  /** Nose length in tiles. */
  readonly noseLen: number;
  /** How far the nose keeps its full height before it tapers (0 = pointed wedge, 1 = blunt). */
  readonly noseShoulder: number;
  /** Flat front instead of a point (automated ships). */
  readonly bluntNose: boolean;
  /** Fin span above and below the hull, in tiles (top and bottom may differ). */
  readonly finTop: number;
  readonly finBottom: number;
  /** How far the fin tip leans back behind the stern, in tiles. */
  readonly finSweep: number;
  /** A second, smaller pair of fins halfway along the hull. */
  readonly midFins: boolean;
  /** Engine pods behind the stern. */
  readonly pods: number;
  readonly canopy: 'glass' | 'eye';
  /** Small armour spikes along the hull edge. */
  readonly spikes: boolean;
}

export const HULL_STYLE: Record<HullStyle, HullStyleParams> = {
  CRUISER:  { margin: 16, radius: 16, noseLen: 1.3, noseShoulder: 0.35, bluntNose: false, finTop: 0.8, finBottom: 0.8, finSweep: 0.35, midFins: false, pods: 2, canopy: 'glass', spikes: false },
  FIGHTER:  { margin: 16, radius: 5,  noseLen: 1.6, noseShoulder: 0.55, bluntNose: false, finTop: 0.9, finBottom: 0.9, finSweep: 0.1,  midFins: false, pods: 2, canopy: 'glass', spikes: false },
  SCOUT:    { margin: 11, radius: 8,  noseLen: 2.2, noseShoulder: 0.7,  bluntNose: false, finTop: 0.5, finBottom: 0.5, finSweep: 0.5,  midFins: false, pods: 1, canopy: 'glass', spikes: false },
  DRONE:    { margin: 14, radius: 3,  noseLen: 0.7, noseShoulder: 0.5,  bluntNose: true,  finTop: 0.6, finBottom: 0.6, finSweep: 0,    midFins: true,  pods: 3, canopy: 'eye',   spikes: false },
  RAIDER:   { margin: 15, radius: 4,  noseLen: 1.4, noseShoulder: 0.5,  bluntNose: false, finTop: 1.1, finBottom: 0.6, finSweep: 0.3,  midFins: false, pods: 2, canopy: 'glass', spikes: true },
  FLAGSHIP: { margin: 18, radius: 10, noseLen: 1.4, noseShoulder: 0.45, bluntNose: false, finTop: 1.0, finBottom: 1.0, finSweep: 0.25, midFins: true,  pods: 4, canopy: 'glass', spikes: false },
};

/** The hull style of a ship, from its blueprint id: the player flies a cruiser. */
export function hullSpecOf(shipId: string, faction: FactionComponent['id']): HullSpec {
  if (faction === 'PLAYER') return { faction, style: 'CRUISER' };
  const style: HullStyle =
      shipId.startsWith('auto_')  ? 'DRONE'
    : shipId.includes('flagship') ? 'FLAGSHIP'
    : shipId.includes('scout')    ? 'SCOUT'
    : shipId.startsWith('pirate') ? 'RAIDER'
    :                               'FIGHTER';
  return { faction, style };
}
