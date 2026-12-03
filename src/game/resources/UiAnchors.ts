import { resourceKey } from '../../engine/ResourceKey';

export interface UiRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Screen rectangles of UI elements a tutorial can point at, by semantic id
 * (e.g. 'reactor', 'weapons', 'fleet', `weapon_<templateId>`). Render code writes them
 * every frame it draws the element; TutorialSystem reads them for the spotlight.
 */
export type UiAnchorMap = Record<string, UiRect>;

/** Typed key: `world.resource(UiAnchors)`. */
export const UiAnchors = resourceKey<UiAnchorMap>('UiAnchors');
