import { describe, expect, it } from 'vitest';
import shipsJson from '../../data/ships.json';
import weaponsJson from '../../data/weapons.json';
import augmentsJson from '../../data/augments.json';
import { TILE_SIZE } from '../../src/game/constants.ts';
import { buildCrewArt } from '../../src/game/art/CrewArt.ts';
import { hullSpecOf } from '../../src/game/art/HullStyle.ts';
import { buildShipArt, mirrorRooms } from '../../src/game/art/ShipArt.ts';
import { shipHardpoints } from '../../src/game/art/ShipHull.ts';
import { collectHullAddons } from '../../src/game/art/HullAddonArt.ts';
import { buildWeaponArt } from '../../src/game/art/WeaponArt.ts';
import { buildEmptyRoomArt, buildRoomInteriorArt } from '../../src/game/art/RoomInteriorArt.ts';
import { buildResourcePackArt, buildSystemModuleArt, type ResourcePackKind } from '../../src/game/art/ItemArt.ts';
import { buildAugmentArt } from '../../src/game/art/AugmentArt.ts';
import { buildSystemIcon } from '../../src/game/art/SystemIconArt.ts';
import { buildBeaconArt, buildFleetFrontArt, type BeaconKind } from '../../src/game/art/BeaconArt.ts';
import { buildDroneArt } from '../../src/game/art/DroneArt.ts';
import { buildEventBannerArt, buildRunEndArt, type EventBannerKind } from '../../src/game/art/EventArt.ts';
import { buildAsteroidArt, buildBoltArt, buildFlakArt, buildIonArt, buildMissileArt } from '../../src/game/art/ShotArt.ts';
import type { AugmentTemplate } from '../../src/game/data/AugmentTemplate.ts';
import type { DroneType } from '../../src/game/data/DroneType.ts';
import type { CrewRace } from '../../src/game/data/CrewRace.ts';
import type { ShipTemplate } from '../../src/game/data/ShipTemplate.ts';
import type { SystemType } from '../../src/game/data/SystemType.ts';
import type { WeaponTemplate } from '../../src/game/data/WeaponTemplate.ts';

const RACES: CrewRace[] = ['HUMAN', 'ENGI', 'MANTIS', 'ROCKMAN', 'ZOLTAN', 'SLUG', 'LANIUS', 'CRYSTAL'];
const SYSTEMS: SystemType[] = ['SHIELDS', 'ENGINES', 'WEAPONS', 'OXYGEN', 'MEDBAY', 'PILOTING', 'SENSORS', 'DOORS', 'CLOAKING', 'TELEPORTER', 'DRONE_CONTROL', 'HACKING'];

/** True if every opened tag is closed in order (enough to catch builder slips without a DOM). */
function balanced(svg: string): boolean {
  const stack: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    const [, closing, tag, selfClosing] = m;
    if (selfClosing === '/') continue;
    if (closing === '/') { if (stack.pop() !== tag) return false; } else stack.push(tag);
  }
  return stack.length === 0;
}

