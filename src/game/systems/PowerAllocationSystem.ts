import { isSubsystem } from '../logic/SystemPower';
import { Owner } from '../components/OwnerComponent';
import { Reactor } from '../components/ReactorComponent';
import { System } from '../components/SystemComponent';
import { SystemPowerRequest } from '../intents/SystemPowerRequest';
import { allocatePower, deallocatePower } from '../logic/PowerMath';
import type { IWorld } from '../../engine/IWorld';

/**
 * Executes SystemPowerRequests: moves one power unit between the owning ship's reactor and
 * the system. Requests that cannot be met (no free power, system full or empty) do nothing.
 */
export class PowerAllocationSystem {
  update(world: IWorld): void {
    for (const req of world.read(SystemPowerRequest)) {
      const system = world.get(req.systemEntity, System);
      const owner  = world.get(req.systemEntity, Owner);
      if (system === undefined || owner === undefined || isSubsystem(system.type)) continue;
      const reactor = world.get(owner.shipEntity, Reactor);
      if (reactor === undefined) continue;

      if (req.delta > 0) allocatePower(reactor, system);
      else               deallocatePower(reactor, system);
    }
  }
}
