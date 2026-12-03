import { describe, expect, it } from 'vitest';
import shipsJson from '../../data/ships.json';
import { TILE_SIZE } from '../../src/game/constants.ts';
import { buildCrewArt } from '../../src/game/art/CrewArt.ts';
import { hullSpecOf } from '../../src/game/art/HullStyle.ts';
import { buildShipArt, mirrorRooms } from '../../src/game/art/ShipArt.ts';
import { buildSystemIcon } from '../../src/game/art/SystemIconArt.ts';
import { buildBeaconArt, buildFleetFrontArt, type BeaconKind } from '../../src/game/art/BeaconArt.ts';
import { buildDroneArt } from '../../src/game/art/DroneArt.ts';
import { buildBoltArt, buildIonArt, buildMissileArt } from '../../src/game/art/ShotArt.ts';
import type { DroneType } from '../../src/game/data/DroneType.ts';
import type { CrewRace } from '../../src/game/data/CrewRace.ts';
import type { ShipTemplate } from '../../src/game/data/ShipTemplate.ts';
import type { SystemType } from '../../src/game/data/SystemType.ts';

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
    const kinds: BeaconKind[] = ['UNKNOWN', 'EVENT', 'COMBAT', 'STORE', 'DISTRESS', 'EXIT', 'VISITED'];
    for (const kind of kinds) expect(balanced(buildBeaconArt(kind, '#ffffff')), kind).toBe(true);
    expect(balanced(buildFleetFrontArt(820, '#ff0000'))).toBe(true);
  });

  it('every shot and drone picture is well-formed, with distinct drone silhouettes', () => {
    for (const faction of ['PLAYER', 'ENEMY'] as const) {
      expect(balanced(buildBoltArt(faction))).toBe(true);
      expect(balanced(buildMissileArt(faction))).toBe(true);
    }
    expect(balanced(buildIonArt(0)) && balanced(buildIonArt(1))).toBe(true);
    const types: DroneType[] = ['EXTERNAL_COMBAT', 'EXTERNAL_DEFENSE', 'INTERNAL_SUPPORT', 'INTERNAL_COMBAT', 'BOARDING'];
    const drones = types.map((t) => buildDroneArt(t, 'PLAYER'));
    drones.forEach((svg, i) => expect(balanced(svg), types[i]).toBe(true));
    expect(new Set(drones).size).toBe(types.length);
  });
});
