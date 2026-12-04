import { drawSvg } from '../../engine/svg/DrawSvg';
import { svgRaster } from '../../engine/svg/SvgRaster';
import { BEACON_SIZE, FLEET_FRONT_W, buildBeaconArt, buildFleetFrontArt, type BeaconKind } from './BeaconArt';
import {
  EVENT_BANNER_H, EVENT_BANNER_W, RUN_END_ART_H, RUN_END_ART_W,
  buildEventBannerArt, buildRunEndArt, type EventBannerKind,
} from './EventArt';
import { buildShipArt, shipArtKey } from './ShipArt';
import type { HullAddonKind } from './HullAddonArt';
import { HARDPOINT_OFFSET_Y, type WorldHardpoint } from './ShipHull';
import { WEAPON_ART_H, WEAPON_ART_W, buildWeaponArt, type WeaponArtState } from './WeaponArt';
import { buildEmptyRoomArt, buildRoomInteriorArt } from './RoomInteriorArt';
import { ITEM_ART_SIZE, buildResourcePackArt, buildSystemModuleArt, type ResourcePackKind } from './ItemArt';
import { AUGMENT_ART_SIZE, buildAugmentArt } from './AugmentArt';
import { TILE_SIZE } from '../constants';
import type { WeaponType } from '../data/WeaponType';
import {
  ASTEROID_SIZE, BOLT_H, BOLT_W, FLAK_SIZE, ION_SIZE, MISSILE_H, MISSILE_W,
  buildAsteroidArt, buildBoltArt, buildFlakArt, buildIonArt, buildMissileArt,
} from './ShotArt';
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
  maxHeight = Number.POSITIVE_INFINITY, addons: ReadonlyArray<HullAddonKind> = [],
): number {
  const key = shipArtKey(rooms, spec, addons);
  const pic = svgRaster.get(key, () => {
    const art = buildShipArt(rooms, spec, addons);
    return { svg: art.svg, width: art.width, height: art.height };
  });
  if (pic === null) return 0;
  const width = Math.min(maxWidth, maxHeight * (pic.width / pic.height));
  const h = width * (pic.height / pic.width);
  renderer.drawCanvas(pic.image, cx - width / 2, cy - h / 2, width, h);
  return h;
}

/** A weapon illustration pointing right (+x), top-left at (x, y). Used in Store, Overview, HUD & Loot. */
export function drawWeaponSprite(
  renderer: IRenderer, templateId: string, state: WeaponArtState,
  x: number, y: number, w = WEAPON_ART_W, h = WEAPON_ART_H, fallbackType: WeaponType = 'LASER',
): boolean {
  const key = `weapon:${templateId}:${state}`;
  const pic = svgRaster.get(key, () => ({
    svg: buildWeaponArt(templateId, state, fallbackType), width: WEAPON_ART_W, height: WEAPON_ART_H,
  }));
  if (pic === null) return false;
  renderer.drawCanvas(pic.image, x, y, w, h);
  return true;
}

/**
 * Draws a weapon mounted on a ship hardpoint, mirrored horizontally when `mount.facing === -1`
 * (enemy ships) and offset backwards by `recoilPx` when firing.
 */
export function drawWeaponMounted(
  renderer: IRenderer, templateId: string, state: WeaponArtState, mount: WorldHardpoint,
  scale = 0.78, recoilPx = 0, fallbackType: WeaponType = 'LASER',
): boolean {
  const key = `weapon:${templateId}:${state}`;
  const pic = svgRaster.get(key, () => ({
    svg: buildWeaponArt(templateId, state, fallbackType), width: WEAPON_ART_W, height: WEAPON_ART_H,
  }));
  if (pic === null) return false;
  const w = WEAPON_ART_W * scale;
  const h = WEAPON_ART_H * scale;
  const ctx = renderer.getContext();
  ctx.save();
  ctx.translate(mount.x - mount.facing * recoilPx, mount.y + mount.dir * HARDPOINT_OFFSET_Y);
  if (mount.facing < 0) ctx.scale(-1, 1);
  // Anchor near the breech (1/3 from left) so the barrel extends cleanly forward past the bracket.
  ctx.drawImage(pic.image, -w * 0.3, -h / 2, w, h);
  ctx.restore();
  return true;
}

/** Kinds of weapon fire with their own picture. */
export type ShotKind = 'LASER' | 'ION' | 'MISSILE' | 'FLAK' | 'ASTEROID';

