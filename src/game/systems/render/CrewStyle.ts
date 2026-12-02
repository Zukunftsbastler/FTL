/** Crew colour by race — used on the ship and in the crew roster. */
export const CREW_RACE_COLOR: Record<string, string> = {
  HUMAN:   '#4488ff',
  ENGI:    '#aaaaaa',
  MANTIS:  '#44cc44',
  ROCKMAN: '#cc7733',
  ZOLTAN:  '#eecc00',
  SLUG:    '#9944cc',
};

/** Single-letter icon for each crew class, drawn centred inside the crew shape. */
export const CREW_CLASS_ICON: Record<string, string> = {
  PILOT:    'P',
  ENGINEER: 'E',
  GUNNER:   'G',
  SECURITY: 'S',
};
