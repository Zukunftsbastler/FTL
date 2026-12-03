import { describe, expect, it } from 'vitest';
import { MIN_VIEW_H, MIN_VIEW_W } from '../../src/engine/Viewport.ts';
import {
  ABILITY_TAB, computePowerConsole, computeTopHud, computeWeaponRack, inRect, powerColumnAt, weaponSlotAt,
} from '../../src/game/logic/CombatHud.ts';
import { BOTTOM_HUD_H, TOP_BAR_H } from '../../src/game/logic/CombatLayout.ts';

/** P4-4: the integrated HUD fits the smallest logical screen with a fully built ship. */
describe('combat HUD geometry (P4-4)', () => {
  const W = MIN_VIEW_W, H = MIN_VIEW_H;

  it('top plates sit side by side without overlapping', () => {
    const top = computeTopHud(W);
    expect(top.resources.x).toBe(top.status.x + top.status.w);
    expect(top.resources.x + top.resources.w).toBeLessThanOrEqual(top.ftl.x);
    expect(top.ftl.x + top.ftl.w).toBeLessThanOrEqual(top.enemy.x);
    expect(top.enemy.x + top.enemy.w).toBe(W);
    for (let i = 0; i < 4; i++) {
      const tab = top.resourceTab(i);
      expect(tab.x + tab.w).toBeLessThanOrEqual(top.resources.x + top.resources.w);
    }
    expect(inRect(top.ftl, top.jump.x, top.jump.y)).toBe(true);
    expect(top.status.h).toBe(TOP_BAR_H);
    expect(ABILITY_TAB.top + ABILITY_TAB.h).toBeLessThan(TOP_BAR_H + 20);
  });

  it('nine systems at level 8, a big reactor, three sub-systems and four weapons fit', () => {
    const console = computePowerConsole(H, 25, Array(9).fill(8), 3);
    const rack = computeWeaponRack(console.plate.x + console.plate.w, H, 4);
    expect(rack.plate.x + rack.plate.w).toBeLessThanOrEqual(W);
    expect(console.plate.y).toBe(H - BOTTOM_HUD_H);
    // Columns side by side, right of the reactor, left of the sub-systems.
    console.columns.forEach((c, i) => {
      expect(c.hit.x).toBeGreaterThanOrEqual(console.reactor.x + console.reactor.w);
      if (i > 0) expect(c.hit.x).toBe(console.columns[i - 1].hit.x + console.columns[i - 1].hit.w);
      expect(c.hit.x + c.hit.w).toBeLessThan(console.separatorX);
    });
    for (const s of console.subColumns) expect(s.hit.x).toBeGreaterThan(console.separatorX);
    // A level-8 column rises above the plate but stays below the ships' safe zone top.
    expect(console.columns[0].hit.y).toBeLessThan(console.plate.y);
    expect(console.columns[0].hit.y).toBeGreaterThan(TOP_BAR_H);
  });

  it('hit tests find the column and slot under the mouse', () => {
    const console = computePowerConsole(H, 8, [2, 2, 1, 3], 3);
    const c2 = console.columns[2];
    expect(powerColumnAt(console, c2.cx, H - 20)).toBe(2);
    expect(powerColumnAt(console, c2.cx, console.plate.y - 40)).toBeNull(); // above a short column
    expect(powerColumnAt(console, console.subColumns[0].cx, H - 20)).toBeNull();

    const rack = computeWeaponRack(console.plate.x + console.plate.w, H, 3);
    const s1 = rack.slots[1];
    expect(weaponSlotAt(rack, s1.x + 5, s1.y + 5)).toBe(1);
    expect(weaponSlotAt(rack, s1.x - 4, s1.y + 5)).toBeNull(); // the gap between slots
  });
});
