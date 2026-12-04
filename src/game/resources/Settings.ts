import { resourceKey } from '../../engine/ResourceKey';
import type { Difficulty } from '../../engine/GameState';

/** Player choices made in the Hangar or Options menu. They survive across runs. */
export interface GameSettings {
  /** Applies to the next run started from the Hangar. */
  difficulty:      Difficulty;
  /** Whether tutorial pop-ups are shown. */
  tutorialEnabled: boolean;
  /** When true, aimed player weapons keep firing automatically; when false, target clears per shot. */
  autofire:        boolean;
}

export function createSettings(): GameSettings {
  return { difficulty: 'NORMAL', tutorialEnabled: true, autofire: true };
}

/** Typed key: `world.resource(Settings)`. */
export const Settings = resourceKey<GameSettings>('Settings');
