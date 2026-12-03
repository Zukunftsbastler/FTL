import { drawSvg } from '../../engine/svg/DrawSvg';
import { svgRaster } from '../../engine/svg/SvgRaster';
import { BEACON_SIZE, FLEET_FRONT_W, buildBeaconArt, buildFleetFrontArt, type BeaconKind } from './BeaconArt';
import { buildShipArt, shipArtKey } from './ShipArt';
import { BOLT_H, BOLT_W, ION_SIZE, MISSILE_H, MISSILE_W, buildBoltArt, buildIonArt, buildMissileArt } from './ShotArt';
import { DRONE_ART_SIZE, buildDroneArt } from './DroneArt';
import type { DroneComponent } from '../components/DroneComponent';
import type { HullRoom } from './ShipHull';
import type { HullSpec } from './HullStyle';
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

/** A beacon centred on (x, y), drawn `size` px wide. */
export function drawBeacon(renderer: IRenderer, kind: BeaconKind, color: string, x: number, y: number, size = BEACON_SIZE): void {
  drawSvg(renderer, `beacon:${kind}:${color}`, () => ({ svg: buildBeaconArt(kind, color), width: BEACON_SIZE, height: BEACON_SIZE }),
    x - size / 2, y - size / 2, size, size);
}

/** The rebel fleet's front with its edge at x (the occupied zone left of it is filled by the caller). */
export function drawFleetFront(renderer: IRenderer, x: number, height: number, color: string): void {
  const h = Math.round(height);
  drawSvg(renderer, `fleet:${h}:${color}`, () => ({ svg: buildFleetFrontArt(h, color), width: FLEET_FRONT_W, height: h }),
    x - FLEET_FRONT_W + 20, 0);
}

/**
 * A ship picture scaled to `width` px and centred on (cx, cy) — for previews and map markers.
 * Returns the drawn height (0 while the picture is still decoding).
 */
export function drawShipMiniature(
  renderer: IRenderer, rooms: readonly HullRoom[], spec: HullSpec, cx: number, cy: number, maxWidth: number,
  maxHeight = Number.POSITIVE_INFINITY,
): number {
  const key = shipArtKey(rooms, spec);
  const pic = svgRaster.get(key, () => {
    const art = buildShipArt(rooms, spec);
    return { svg: art.svg, width: art.width, height: art.height };
  });
  if (pic === null) return 0;
  const width = Math.min(maxWidth, maxHeight * (pic.width / pic.height));
  const h = width * (pic.height / pic.width);
  renderer.drawCanvas(pic.image, cx - width / 2, cy - h / 2, width, h);
  return h;
}

/** Kinds of weapon fire with their own picture. */
export type ShotKind = 'LASER' | 'ION' | 'MISSILE';

/** A shot centred on (x, y), pointing along `angle` (radians). Returns false while decoding. */
export function drawShot(
  renderer: IRenderer, kind: ShotKind, faction: FactionComponent['id'], x: number, y: number, angle: number, frame: 0 | 1 = 0,
): boolean {
  const [key, w, h, build]: [string, number, number, () => string] =
    kind === 'MISSILE' ? [`shot:missile:${faction}`, MISSILE_W, MISSILE_H, () => buildMissileArt(faction)]
    : kind === 'ION'   ? [`shot:ion:${frame}`, ION_SIZE, ION_SIZE, () => buildIonArt(frame)]
    :                    [`shot:bolt:${faction}`, BOLT_W, BOLT_H, () => buildBoltArt(faction)];
  const pic = svgRaster.get(key, () => ({ svg: build(), width: w, height: h }));
  if (pic === null) return false;
  // The bolt's head (bright end) is its right edge: draw it so the head sits on (x, y).
  const back = kind === 'LASER' ? w / 2 - 4 : 0;
  renderer.drawCanvasRotated(pic.image, x - Math.cos(angle) * back, y - Math.sin(angle) * back, w, h, angle);
  return true;
}

/** A drone centred on (x, y), facing `angle` (radians). Returns false while decoding. */
export function drawDrone(
  renderer: IRenderer, type: DroneComponent['droneType'], faction: FactionComponent['id'], x: number, y: number, angle: number,
): boolean {
  const s = DRONE_ART_SIZE;
  const pic = svgRaster.get(`drone:${type}:${faction}`, () => ({ svg: buildDroneArt(type, faction), width: s, height: s }));
  if (pic === null) return false;
  renderer.drawCanvasRotated(pic.image, x, y, s, s, angle);
  return true;
}
