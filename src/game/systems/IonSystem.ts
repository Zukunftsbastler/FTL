import { Time } from '../../engine/Time';
import { System } from '../components/SystemComponent';
import { decayIon } from '../logic/SystemDamage';
import type { IWorld } from '../../engine/IWorld';

/**
 * Ion-locked bars come back by themselves: one every ION_LOCK_SECONDS (logic/SystemDamage),
 * on every ship, as in the original. Crew cannot repair ion damage.
 */
export class IonSystem {
  update(world: IWorld): void {
    const dt = Time.deltaTime;
    for (const entity of world.query([System])) decayIon(world, entity, dt);
  }
}
