/** All procedural sound effect IDs supported by AudioEngine. */
export type SfxId =
  | 'laser'
  | 'missile'
  | 'ion'
  | 'beam'
  | 'flak'
  | 'shield_hit'
  | 'hull_hit'
  | 'explosion'
  | 'cloak'
  | 'jump'
  | 'ui_click'
  | 'ui_buy'
  | 'ui_error'
  | 'alarm'
  | 'victory'
  | 'defeat';

/** Adaptive background music mood, switched automatically by active scene/encounter. */
export type MusicMode = 'OFF' | 'EXPLORE' | 'COMBAT' | 'BOSS';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

/** MIDI note number to frequency in Hz. */
function midiHz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/**
 * Zero-dependency procedural WebAudio engine (SFX + adaptive space-synth music).
 * Safely degrades to a no-op when WebAudio is unavailable (headless Node / tests).
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private sfxVolume = 0.7;
  private musicVolume = 0.45;
  private musicMode: MusicMode = 'OFF';
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  /** Unlocks or creates the AudioContext on a user gesture (pointerdown / keydown). */
  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx === null) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => { /* ignore autoplay rejections */ });
    }
    if (this.musicMode !== 'OFF' && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  isMuted(): boolean { return this.muted; }
  getSfxVolume(): number { return this.sfxVolume; }
  getMusicVolume(): number { return this.musicVolume; }
  getMusicMode(): MusicMode { return this.musicMode; }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGains();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = clamp01(vol);
    this.syncGains();
  }

  setMusicVolume(vol: number): void {
    this.musicVolume = clamp01(vol);
    this.syncGains();
  }

  /** Switches the adaptive procedural space-synth soundtrack. */
  setMusicMode(mode: MusicMode): void {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    this.musicStep = 0;
    this.stopMusicLoop();
    if (mode !== 'OFF' && this.ctx !== null && this.ctx.state === 'running') {
      this.startMusicLoop();
    }
  }

  /** Plays a synthesized sound effect if audio is active and not muted. */
  playSfx(id: SfxId): void {
    if (this.muted || this.sfxVolume <= 0) return;
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (ctx === null || dest === null || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    switch (id) {
      case 'laser':      this.sfxLaser(ctx, dest, now); break;
      case 'missile':    this.sfxMissile(ctx, dest, now); break;
      case 'ion':        this.sfxIon(ctx, dest, now); break;
      case 'beam':       this.sfxBeam(ctx, dest, now); break;
      case 'flak':       this.sfxFlak(ctx, dest, now); break;
      case 'shield_hit': this.sfxShieldHit(ctx, dest, now); break;
      case 'hull_hit':   this.sfxHullHit(ctx, dest, now); break;
      case 'explosion':  this.sfxExplosion(ctx, dest, now); break;
      case 'cloak':      this.sfxCloak(ctx, dest, now); break;
      case 'jump':       this.sfxJump(ctx, dest, now); break;
      case 'ui_click':   this.sfxTone(ctx, dest, now, 'triangle', 760, 520, 0.045, 0.14); break;
      case 'ui_buy':
        this.sfxTone(ctx, dest, now, 'triangle', 523.25, 523.25, 0.08, 0.18);
        this.sfxTone(ctx, dest, now + 0.075, 'triangle', 783.99, 783.99, 0.14, 0.2);
        break;
      case 'ui_error':   this.sfxTone(ctx, dest, now, 'sawtooth', 190, 120, 0.12, 0.16); break;
      case 'alarm':
        this.sfxTone(ctx, dest, now, 'square', 880, 880, 0.08, 0.09);
        this.sfxTone(ctx, dest, now + 0.12, 'square', 660, 660, 0.10, 0.09);
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) =>
          this.sfxTone(ctx, dest, now + i * 0.09, 'triangle', hz, hz, 0.28, 0.2));
        break;
      case 'defeat':
        [392.0, 349.23, 311.13, 261.63].forEach((hz, i) =>
          this.sfxTone(ctx, dest, now + i * 0.14, 'sawtooth', hz, hz * 0.96, 0.35, 0.14));
        break;
    }
  }

  /** Cleans up timers (primarily for tests/teardown). */
  dispose(): void {
    this.stopMusicLoop();
    this.musicMode = 'OFF';
  }

  // ── WebAudio setup ────────────────────────────────────────────────────────

  private ensureContext(): AudioContext | null {
    if (this.ctx !== null) return this.ctx;
    if (typeof window === 'undefined') return null;
    const AudioCtor = window.AudioContext;
    if (typeof AudioCtor !== 'function') return null;
    try {
      const ctx = new AudioCtor();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;

      const master = ctx.createGain();
      const sfx    = ctx.createGain();
      const music  = ctx.createGain();

      sfx.connect(comp);
      music.connect(comp);
      comp.connect(master);
      master.connect(ctx.destination);

      this.ctx        = ctx;
      this.masterGain = master;
      this.sfxGain    = sfx;
      this.musicGain  = music;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.syncGains();
      return ctx;
    } catch {
      return null;
    }
  }

  private syncGains(): void {
    if (this.ctx === null || this.masterGain === null || this.sfxGain === null || this.musicGain === null) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.45, now, 0.06);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ── SFX Synthesizers ──────────────────────────────────────────────────────

  private sfxTone(
    ctx: AudioContext, dest: AudioNode, start: number,
    type: OscillatorType, freqStart: number, freqEnd: number, dur: number, peak: number,
  ): void {
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + Math.min(0.01, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private sfxNoise(
    ctx: AudioContext, dest: AudioNode, start: number,
    filterType: BiquadFilterType, freqStart: number, freqEnd: number, dur: number, peak: number,
  ): void {
    if (this.noiseBuffer === null) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), start);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + dur);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  private sfxLaser(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxTone(ctx, dest, now, 'sawtooth', 980, 210, 0.14, 0.22);
    this.sfxTone(ctx, dest, now, 'square', 1480, 420, 0.09, 0.1);
  }

  private sfxMissile(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxNoise(ctx, dest, now, 'bandpass', 600, 1800, 0.28, 0.26);
    this.sfxTone(ctx, dest, now, 'triangle', 150, 55, 0.22, 0.28);
  }

  private sfxIon(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxTone(ctx, dest, now, 'sine', 620, 1180, 0.16, 0.22);
    this.sfxTone(ctx, dest, now + 0.03, 'triangle', 1240, 460, 0.18, 0.16);
  }

  private sfxBeam(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxTone(ctx, dest, now, 'sawtooth', 420, 680, 0.34, 0.18);
    this.sfxTone(ctx, dest, now, 'sine', 840, 1360, 0.34, 0.15);
  }

  private sfxFlak(ctx: AudioContext, dest: AudioNode, now: number): void {
    for (let i = 0; i < 3; i++) {
      this.sfxNoise(ctx, dest, now + i * 0.04, 'highpass', 1100, 400, 0.09, 0.18);
      this.sfxTone(ctx, dest, now + i * 0.04, 'square', 320 - i * 40, 90, 0.07, 0.14);
    }
  }

  private sfxShieldHit(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxTone(ctx, dest, now, 'sine', 1280, 540, 0.18, 0.22);
    this.sfxTone(ctx, dest, now, 'triangle', 440, 220, 0.14, 0.16);
  }

  private sfxHullHit(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxTone(ctx, dest, now, 'triangle', 135, 38, 0.24, 0.34);
    this.sfxNoise(ctx, dest, now, 'lowpass', 900, 180, 0.22, 0.32);
  }

  private sfxExplosion(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxTone(ctx, dest, now, 'sine', 110, 24, 0.65, 0.45);
    this.sfxNoise(ctx, dest, now, 'lowpass', 1200, 110, 0.72, 0.42);
  }

  private sfxCloak(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxTone(ctx, dest, now, 'sine', 900, 240, 0.42, 0.2);
    this.sfxTone(ctx, dest, now + 0.05, 'triangle', 600, 180, 0.38, 0.14);
  }

  private sfxJump(ctx: AudioContext, dest: AudioNode, now: number): void {
    this.sfxTone(ctx, dest, now, 'sine', 120, 940, 0.45, 0.22);
    this.sfxNoise(ctx, dest, now, 'bandpass', 300, 2400, 0.42, 0.18);
  }

  // ── Adaptive Space-Synth Sequencer ────────────────────────────────────────

  private startMusicLoop(): void {
    if (this.musicTimer !== null || this.musicMode === 'OFF') return;
    const stepMs = this.musicMode === 'EXPLORE' ? 326 : this.musicMode === 'COMBAT' ? 238 : 217;
    this.musicTimer = setInterval(() => this.tickMusic(), stepMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private tickMusic(): void {
    if (this.muted || this.musicVolume <= 0) return;
    const ctx = this.ctx;
    const dest = this.musicGain;
    if (ctx === null || dest === null || ctx.state !== 'running') return;

    const now  = ctx.currentTime + 0.02;
    const step = this.musicStep++ % 16;

    if (this.musicMode === 'EXPLORE') {
      // Gentle D-minor ambient space pad on beats 0 and 8, sparse crystalline arpeggio
      const arp = [62, -1, 69, -1, 74, -1, 69, 65, 60, -1, 67, -1, 72, -1, 67, 64];
      if (step === 0 || step === 8) {
        const root = step === 0 ? 50 : 48;
        this.musicNote(ctx, dest, now, 'sine', midiHz(root), 2.4, 0.14, 0.25);
        this.musicNote(ctx, dest, now, 'triangle', midiHz(root + 7), 2.2, 0.07, 0.35);
      }
      const n = arp[step];
      if (n > 0) this.musicNote(ctx, dest, now, 'sine', midiHz(n), 0.55, 0.1, 0.02);
      return;
    }

    if (this.musicMode === 'COMBAT') {
      // Driving FTL-style synth bass + rhythmic 16-step arpeggio
      const bass = [38, 38, 38, 41, 38, 38, 43, 41, 36, 36, 36, 39, 36, 36, 41, 39];
      const arp  = [62, 65, 69, 74, 69, 65, 72, 69, 60, 63, 67, 72, 67, 63, 70, 67];
      this.musicNote(ctx, dest, now, 'sawtooth', midiHz(bass[step]), 0.19, 0.12, 0.01);
      if (step % 2 === 0 || step % 4 === 3) {
        this.musicNote(ctx, dest, now, 'triangle', midiHz(arp[step]), 0.18, 0.09, 0.01);
      }
      if (step % 4 === 2) this.sfxNoise(ctx, dest, now, 'highpass', 4500, 6000, 0.04, 0.05);
      return;
    }

    // BOSS: urgent heavier minor progression + accent kicks
    const bass = [36, 36, 43, 36, 39, 39, 43, 41, 34, 34, 41, 34, 36, 38, 39, 43];
    const lead = [60, 63, 67, 72, 70, 67, 63, 67, 58, 62, 65, 70, 68, 65, 62, 67];
    this.musicNote(ctx, dest, now, 'sawtooth', midiHz(bass[step]), 0.18, 0.16, 0.008);
    this.musicNote(ctx, dest, now, 'square', midiHz(lead[step]), 0.15, 0.07, 0.01);
    if (step % 4 === 0) this.sfxTone(ctx, dest, now, 'sine', 110, 38, 0.11, 0.18);
    if (step % 4 === 2) this.sfxNoise(ctx, dest, now, 'bandpass', 2200, 1200, 0.06, 0.09);
  }

  private musicNote(
    ctx: AudioContext, dest: AudioNode, start: number,
    type: OscillatorType, freq: number, dur: number, peak: number, attack: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'sawtooth' ? 950 : 2400, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }
}

/** Shared singleton AudioEngine instance used by AudioSystem and UI scenes. */
export const audioEngine = new AudioEngine();
