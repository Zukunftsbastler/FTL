/** Player-selected run difficulty. */
export type Difficulty = 'EASY' | 'NORMAL' | 'HARD';

/** The top-level game screens. SceneRouter switches between them (one Scene each). */
export type GameState =
  | 'HANGAR'
  | 'STAR_MAP'
  | 'SECTOR_MAP_SELECTION'
  | 'COMBAT'
  | 'VICTORY'
  | 'GAME_OVER'
  | 'UPGRADE'
  | 'STORE'
  | 'EVENT';

/**
 * Session-wide settings and tutorial state (survive across runs).
 * Run-scoped state lives in the `Run` resource (src/game/resources/RunState.ts).
 */
export const GameStateData: {
  /** Player-chosen difficulty, picked in the Hangar; applies to the next run. */
  difficulty:             Difficulty;
  /**
   * Immediate-mode UI anchor registry. Systems write their bounding boxes here
   * each render frame so TutorialSystem can spotlight specific elements.
   * Keys are semantic IDs (e.g. 'reactor', 'weapons', 'systems', 'fleet').
   */
  uiAnchors: Record<string, { x: number; y: number; w: number; h: number }>;
  /** Whether in-game tutorial pop-ups are enabled. Toggleable in the Hangar. */
  tutorialEnabled:        boolean;
  /** IDs of tutorial modals already shown this session — prevents repetition. */
  seenTutorials:          Set<string>;
  /**
   * When true the Tutorial Director is displaying a modal overlay.
   * The game loop produces dt = 0 so all simulation freezes until dismissed.
   */
  tutorialActive:         boolean;
} = {
  difficulty:             'NORMAL' as Difficulty,
  uiAnchors:              {},
  tutorialEnabled:        true,
  seenTutorials:          new Set<string>(),
  tutorialActive:         false,
};
