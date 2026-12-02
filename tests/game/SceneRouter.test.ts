import { describe, it, expect } from 'vitest';
import { SceneRouter } from '../../src/game/scenes/SceneRouter.ts';
import type { Scene } from '../../src/game/scenes/Scene.ts';

function recordingScene(log: string[], name: string): Scene {
  return {
    enter:  () => { log.push(`${name}.enter`); },
    update: () => { log.push(`${name}.update`); },
  };
}

describe('SceneRouter', () => {
  it('runs the current scene and calls enter on every switch', () => {
    const log: string[] = [];
    const router = new SceneRouter('HANGAR');
    router.register('HANGAR', recordingScene(log, 'hangar'));
    router.register('STAR_MAP', recordingScene(log, 'map'));

    router.update();
    router.goTo('STAR_MAP');
    router.update();
    router.goTo('STAR_MAP');

    expect(router.state).toBe('STAR_MAP');
    expect(log).toEqual(['hangar.update', 'map.enter', 'map.update', 'map.enter']);
  });

  it('a switch during update takes effect from the next frame', () => {
    const log: string[] = [];
    const router = new SceneRouter('HANGAR');
    router.register('HANGAR', {
      update: () => { log.push('hangar.update'); router.goTo('STAR_MAP'); log.push('after goTo'); },
    });
    router.register('STAR_MAP', recordingScene(log, 'map'));

    router.update();
    router.update();

    expect(log).toEqual(['hangar.update', 'map.enter', 'after goTo', 'map.update']);
  });

  it('reports pause only for scenes that implement it', () => {
    const router = new SceneRouter('HANGAR');
    router.register('HANGAR', { update: () => {} });
    router.register('COMBAT', { update: () => {}, isPaused: () => true });

    expect(router.isPaused()).toBe(false);
    router.goTo('COMBAT');
    expect(router.isPaused()).toBe(true);
  });

  it('throws on a state without a scene', () => {
    const router = new SceneRouter('HANGAR');
    expect(() => router.update()).toThrow(/HANGAR/);
  });
});
