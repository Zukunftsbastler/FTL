import { drawSvg } from '../../engine/svg/DrawSvg';
import { buildSystemIcon } from './SystemIconArt';
import { BREACH_SIZE, FLAME_H, FLAME_W, buildBreachArt, buildFlameArt, type FlameFrame } from './HazardArt';
import { CREW_ART_H, CREW_ART_W, buildCrewArt, type CrewFrame } from './CrewArt';
import type { IRenderer } from '../../engine/IRenderer';
import type { SvgPicture } from '../../engine/svg/SvgRaster';
import type { FactionComponent } from '../components/FactionComponent';
import type { CrewRace } from '../data/CrewRace';
import type { SystemType } from '../data/SystemType';

/**
 * Small pictures render code draws often, each through the shared rasterizer with a key
 * that names everything the picture depends on.
 */

/** A system icon of `size` px in one colour, top-left at (x, y). */
export function drawSystemIcon(renderer: IRenderer, type: SystemType, color: string, x: number, y: number, size: number): void {
  drawSvg(renderer, `icon:${type}:${color}:${size}`, () => ({ svg: buildSystemIcon(type, color, size), width: size, height: size }), x, y);
}

/** A flame standing on (x, y) (bottom centre). */
export function drawFlame(renderer: IRenderer, frame: FlameFrame, x: number, y: number): void {
  drawSvg(renderer, `flame:${frame}`, () => ({ svg: buildFlameArt(frame), width: FLAME_W, height: FLAME_H }), x - FLAME_W / 2, y - FLAME_H);
}

/** A hull breach centred on (x, y). */
export function drawBreach(renderer: IRenderer, x: number, y: number): void {
  drawSvg(renderer, 'breach', () => ({ svg: buildBreachArt(), width: BREACH_SIZE, height: BREACH_SIZE }), x - BREACH_SIZE / 2, y - BREACH_SIZE / 2);
}

/** All crew pictures (every race, faction and walk frame), for `svgRaster.preload`. */
export function crewPreloadList(): Array<readonly [string, () => SvgPicture]> {
  const list: Array<readonly [string, () => SvgPicture]> = [];
  for (const race of CREW_RACES) {
    for (const faction of ['PLAYER', 'ENEMY'] as const) {
      for (const frame of [0, 1, 2] as const) list.push([crewKey(race, faction, frame), crewPicture(race, faction, frame)]);
    }
  }
  return list;
}

const CREW_RACES: readonly CrewRace[] = ['HUMAN', 'ENGI', 'MANTIS', 'ROCKMAN', 'ZOLTAN', 'SLUG', 'LANIUS', 'CRYSTAL'];

function crewKey(race: CrewRace, faction: FactionComponent['id'], frame: CrewFrame): string {
  return `crew:${race}:${faction}:${frame}`;
}

function crewPicture(race: CrewRace, faction: FactionComponent['id'], frame: CrewFrame): () => SvgPicture {
  return () => ({ svg: buildCrewArt(race, faction, frame), width: CREW_ART_W, height: CREW_ART_H });
}

/** A crew figure standing with its feet at (x, y), drawn at `scale` (1 = on the ship). */
export function drawCrewFigure(
  renderer: IRenderer, race: CrewRace, faction: FactionComponent['id'], frame: CrewFrame,
  x: number, y: number, scale = 1,
): void {
  const w = CREW_ART_W * scale, h = CREW_ART_H * scale;
  drawSvg(renderer, crewKey(race, faction, frame), crewPicture(race, faction, frame), x - w / 2, y - h, w, h);
}
