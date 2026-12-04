import { describe, expect, it } from 'vitest';
import { AudioEngine, type MusicMode, type SfxId } from '../../src/engine/audio/AudioEngine.ts';
import { AudioSystem } from '../../src/game/systems/AudioSystem.ts';
import { WeaponFired } from '../../src/game/events/WeaponFiredEvent.ts';
import { ShieldHit } from '../../src/game/events/ShieldHitEvent.ts';
import { RoomHit } from '../../src/game/events/RoomHitEvent.ts';
import { BeamFired } from '../../src/game/events/BeamFiredEvent.ts';
import { createTestWorld } from '../game/TestWorld.ts';

const ALL_SFX: SfxId[] = [
  'laser', 'missile', 'ion', 'beam', 'flak', 'shield_hit', 'hull_hit',
  'explosion', 'cloak', 'jump', 'ui_click', 'ui_buy', 'ui_error', 'alarm', 'victory', 'defeat',
];

const ALL_MODES: MusicMode[] = ['OFF', 'EXPLORE', 'COMBAT', 'BOSS'];

describe('AudioEngine & AudioSystem (headless-safe WebAudio)', () => {
  it('clamps volumes, toggles mute, and degrades cleanly without AudioContext', () => {
    const engine = new AudioEngine();
    engine.setSfxVolume(1.5);
    expect(engine.getSfxVolume()).toBe(1);
    engine.setSfxVolume(-0.2);
    expect(engine.getSfxVolume()).toBe(0);
    engine.setMusicVolume(0.4);
    expect(engine.getMusicVolume()).toBe(0.4);

    expect(engine.isMuted()).toBe(false);
    expect(engine.toggleMute()).toBe(true);
    expect(engine.isMuted()).toBe(true);
    engine.setMuted(false);
    expect(engine.isMuted()).toBe(false);

    engine.unlock();
    for (const sfx of ALL_SFX) expect(() => engine.playSfx(sfx)).not.toThrow();
    for (const mode of ALL_MODES) {
      engine.setMusicMode(mode);
      expect(engine.getMusicMode()).toBe(mode);
    }
    engine.dispose();
  });

  it('AudioSystem reads combat events cleanly without throwing in headless worlds', () => {
    const world = createTestWorld();
    const audio = new AudioSystem();
    world.emit(WeaponFired, { weaponEntity: 1, shipEntity: 0, x: 10, y: 10, weaponType: 'LASER' });
    world.emit(BeamFired,   { x1: 0, y1: 0, x2: 100, y2: 100, fromPlayer: true });
    world.emit(ShieldHit,   { shipEntity: 0, x: 10, y: 10, weaponType: 'LASER', layersLeft: 1, fromPlayer: true });
    world.emit(RoomHit,     { roomEntity: 2, shipEntity: 0, x: 10, y: 10, weaponType: 'MISSILE', damage: 2, fromPlayer: true });
    world.flushEvents();

    expect(() => audio.update(world)).not.toThrow();
    audio.reset();
  });
});
