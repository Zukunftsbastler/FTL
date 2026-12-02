import type { GameState } from '../../engine/GameState';
import type { Scene } from './Scene';

/**
 * Holds one Scene per GameState and runs the active one.
 * `goTo` switches immediately and calls the new scene's `enter`; the new scene's first
 * `update` runs in the next frame.
 */
export class SceneRouter {
  private readonly scenes = new Map<GameState, Scene>();
  private currentState: GameState;

  constructor(initial: GameState) {
    this.currentState = initial;
  }

  register(state: GameState, scene: Scene): void {
    this.scenes.set(state, scene);
  }

  /** The active game state. */
  get state(): GameState {
    return this.currentState;
  }

  goTo(state: GameState): void {
    this.currentState = state;
    this.scenes.get(state)?.enter?.();
  }

  /** True while the active scene wants simulation time frozen. */
  isPaused(): boolean {
    return this.scenes.get(this.currentState)?.isPaused?.() ?? false;
  }

  /** Runs one frame of the active scene. */
  update(): void {
    const scene = this.scenes.get(this.currentState);
    if (scene === undefined) throw new Error(`SceneRouter: no scene registered for ${this.currentState}.`);
    scene.update();
  }
}