/** A shot centred on (x, y), pointing along `angle` (radians). Returns false while decoding. */
export function drawShot(
  renderer: IRenderer, kind: ShotKind, faction: FactionComponent['id'], x: number, y: number, angle: number, frame: 0 | 1 = 0,
): boolean {
  const [key, w, h, build]: [string, number, number, () => string] =
    kind === 'MISSILE'  ? [`shot:missile:${faction}`, MISSILE_W, MISSILE_H, () => buildMissileArt(faction)]
    : kind === 'ION'    ? [`shot:ion:${frame}`, ION_SIZE, ION_SIZE, () => buildIonArt(frame)]
    : kind === 'FLAK'   ? [`shot:flak:${frame}`, FLAK_SIZE, FLAK_SIZE, () => buildFlakArt(frame)]
    : kind === 'ASTEROID' ? [`shot:asteroid:${frame}`, ASTEROID_SIZE, ASTEROID_SIZE, () => buildAsteroidArt(frame)]
    :                     [`shot:bolt:${faction}`, BOLT_W, BOLT_H, () => buildBoltArt(faction)];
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
  mark: 1 | 2 = 1,
): boolean {
  const s = DRONE_ART_SIZE;
  const pic = svgRaster.get(`drone:${type}:${faction}:${mark}`, () => ({ svg: buildDroneArt(type, faction, mark), width: s, height: s }));
  if (pic === null) return false;
  renderer.drawCanvasRotated(pic.image, x, y, s, s, angle);
  return true;
}

/** Top-down room hardware for an installed system, drawn at room top-left (x, y). */
export function drawRoomInterior(
  renderer: IRenderer, type: SystemType, tilesW: number, tilesH: number, powered: boolean, x: number, y: number,
): void {
  const w = tilesW * TILE_SIZE, h = tilesH * TILE_SIZE;
  drawSvg(renderer, `interior:${type}:${tilesW}x${tilesH}:${powered ? 1 : 0}`,
    () => ({ svg: buildRoomInteriorArt(type, tilesW, tilesH, powered), width: w, height: h }), x, y);
}

/** Subtle floor plates/crates for an empty room slot (not yet carrying a system). */
export function drawEmptyRoomInterior(
  renderer: IRenderer, tilesW: number, tilesH: number, x: number, y: number,
): void {
  const w = tilesW * TILE_SIZE, h = tilesH * TILE_SIZE;
  drawSvg(renderer, `interior:empty:${tilesW}x${tilesH}`,
    () => ({ svg: buildEmptyRoomArt(tilesW, tilesH), width: w, height: h }), x, y);
}

/** Colourful shop/loot illustration for a consumable resource or repair pack. */
export function drawResourcePack(
  renderer: IRenderer, kind: ResourcePackKind, amount: number, x: number, y: number, size = ITEM_ART_SIZE,
): void {
  const bucket = amount >= 3 ? 3 : 1;
  drawSvg(renderer, `item:${kind}:${bucket}`,
    () => ({ svg: buildResourcePackArt(kind, bucket), width: ITEM_ART_SIZE, height: ITEM_ART_SIZE }), x, y, size, size);
}

/** Technical hardware module card illustration for a ship system. */
export function drawSystemModule(
  renderer: IRenderer, type: SystemType, x: number, y: number, size = ITEM_ART_SIZE,
): void {
  drawSvg(renderer, `sysmod:${type}`,
    () => ({ svg: buildSystemModuleArt(type), width: ITEM_ART_SIZE, height: ITEM_ART_SIZE }), x, y, size, size);
}

/** Hardware module SVG for an augment. */
export function drawAugmentIcon(
  renderer: IRenderer, augmentId: string, x: number, y: number, size = AUGMENT_ART_SIZE,
): void {
  drawSvg(renderer, `augment:${augmentId}`,
    () => ({ svg: buildAugmentArt(augmentId), width: AUGMENT_ART_SIZE, height: AUGMENT_ART_SIZE }), x, y, size, size);
}

/** Atmospheric header banner for an event modal, top-left at (x, y). */
export function drawEventBanner(
  renderer: IRenderer, kind: EventBannerKind, x: number, y: number, w = EVENT_BANNER_W, h = EVENT_BANNER_H,
): void {
  drawSvg(renderer, `event-banner:${kind}`,
    () => ({ svg: buildEventBannerArt(kind), width: EVENT_BANNER_W, height: EVENT_BANNER_H }), x, y, w, h);
}

/** End-of-run illustration (shattered wreck on loss, triumphant cruiser on win). */
export function drawRunEndArt(renderer: IRenderer, won: boolean, cx: number, cy: number): void {
  const w = RUN_END_ART_W, h = RUN_END_ART_H;
  drawSvg(renderer, `run-end:${won ? 'won' : 'lost'}`,
    () => ({ svg: buildRunEndArt(won), width: w, height: h }), cx - w / 2, cy - h / 2);
}
