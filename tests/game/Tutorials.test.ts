import { describe, expect, it } from 'vitest';
import { World } from '../../src/engine/World.ts';
import { dismissTutorial, enqueueTutorial, isTutorialOpen, showTutorial } from '../../src/game/logic/Tutorials.ts';
import { Settings, createSettings } from '../../src/game/resources/Settings.ts';
import { Tutorial, createTutorialState } from '../../src/game/resources/TutorialState.ts';

function setup(enabled = true): World {
  const world = new World();
  world.setResource(Settings, { ...createSettings(), tutorialEnabled: enabled });
  world.setResource(Tutorial, createTutorialState());
  return world;
}

describe('Tutorials', () => {
  it('shows a tutorial once per session', () => {
    const world = setup();
    showTutorial(world, 'a', 'A', 'INFO');
    expect(world.resource(Tutorial).open?.id).toBe('a');
    dismissTutorial(world.resource(Tutorial));
    showTutorial(world, 'a', 'A', 'INFO');
    expect(isTutorialOpen(world)).toBe(false);
  });

  it('showTutorial drops a modal while another is open; enqueueTutorial keeps the order', () => {
    const world = setup();
    enqueueTutorial(world, 'a', 'A', 'INFO');
    showTutorial(world, 'dropped', 'X', 'INFO');
    enqueueTutorial(world, 'b', 'B', 'INFO');
    enqueueTutorial(world, 'b', 'B', 'INFO'); // duplicate
    enqueueTutorial(world, 'c', 'C', 'WARNING', 'reactor');
    const state = world.resource(Tutorial);
    const order: string[] = [];
    while (state.open !== null) { order.push(state.open.id); dismissTutorial(state); }
    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('shows nothing when tutorials are switched off', () => {
    const world = setup(false);
    showTutorial(world, 'a', 'A', 'INFO');
    enqueueTutorial(world, 'b', 'B', 'INFO');
    expect(isTutorialOpen(world)).toBe(false);
    expect(world.resource(Tutorial).queue).toEqual([]);
  });
});
