import { describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { Run, createRunState } from '../../src/game/resources/RunState.ts';

describe('RunState', () => {
  it('a new run shares no lists with the previous one', () => {
    const world = new World();
    world.setResource(Run, createRunState());
    const old = world.resource(Run);
    old.narrativeFlags.push('met_the_trader');
    old.activeQuests.push({ nodeId: 3, eventId: 'quest', markerType: 'QUEST', jumpsAway: 2 });
    old.sectorNumber = 5;

    world.setResource(Run, createRunState());
    expect(world.resource(Run)).toEqual(createRunState());
    expect(world.resource(Run).narrativeFlags).not.toBe(old.narrativeFlags);
  });
});
