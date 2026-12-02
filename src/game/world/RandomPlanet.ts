import { GameStateData } from '../../engine/GameState';
import { PlanetGenerator } from './PlanetGenerator';
import type { PlanetTheme } from './PlanetGenerator';

const PLANET_THEMES: PlanetTheme[] = ['TERRA', 'LAVA', 'ICE', 'DESERT', 'GAS'];

/** Generates a new background planet with a random theme and caches it in GameStateData. */
export function rollRandomPlanet(): void {
  const theme = PLANET_THEMES[Math.floor(Math.random() * PLANET_THEMES.length)];
  GameStateData.cachedPlanet = PlanetGenerator.generatePlanet(
    theme,
    300,
    Math.floor(Math.random() * 999983),
  );
  GameStateData.planetTheme = theme;
}