describe('art builders', () => {
  it('every race has a well-formed figure for both factions and every frame', () => {
    for (const race of RACES) {
      for (const faction of ['PLAYER', 'ENEMY'] as const) {
        for (const frame of [0, 1, 2] as const) {
          const svg = buildCrewArt(race, faction, frame);
          expect(balanced(svg), `${race} ${faction} ${frame}`).toBe(true);
          expect(svg).toContain('<svg');
        }
      }
      // Walking changes the picture.
      expect(buildCrewArt(race, 'PLAYER', 1)).not.toBe(buildCrewArt(race, 'PLAYER', 0));
    }
  });

  it('every system has its own icon', () => {
    const icons = SYSTEMS.map((t) => buildSystemIcon(t, '#ffffff'));
    for (const svg of icons) expect(balanced(svg)).toBe(true);
    expect(new Set(icons).size).toBe(SYSTEMS.length);
  });

  it('every ship builds a hull that contains its whole grid', () => {
    for (const tpl of shipsJson as ShipTemplate[]) {
      for (const faction of ['PLAYER', 'ENEMY'] as const) {
        const art = buildShipArt(tpl.rooms, hullSpecOf(tpl.id, faction));
        expect(balanced(art.svg), tpl.id).toBe(true);
        const gridW = Math.max(...tpl.rooms.map((r) => r.x + r.width)) * TILE_SIZE;
        const gridH = Math.max(...tpl.rooms.map((r) => r.y + r.height)) * TILE_SIZE;
        expect(art.originX).toBeGreaterThan(0);
        expect(art.originY).toBeGreaterThan(0);
        expect(art.originX + gridW).toBeLessThan(art.width);
        expect(art.originY + gridH).toBeLessThan(art.height);
      }
    }
  });

  it('mirroring a layout twice gives it back', () => {
    const rooms = (shipsJson as ShipTemplate[])[0].rooms;
    expect(mirrorRooms(mirrorRooms(rooms))).toEqual(rooms);
  });

  it('every beacon kind and the fleet front are well-formed', () => {
    const kinds: BeaconKind[] = ['UNKNOWN', 'EVENT', 'COMBAT', 'STORE', 'DISTRESS', 'QUEST', 'EXIT', 'VISITED'];
    for (const kind of kinds) expect(balanced(buildBeaconArt(kind, '#ffffff')), kind).toBe(true);
    expect(balanced(buildFleetFrontArt(820, '#ff0000'))).toBe(true);
  });

  it('every shot and drone picture is well-formed, with distinct drone silhouettes and Mark II trims', () => {
    for (const faction of ['PLAYER', 'ENEMY'] as const) {
      expect(balanced(buildBoltArt(faction))).toBe(true);
      expect(balanced(buildMissileArt(faction))).toBe(true);
    }
    expect(balanced(buildIonArt(0)) && balanced(buildIonArt(1))).toBe(true);
    expect(balanced(buildFlakArt(0)) && balanced(buildFlakArt(1))).toBe(true);
    expect(balanced(buildAsteroidArt(0)) && balanced(buildAsteroidArt(1))).toBe(true);
    const types: DroneType[] = ['EXTERNAL_COMBAT', 'EXTERNAL_DEFENSE', 'INTERNAL_SUPPORT', 'INTERNAL_COMBAT', 'BOARDING'];
    const drones = types.map((t) => buildDroneArt(t, 'PLAYER'));
    drones.forEach((svg, i) => expect(balanced(svg), types[i]).toBe(true));
    expect(new Set(drones).size).toBe(types.length);
    // Mark II external drones have distinct trim/barrels from Mark I.
    expect(buildDroneArt('EXTERNAL_COMBAT', 'PLAYER', 2)).not.toBe(buildDroneArt('EXTERNAL_COMBAT', 'PLAYER', 1));
    expect(buildDroneArt('EXTERNAL_DEFENSE', 'PLAYER', 2)).not.toBe(buildDroneArt('EXTERNAL_DEFENSE', 'PLAYER', 1));
  });

  it('every event banner and run-end vignette is well-formed and distinct', () => {
    const banners: EventBannerKind[] = [
      'STATION', 'DERELICT', 'DISTRESS', 'SOLAR_FLARE', 'ASTEROIDS', 'ION_STORM', 'STORY', 'SPACE',
    ];
    const svgs = banners.map((kind) => {
      const svg = buildEventBannerArt(kind);
      expect(balanced(svg), kind).toBe(true);
      return svg;
    });
    expect(new Set(svgs).size).toBe(banners.length);
    const won = buildRunEndArt(true);
    const lost = buildRunEndArt(false);
    expect(balanced(won) && balanced(lost)).toBe(true);
    expect(won).not.toBe(lost);
  });

  it('every weapon in weapons.json has a unique, well-formed SVG for every state and unknown IDs fall back cleanly', () => {
    const weapons = weaponsJson as WeaponTemplate[];
    const svgs = weapons.map((w) => {
      for (const state of ['off', 'lit', 'ready'] as const) {
        const svg = buildWeaponArt(w.id, state, w.type);
        expect(balanced(svg), `${w.id} ${state}`).toBe(true);
        expect(svg).toContain('<svg');
      }
      expect(buildWeaponArt(w.id, 'ready', w.type)).not.toBe(buildWeaponArt(w.id, 'off', w.type));
      return buildWeaponArt(w.id, 'lit', w.type);
    });
    expect(new Set(svgs).size).toBe(weapons.length);
    // Moddability: an unknown future weapon ID still produces valid SVG via its WeaponType fallback.
    expect(balanced(buildWeaponArt('mod_plasma_lance', 'lit', 'BEAM'))).toBe(true);
  });

  it('every ship has 4 well-formed hardpoints and supports external hull add-ons', () => {
    const addons = collectHullAddons(['SHIELDS', 'CLOAKING', 'DRONE_CONTROL', 'SENSORS'], ['scrap_recovery_arm', 'long_ranged_scanners']);
    for (const tpl of shipsJson as ShipTemplate[]) {
      for (const faction of ['PLAYER', 'ENEMY'] as const) {
        const spec = hullSpecOf(tpl.id, faction);
        const hps  = shipHardpoints(tpl.rooms, spec, 100, 100);
        expect(hps.length, `${tpl.id} ${faction}`).toBe(4);
        for (const hp of hps) {
          expect(hp.facing).toBe(faction === 'PLAYER' ? 1 : -1);
          expect(Math.sign(hp.muzzleX - hp.x)).toBe(hp.facing);
        }
        const art = buildShipArt(tpl.rooms, spec, addons);
        expect(balanced(art.svg), `${tpl.id} ${faction} addons`).toBe(true);
      }
    }
  });

  it('every system has well-formed room interior & module art, plus all resources and augments', () => {
    for (const sys of SYSTEMS) {
      expect(balanced(buildRoomInteriorArt(sys, 2, 2, true)), `${sys} on`).toBe(true);
      expect(balanced(buildRoomInteriorArt(sys, 1, 2, false)), `${sys} off`).toBe(true);
      expect(balanced(buildSystemModuleArt(sys)), `${sys} module`).toBe(true);
    }
    expect(balanced(buildEmptyRoomArt(2, 2))).toBe(true);

    const packs: ResourcePackKind[] = ['fuel', 'missiles', 'droneParts', 'hull', 'scrap'];
    for (const kind of packs) {
      expect(balanced(buildResourcePackArt(kind, 1)), `${kind} x1`).toBe(true);
      expect(balanced(buildResourcePackArt(kind, 3)), `${kind} x3`).toBe(true);
    }

    const augs = augmentsJson as AugmentTemplate[];
    const augSvgs = augs.map((a) => {
      const svg = buildAugmentArt(a.id);
      expect(balanced(svg), a.id).toBe(true);
      return svg;
    });
    expect(new Set(augSvgs).size).toBe(augs.length);
    expect(balanced(buildAugmentArt('mod_custom_chip'))).toBe(true);
  });
});
