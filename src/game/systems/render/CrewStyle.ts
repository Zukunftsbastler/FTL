import type { CrewRace } from '../../data/CrewRace';

/** Crew colour by race — used on the ship and in the crew roster. World art, not UI theme. */
export const CREW_RACE_COLOR: Record<CrewRace, string> = {
  HUMAN:   '#4488ff',
  ENGI:    '#aaaaaa',
  MANTIS:  '#44cc44',
  ROCKMAN: '#cc7733',
  ZOLTAN:  '#eecc00',
  SLUG:    '#9944cc',
  LANIUS:  '#8a8f9c',
  CRYSTAL: '#d58ae6',
};
