/**
 * One game state (Hangar, Star Map, Combat …): its ordered system list and its enter logic.
 * Scenes are switched by SceneRouter; main.ts only runs the frame loop.
 */
export interface Scene {
  /** Called every time the router switches to this scene, before its first update. */
  enter?(): void;
  /**
   * True while the scene wants simulation time frozen (tactical pause).
   * Read by the frame loop before Time.tick.
   */
  isPaused?(): boolean;
  /** Runs one frame: logic systems first, then rendering. */
  update(): void;
}
