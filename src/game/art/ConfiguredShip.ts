import { TILE_SIZE } from '../constants';
import { svgRaster } from '../../engine/svg/SvgRaster';
import { COLOR, withAlpha } from '../../engine/ui/Theme';
import { SYSTEM_STATE_ART } from './ArtPalette';
import { collectHullAddons } from './HullAddonArt';
import { buildShipArt, shipArtKey } from './ShipArt';
import { shipHardpoints, type HullRoom } from './ShipHull';
import {
  drawCrewFigure, drawEmptyRoomInterior, drawRoomInterior, drawSystemIcon, drawWeaponMounted,
} from './ArtSprites';
import type { IRenderer } from '../../engine/IRenderer';
import type { HullSpec } from './HullStyle';
import type { CrewRace } from '../data/CrewRace';
import type { SystemType } from '../data/SystemType';

/** One room of a configured ship preview, with its currently installed system (if any). */
export interface PreviewRoom extends HullRoom {
  readonly roomId?: number;
  readonly installedSystem?: SystemType;
}

/** Crew member shown standing in its room inside a ship preview. */
export interface PreviewCrew {
  readonly race: CrewRace;
  readonly roomId: number;
}

/** Optional ghost preview shown when hovering a Store item (weapon, system or hull augment). */
export type ShipHoverPreview =
  | { readonly kind: 'WEAPON';  readonly weaponId: string }
  | { readonly kind: 'SYSTEM';  readonly systemType: SystemType }
  | { readonly kind: 'AUGMENT'; readonly augmentId: string };

/** Complete visual configuration of a ship for Hangar, Ship Overview and Store previews. */
export interface ConfiguredShipSpec {
  readonly spec: HullSpec;
  readonly rooms: readonly PreviewRoom[];
  readonly weapons: readonly string[];
  readonly augments?: readonly string[];
  readonly crew?: readonly PreviewCrew[];
  readonly hover?: ShipHoverPreview | null;
}

/**
 * Draws a fully configured ship (hull + installed external add-ons + room interiors + system
 * icons + actually mounted weapons + optional crew + optional Store hover ghost preview),
 * scaled uniformly to fit inside `maxWidth × maxHeight` centred on `(cx, cy)`.
 *
 * Uses the exact same SVG builders as live combat, guaranteeing visual 1:1 coherence.
 */
