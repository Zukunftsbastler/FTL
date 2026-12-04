import { componentKey } from '../../engine/ComponentKey';
import type { Component } from '../../engine/Component';

/** Marks an entity as the root ship entity and stores hull + resource statistics. */
export interface ShipComponent extends Component {
  readonly _type: 'Ship';
  /** Template ID this ship was spawned from (e.g. 'kestrel_a'). */
  readonly id: string;
  /** Human-readable ship name (e.g. 'Kestrel Cruiser (Type A)'). */
  readonly name: string;
  /** Maximum hull hit points (base template + optional Fleet Bulkheads perk); game over at 0. */
  maxHull: number;
  /** Mutable current hull — reduced by enemy fire, repaired by scrap/events. */
  currentHull: number;
  /** Fuel units remaining — consumed when jumping between sectors. */
  fuel: number;
  /** Scrap currency — primary upgrade resource collected from defeated enemies. */
  scrap: number;
  /** Missile ammunition — consumed by missile weapons. */
  missiles: number;
  /** Drone part supply — consumed by drone weapons (future feature). */
  droneParts: number;
  /** Weapon IDs collected as loot but not yet equipped (cargo hold). */
  cargoWeapons: string[];
  /** Drone schematic IDs installed in the drone bay (max 3; deployed with 'D'). */
  droneSchematics?: string[];
  /**
   * Current evasion stat (0.0 – 1.0).
   * Recomputed each frame by EvasionSystem (engines, pilot, crew); CloakingSystem adds on top.
   * Reduces incoming hit chance: actualHit = clamp(accuracy - evasion, 0.05, 1.0).
   */
  evasion: number;
  /**
   * IDs of active augmentations installed on this ship (e.g. 'weapon_pre_igniter').
   * AugmentSystem reads this each frame and applies passive effects.
   */
  augments: string[];
  /**
   * FTL drive charge level (0.0 to 1.0).
   * Increases during combat based on ENGINES power and PILOTING status.
   * When >= 1.0, the player may activate the FTL drive to escape combat.
   */
  ftlCharge: number;
  /** Drone ship without crew (template flag): flies without a pilot. */
  readonly automated?: boolean;
}

/** Typed key: `world.get(entity, Ship)`. */
export const Ship = componentKey<ShipComponent>('Ship');
