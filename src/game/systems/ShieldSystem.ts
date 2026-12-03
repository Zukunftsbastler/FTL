import { Time } from '../../engine/Time';
import { calculateMaxShields, rechargeShields } from '../logic/ShieldMath';
import { Ship } from '../components/ShipComponent';
import { Shield } from '../components/ShieldComponent';
import { systemPower } from '../logic/SystemPower';
import type { IWorld } from '../../engine/IWorld';

/**
 * Reads each ship's SHIELDS system power allocation every frame and:
 *   1. Updates ShieldComponent.maxLayers via calculateMaxShields().
 *   2. Clamps currentLayers to the new maxLayers (handles power removal).
 *   3. Recharges currentLayers toward maxLayers using rechargeShields().
 *
 * The ShieldComponent lives on the ship root entity, not the room.
 */
export class ShieldSystem {
  update(world: IWorld): void {
    const dt = Time.deltaTime;

    const shipEntities = world.query([Ship, Shield]);
    for (const shipEntity of shipEntities) {
      const shield = world.get(shipEntity, Shield);
      if (shield === undefined) continue;

      const shieldPower = systemPower(world, shipEntity, 'SHIELDS');
      const newMax = calculateMaxShields(shieldPower);
      shield.maxLayers = newMax;

      // Clamp current if power was removed.
      if (shield.currentLayers > shield.maxLayers) {
        shield.currentLayers = shield.maxLayers;
      }

      // Recharge.
      shield.currentLayers = rechargeShields(
        shield.currentLayers,
        shield.maxLayers,
        shieldPower > 0,
        dt,
      );
    }
  }
}
