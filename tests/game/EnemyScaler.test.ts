import { afterEach, describe, expect, it, vi } from 'vitest';
import shipsJson from '../../data/ships.json';
import { EnemyScaler } from '../../src/game/logic/EnemyScaler.ts';
import { unreachableRooms } from './ShipConnectivity.ts';
import type { ShipTemplate } from '../../src/game/data/ShipTemplate.ts';

const rebel = (shipsJson as ShipTemplate[]).find((s) => s.id === 'rebel_a');

afterEach(() => vi.restoreAllMocks());

describe('EnemyScaler', () => {
  it('injected system rooms are connected to the ship by a door', () => {
    if (rebel === undefined) throw new Error('rebel_a missing');
    vi.spyOn(Math, 'random').mockReturnValue(0); // force DRONE_CONTROL and CLOAKING injection
    const t = EnemyScaler.scaleEnemy(rebel, 5, [], 'NORMAL');
    expect(t.systems.map((s) => s.type)).toEqual(expect.arrayContaining(['DRONE_CONTROL', 'CLOAKING']));
    expect(unreachableRooms(t)).toEqual([]);
  });

  it('does not mutate the cached template', () => {
    if (rebel === undefined) throw new Error('rebel_a missing');
    const rooms = rebel.rooms.length;
    vi.spyOn(Math, 'random').mockReturnValue(0);
    EnemyScaler.scaleEnemy(rebel, 5, [], 'NORMAL');
    expect(rebel.rooms).toHaveLength(rooms);
  });
});
