import { audioEngine, type SfxId } from '../../engine/audio/AudioEngine';
import { Time } from '../../engine/Time';
import { Cloak } from '../components/CloakComponent';
import { Oxygen } from '../components/OxygenComponent';
import { Weapon } from '../components/WeaponComponent';
import { BeamFired } from '../events/BeamFiredEvent';
import { RoomHit } from '../events/RoomHitEvent';
import { ShieldHit } from '../events/ShieldHitEvent';
import { WeaponFired } from '../events/WeaponFiredEvent';
import { findPlayerShip, ownedBy } from '../logic/ShipQueries';
import type { IWorld } from '../../engine/IWorld';

const ALARM_INTERVAL_S = 3.2;

/**
 * Bridges ECS combat events and critical ship states to the procedural AudioEngine.
 * Keeps game logic decoupled from sound playback and safely no-ops in headless mode.
 */
export class AudioSystem {
  private alarmCooldown = 0;
  private wasCloaked = false;

  reset(): void {
    this.alarmCooldown = 0;
    this.wasCloaked = false;
  }

  update(world: IWorld): void {
    const dt = Time.deltaTime;
    if (this.alarmCooldown > 0) this.alarmCooldown = Math.max(0, this.alarmCooldown - dt);

    // ── Weapon discharges ────────────────────────────────────────────────────
    for (const ev of world.read(WeaponFired)) {
      const tplId = world.get(ev.weaponEntity, Weapon)?.templateId ?? '';
      let sfx: SfxId = 'laser';
      if (tplId.startsWith('flak_'))       sfx = 'flak';
      else if (ev.weaponType === 'MISSILE') sfx = 'missile';
      else if (ev.weaponType === 'ION')     sfx = 'ion';
      else if (ev.weaponType === 'BEAM')    sfx = 'beam';
      audioEngine.playSfx(sfx);
    }

    // ── Beam discharges (when fired without WeaponFired or additional sweep) ─
    if (world.read(WeaponFired).every((e) => e.weaponType !== 'BEAM')) {
      for (const _ev of world.read(BeamFired)) {
        audioEngine.playSfx('beam');
      }
    }

    // ── Shield impacts ───────────────────────────────────────────────────────
    for (const _ev of world.read(ShieldHit)) {
      audioEngine.playSfx('shield_hit');
    }

    // ── Room / Hull impacts ──────────────────────────────────────────────────
    for (const ev of world.read(RoomHit)) {
      audioEngine.playSfx(ev.weaponType === 'ION' ? 'ion' : 'hull_hit');
    }

    // ── Player Cloak activation & critical hull/O2 warning alarm ─────────────
    const player = findPlayerShip(world);
    if (player === null) return;

    const cloaked = world.get(player.entity, Cloak)?.isActive === true;
    if (cloaked && !this.wasCloaked) audioEngine.playSfx('cloak');
    this.wasCloaked = cloaked;

    if (this.alarmCooldown <= 0 && player.ship.currentHull > 0) {
      const lowHull = player.ship.currentHull <= Math.max(5, Math.floor(player.ship.maxHull * 0.22));
      const lowO2 = ownedBy(world, player.entity, [Oxygen]).some(
        (e) => (world.get(e, Oxygen)?.level ?? 100) < 20,
      );
      if (lowHull || lowO2) {
        audioEngine.playSfx('alarm');
        this.alarmCooldown = ALARM_INTERVAL_S;
      }
    }
  }
}
