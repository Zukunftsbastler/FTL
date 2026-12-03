import { AssetLoader } from '../../utils/AssetLoader';
import { ShipFactory } from '../world/ShipFactory';
import { computeSafeZone, computeShipOrigin, shipFootprint } from './CombatLayout';
import { hullSpecOf } from '../art/HullStyle';
import { EnemyScaler } from './EnemyScaler';
import { findPlayerShip, ownedBy } from './ShipQueries';
import { Weapon } from '../components/WeaponComponent';
import { Run } from '../resources/RunState';
import { Settings } from '../resources/Settings';
import type { IWorld } from '../../engine/IWorld';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { WeaponTemplate } from '../data/WeaponTemplate';
import type { DroneControlSystem } from '../systems/DroneControlSystem';
import type { VictorySystem } from '../systems/VictorySystem';

/** Systems whose per-fight state is reset when an encounter starts. */
export interface EncounterDeps {
  readonly victory: VictorySystem;
  readonly drones:  DroneControlSystem;
}

/**
 * Prepares the world for a new fight: removes what is left of the previous encounter,
 * spawns the sector-scaled enemy ship and resets per-fight player state.
 * Does not change the game state; the caller switches to the combat scene.
 */
export function startEncounter(
  world: IWorld,
  deps: EncounterDeps,
  enemyTemplateId: string,
  canvasSize: { width: number; height: number },
): void {
  // Leftovers of the previous encounter (e.g. after an FTL escape).
  deps.victory.destroyEnemyShip(world);
  deps.drones.recallPlayerDrones(world);
  deps.victory.reset();

  const player = findPlayerShip(world);
  if (player !== null) player.ship.ftlCharge = 0;

  // Enemy: scale the template to the current sector and place it in its half of the screen.
  const allShips   = AssetLoader.getJSON<ShipTemplate[]>('ships') ?? [];
  const allWeapons = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
  const rawEnemy   = allShips.find((s) => s.id === enemyTemplateId);
  const scaled     = rawEnemy !== undefined
    ? EnemyScaler.scaleEnemy(rawEnemy, world.resource(Run).sectorNumber, allWeapons, world.resource(Settings).difficulty)
    : undefined;
  const origin = computeShipOrigin(
    'ENEMY',
    shipFootprint(scaled?.rooms ?? [], hullSpecOf(enemyTemplateId, 'ENEMY')),
    computeSafeZone(canvasSize.width, canvasSize.height),
  );
  ShipFactory.spawnShip(world, enemyTemplateId, origin.x, origin.y, 'ENEMY', scaled);

  // Stale targets from the previous fight point at destroyed rooms.
  for (const entity of world.query([Weapon])) {
    const weapon = world.get(entity, Weapon);
    if (weapon !== undefined) weapon.targetRoomEntity = undefined;
  }

  // weapon_pre_igniter: player weapons start fully charged.
  if (player !== null && player.ship.augments.includes('weapon_pre_igniter')) {
    for (const entity of ownedBy(world, player.entity, [Weapon])) {
      const weapon = world.get(entity, Weapon);
      if (weapon !== undefined) weapon.charge = weapon.maxCharge;
    }
  }
}
