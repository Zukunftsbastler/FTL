import { PlanetGenerator } from './PlanetGenerator';
import type { PlanetTheme } from './PlanetGenerator';
import type { RunState } from '../resources/RunState';

const PLANET_THEMES: PlanetTheme[] = ['TERRA', 'LAVA', 'ICE', 'DESERT', 'GAS'];

/** Generates a new background planet with a random theme and stores it in the run state. */
export function rollRandomPlanet(run: RunState): void {
  const theme = PLANET_THEMES[Math.floor(Math.random() * PLANET_THEMES.length)];
  run.cachedPlanet = typeof document === 'undefined'
    ? null
    : PlanetGenerator.generatePlanet(theme, 300, Math.floor(Math.random() * 999983));
  run.planetTheme = theme;
}
