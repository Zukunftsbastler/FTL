import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { GameSystems } from './GameSystems';
import type { SceneRouter } from './SceneRouter';

/** Everything a scene may use. Passed to every scene's constructor. */
export interface SceneContext {
  readonly world:    IWorld;
  readonly renderer: IRenderer;
  readonly input:    IInput;
  readonly router:   SceneRouter;
  readonly systems:  GameSystems;
}
