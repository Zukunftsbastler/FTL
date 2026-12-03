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
  | 'RUN_WON'
  | 'UPGRADE'
  | 'STORE'
  | 'EVENT';
