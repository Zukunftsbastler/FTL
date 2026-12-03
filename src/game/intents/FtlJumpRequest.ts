import { eventKey } from '../../engine/EventKey';

/** The player clicked the charged FTL button to escape the fight. */
export type FtlJumpRequest = Record<string, never>;

/** Typed key: emitted by FtlButton, executed by CombatScene (leaves combat for the star map). */
export const FtlJumpRequest = eventKey<FtlJumpRequest>('FtlJumpRequest');