export function drawConfiguredShip(
  renderer: IRenderer,
  config: ConfiguredShipSpec,
  cx: number,
  cy: number,
  maxWidth: number,
  maxHeight: number,
): { readonly width: number; readonly height: number } {
  if (config.rooms.length === 0 || maxWidth <= 0 || maxHeight <= 0) return { width: 0, height: 0 };

  const installedSystems: SystemType[] = [];
  for (const r of config.rooms) {
    if (r.installedSystem !== undefined) installedSystems.push(r.installedSystem);
  }
  const previewSystems = config.hover?.kind === 'SYSTEM'
    ? [...installedSystems, config.hover.systemType]
    : installedSystems;
  const previewAugments = config.hover?.kind === 'AUGMENT'
    ? [...(config.augments ?? []), config.hover.augmentId]
    : (config.augments ?? []);
  const addons = collectHullAddons(previewSystems, previewAugments);

  const key = shipArtKey(config.rooms, config.spec, addons);
  const art = buildShipArt(config.rooms, config.spec, addons);
  const pic = svgRaster.get(key, () => ({ svg: art.svg, width: art.width, height: art.height }));
  if (pic === null) return { width: 0, height: 0 };

  const scale = Math.min(maxWidth / pic.width, maxHeight / pic.height);
  const drawW = pic.width * scale;
  const drawH = pic.height * scale;
  const left  = cx - drawW / 2;
  const top   = cy - drawH / 2;

  const ctx = renderer.getContext();
  ctx.save();
  ctx.translate(left, top);
  ctx.scale(scale, scale);

  // 1. Hull + external add-ons + floors + walls.
  ctx.drawImage(pic.image, 0, 0, art.width, art.height);

  // 2. Room interiors & system icons (in art-local grid pixels, starting at art.originX/Y).
  const ox = art.originX;
  const oy = art.originY;
  for (const r of config.rooms) {
    const rx = ox + r.x * TILE_SIZE;
    const ry = oy + r.y * TILE_SIZE;
    const rw = r.width * TILE_SIZE;
    const rh = r.height * TILE_SIZE;
    const isHoverSlot = config.hover?.kind === 'SYSTEM'
      && r.installedSystem === undefined && r.system === config.hover.systemType;

    if (r.installedSystem !== undefined) {
      drawRoomInterior(renderer, r.installedSystem, r.width, r.height, true, rx, ry);
      drawSystemIcon(renderer, r.installedSystem, SYSTEM_STATE_ART.powered,
        Math.round(rx + rw / 2 - 11), Math.round(ry + rh / 2 - 11), 22);
    } else if (isHoverSlot && config.hover?.kind === 'SYSTEM') {
      // Ghost highlight inside the exact room where the hovered store system will be built!
      renderer.drawRect(rx + 1, ry + 1, rw - 2, rh - 2, withAlpha(COLOR.accent, 0.25), true);
      renderer.drawRect(rx + 1, ry + 1, rw - 2, rh - 2, COLOR.accent, false);
      ctx.save();
      ctx.globalAlpha = 0.8;
      drawRoomInterior(renderer, config.hover.systemType, r.width, r.height, true, rx, ry);
      drawSystemIcon(renderer, config.hover.systemType, COLOR.accent,
        Math.round(rx + rw / 2 - 11), Math.round(ry + rh / 2 - 11), 22);
      ctx.restore();
    } else {
      drawEmptyRoomInterior(renderer, r.width, r.height, rx, ry);
    }
  }

  // 3. Mounted weapons on the 4 hardpoints.
  const hardpoints = shipHardpoints(config.rooms, config.spec, ox, oy);
  config.weapons.forEach((weaponId, i) => {
    const hp = hardpoints[i];
    if (hp !== undefined) drawWeaponMounted(renderer, weaponId, 'lit', hp, 0.78, 0);
  });

  // Ghost weapon preview on the next free hardpoint when hovering a Store weapon!
  if (config.hover?.kind === 'WEAPON') {
    const slot = config.weapons.length < hardpoints.length ? config.weapons.length : hardpoints.length - 1;
    const hp = hardpoints[slot];
    if (hp !== undefined) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      renderer.drawCircle(hp.x, hp.y + hp.dir * 7, 13, withAlpha(COLOR.accent, 0.28), true);
      renderer.drawCircle(hp.x, hp.y + hp.dir * 7, 13, COLOR.accent, false, 1.5);
      drawWeaponMounted(renderer, config.hover.weaponId, 'ready', hp, 0.78, 0);
      ctx.restore();
    }
  }

  // 4. Optional standing crew figures inside their assigned rooms.
  if (config.crew !== undefined && config.crew.length > 0) {
    const byRoom = new Map<number, number>();
    for (const member of config.crew) {
      const room = config.rooms.find((r) => r.roomId === member.roomId) ?? config.rooms[0];
      if (room === undefined) continue;
      const idx = byRoom.get(member.roomId) ?? 0;
      byRoom.set(member.roomId, idx + 1);
      const tx = idx % room.width;
      const ty = Math.floor(idx / room.width) % room.height;
      const fx = ox + (room.x + tx + 0.5) * TILE_SIZE;
      const fy = oy + (room.y + ty + 0.88) * TILE_SIZE;
      drawCrewFigure(renderer, member.race, config.spec.faction, 0, fx, fy, 0.72);
    }
  }

  ctx.restore();
  return { width: drawW, height: drawH };
}
