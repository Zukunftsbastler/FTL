import { Settings } from '../resources/Settings';
import { Tutorial, type TutorialState, type TutorialType } from '../resources/TutorialState';
import type { IWorld } from '../../engine/IWorld';

/**
 * Shows a tutorial now if nothing is open. Ignored if tutorials are off, the id was already
 * shown, or another modal is open (use `enqueueTutorial` to keep a sequence).
 */
export function showTutorial(
  world: IWorld, id: string, text: string, type: TutorialType, anchorId?: string,
): void {
  const state = world.resource(Tutorial);
  if (!world.resource(Settings).tutorialEnabled || state.seen.has(id) || state.open !== null) return;
  state.seen.add(id);
  state.open = { id, text, type, anchorId: anchorId ?? null };
}

/**
 * Shows a tutorial now, or after the open one(s) if a modal is already open: sequences stay
 * in order. Ignored if tutorials are off or the id was already shown or queued.
 */
export function enqueueTutorial(
  world: IWorld, id: string, text: string, type: TutorialType, anchorId?: string,
): void {
  const state = world.resource(Tutorial);
  if (!world.resource(Settings).tutorialEnabled || state.seen.has(id)) return;
  if (state.open?.id === id || state.queue.some((m) => m.id === id)) return;

  const modal = { id, text, type, anchorId: anchorId ?? null };
  if (state.open === null) {
    state.seen.add(id);
    state.open = modal;
  } else {
    state.queue.push(modal);
  }
}

/** Closes the open modal and opens the next queued one that was not shown yet. */
export function dismissTutorial(state: TutorialState): void {
  state.open = null;
  while (state.queue.length > 0) {
    const next = state.queue.shift();
    if (next === undefined || state.seen.has(next.id)) continue;
    state.seen.add(next.id);
    state.open = next;
    return;
  }
}

/** True while a tutorial modal is open (the frame loop freezes time then). */
export function isTutorialOpen(world: IWorld): boolean {
  return world.resource(Tutorial).open !== null;
}
