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

/** Single-letter icon for each crew class, drawn centred inside the crew shape. */
export const CREW_CLASS_ICON: Record<string, string> = {
  PILOT:    'P',
  ENGINEER: 'E',
  GUNNER:   'G',
  SECURITY: 'S',
};
