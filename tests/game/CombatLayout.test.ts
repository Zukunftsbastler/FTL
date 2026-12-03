import { describe, expect, it } from 'vitest';
import shipsJson from '../../data/ships.json';
import { TILE_SIZE } from '../../src/game/constants.ts';
import { MIN_VIEW_H, MIN_VIEW_W } from '../../src/engine/Viewport.ts';
import { computeGridSize, computeSafeZone, computeShipOrigins } from '../../src/game/logic/CombatLayout.ts';
import { hullMargins } from '../../src/game/art/ShipHull.ts';
import { hullSpecOf } from '../../src/game/art/HullStyle.ts';
import type { ShipTemplate } from '../../src/game/data/ShipTemplate.ts';

const ships: ShipTemplate[] = shipsJson as ShipTemplate[];
const players = ships.filter((s) => s.playable);
const enemies = ships.filter((s) => !s.playable);

type Box = { left: number; right: number; top: number; bottom: number };

/** Pixel boxes of both drawn hulls, placed together on a canvas of the given size. */
function hullBoxes(player: ShipTemplate, enemy: ShipTemplate, w: number, h: number): { p: Box; e: Box } {
  const pg = computeGridSize(player.rooms);
  const eg = computeGridSize(enemy.rooms);
  const pm = hullMargins(player.rooms, hullSpecOf(player.id, 'PLAYER'));
  const em = hullMargins(enemy.rooms, hullSpecOf(enemy.id, 'ENEMY'));
  const o  = computeShipOrigins({ grid: pg, margins: pm }, { grid: eg, margins: em }, computeSafeZone(w, h));
  const box = (origin: { x: number; y: number } | null, grid: { w: number; h: number }, m: typeof pm): Box => {
    if (origin === null) throw new Error('not placed');
    return {
      left: origin.x - m.left, right: origin.x + grid.w * TILE_SIZE + m.right,
      top: origin.y - m.top,   bottom: origin.y + grid.h * TILE_SIZE + m.bottom,
    };
  };
  return { p: box(o.player, pg, pm), e: box(o.enemy, eg, em) };
}

/** P3-2: ships never overlap each other or the HUD, down to the smallest logical screen. */
describe('combat layout (P3-2)', () => {
  const sizes = [[MIN_VIEW_W, MIN_VIEW_H], [1440, 900], [1920, 1080]] as const;
  for (const [w, h] of sizes) {
    it.each(players.map((s) => [s.id, s] as const))(`%s fits beside every enemy at ${w}×${h}`, (_id, player) => {
      const safe = computeSafeZone(w, h);
      for (const enemy of enemies) {
        const { p, e } = hullBoxes(player, enemy, w, h);
        for (const [box, id] of [[p, player.id], [e, enemy.id]] as const) {
          expect(box.left, id).toBeGreaterThanOrEqual(safe.x);
          expect(box.right, id).toBeLessThanOrEqual(safe.x + safe.w);
          expect(box.top, id).toBeGreaterThanOrEqual(safe.y);
          expect(box.bottom, id).toBeLessThanOrEqual(safe.y + safe.h);
        }
        expect(e.left, `${enemy.id} overlaps ${player.id}`).toBeGreaterThan(p.right);
      }
    });
  }
});
