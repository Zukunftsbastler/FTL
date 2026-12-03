import { isSubsystem } from './SystemPower';
import { Owner } from '../components/OwnerComponent';
import { Reactor } from '../components/ReactorComponent';
import { System } from '../components/SystemComponent';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';

/** Seconds one ion-locked bar stays locked, as in the original. A new ion hit restarts it. */
export const ION_LOCK_SECONDS = 5;

/**
 * The one place that changes a system's damage. As in the original:
 *   - physical damage breaks one bar per point (weapons, beams, fire, flares, events);
 *     a bar counts as broken until it is fully repaired;
 *   - ion damage locks bars for a while; they come back by themselves and crew cannot repair them;
 *   - power above the remaining capacity goes back to the reactor at once.
 */
export function damageSystem(world: IWorld, systemEntity: Entity, amount: number): void {
  const sys = world.get(systemEntity, System);
  if (sys === undefined || amount <= 0) return;
  sys.damageAmount = Math.min(sys.level, sys.damageAmount + amount);
  syncCapacity(world, systemEntity);
}

/** Repairs up to `amount` damage points; returns how much was repaired. */
export function repairSystem(world: IWorld, systemEntity: Entity, amount: number): number {
  const sys = world.get(systemEntity, System);
  if (sys === undefined || amount <= 0) return 0;
  const repaired = Math.min(sys.damageAmount, amount);
  sys.damageAmount -= repaired;
  syncCapacity(world, systemEntity);
  return repaired;
}

/** Locks `bars` more bars by ion damage and restarts the ion timer. */
export function ionizeSystem(world: IWorld, systemEntity: Entity, bars: number): void {
  const sys = world.get(systemEntity, System);
  if (sys === undefined || bars <= 0) return;
  sys.ionDamage = Math.min(sys.level, sys.ionDamage + bars);
  sys.ionTimer  = ION_LOCK_SECONDS;
  syncCapacity(world, systemEntity);
}

/** Advances the ion timer by `dt`; one locked bar comes back every ION_LOCK_SECONDS. */
export function decayIon(world: IWorld, systemEntity: Entity, dt: number): void {
  const sys = world.get(systemEntity, System);
  if (sys === undefined || sys.ionDamage <= 0) return;
  sys.ionTimer -= dt;
  while (sys.ionTimer <= 0 && sys.ionDamage > 0) {
    sys.ionDamage -= 1;
    sys.ionTimer  += ION_LOCK_SECONDS;
  }
  if (sys.ionDamage === 0) sys.ionTimer = 0;
  syncCapacity(world, systemEntity);
}

/**
 * Sets maxCapacity = level − broken bars − ion-locked bars and returns power above it to the
 * owning ship's reactor (Zoltan bars above it simply lapse; ZoltanPowerSystem rebuilds them).
 */
export function syncCapacity(world: IWorld, systemEntity: Entity): void {
  const sys = world.get(systemEntity, System);
  if (sys === undefined) return;
  const broken = Math.ceil(sys.damageAmount - 1e-9);
  sys.maxCapacity = Math.max(0, sys.level - broken - sys.ionDamage);
  if (isSubsystem(sys.type)) {
    // Sub-systems run on every intact bar and never touch the reactor.
    sys.currentPower = sys.maxCapacity;
    return;
  }
  if (sys.currentPower <= sys.maxCapacity) return;

  const lost = sys.currentPower - sys.maxCapacity;
  sys.currentPower = sys.maxCapacity;
  const owner   = world.get(systemEntity, Owner);
  const reactor = owner === undefined ? undefined : world.get(owner.shipEntity, Reactor);
  if (reactor !== undefined) reactor.currentPower += lost;
}
