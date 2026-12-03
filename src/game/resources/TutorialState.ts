import { resourceKey } from '../../engine/ResourceKey';

/** Visual severity of a tutorial message. Controls the panel border style. */
export type TutorialType = 'INFO' | 'WARNING' | 'CRITICAL';

export interface TutorialModal {
  readonly id:       string;
  readonly text:     string;
  readonly type:     TutorialType;
  /** Key into the UiAnchors resource to spotlight, or null. */
  readonly anchorId: string | null;
}

/**
 * Tutorial progress of the session. While `open` is not null the modal is shown and the
 * frame loop freezes time. Change it through the functions in logic/Tutorials.ts.
 */
export interface TutorialState {
  /** Ids already shown this session; each tutorial appears once. */
  readonly seen:  Set<string>;
  /** The modal on screen, or null. */
  open:           TutorialModal | null;
  /** Modals waiting to be shown after the open one is dismissed. */
  readonly queue: TutorialModal[];
}

export function createTutorialState(): TutorialState {
  return { seen: new Set(), open: null, queue: [] };
}

/** Typed key: `world.resource(Tutorial)`. */
export const Tutorial = resourceKey<TutorialState>('Tutorial');
