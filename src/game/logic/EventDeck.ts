import { AssetLoader } from '../../utils/AssetLoader';
import type { EventTemplate } from '../data/EventTemplate';
import type { RunState } from '../resources/RunState';

/** Looks an event up in the loaded events.json. */
export function findEvent(eventId: string): EventTemplate | undefined {
  return AssetLoader.getJSON<EventTemplate[]>('events')?.find((e) => e.id === eventId);
}

/**
 * Stages an event for the EVENT screen (`run.currentEvent`).
 * Returns false (and leaves the staged event unchanged) if the ID isn't found.
 */
export function stageEvent(run: RunState, eventId: string): boolean {
  const event = findEvent(eventId);
  if (event === undefined) {
    console.warn(`stageEvent: event '${eventId}' not found.`);
    return false;
  }
  run.currentEvent = event;
  return true;
}

/** Stages a random event from the loaded pool. Returns false if the pool is empty. */
export function stageRandomEvent(run: RunState): boolean {
  const events = AssetLoader.getJSON<EventTemplate[]>('events');
  if (events === undefined || events.length === 0) return false;
  run.currentEvent = events[Math.floor(Math.random() * events.length)];
  return true;
}
