import { audioEngine } from '../../engine/audio/AudioEngine';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, baselineOffset, font } from '../../engine/ui/Theme';
import { saveProfile } from '../meta/MetaProfile';
import { saveActiveRun } from '../meta/RunPersistence';
import { Profile } from '../resources/Profile';
import { Settings } from '../resources/Settings';
import { drawButton, inside, type Rect } from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { SceneRouter } from '../scenes/SceneRouter';

const MODAL_W = 540;
const MODAL_H = 474;

const HOTKEYS: ReadonlyArray<readonly [string, string]> = [
  ['SPACE',   'Tactical pause (combat)'],
  ['1 – 4',   'Select / target weapon'],
  ['V',       'Toggle Autofire ON/OFF'],
  ['C',       'Activate Cloaking'],
  ['H',       'Activate Hacking'],
  ['T',       'Teleport selected crew'],
  ['D',       'Deploy next drone'],
  ['M',       'Mute / unmute audio'],
  ['ESC',     'Open / close this menu'],
  ['LMB/RMB', 'Select / move crew & doors'],
];

/**
 * Global Pause & Options overlay toggled via Escape during a run:
 * volume controls, mute, autofire, tutorials, hotkey cheat-sheet, and Save & Quit to Hangar.
 */
export class OptionsOverlay {
  private readonly renderer: IRenderer;
  private readonly input: IInput;
  private open = false;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  isOpen(): boolean { return this.open; }
  close(): void { this.open = false; }

  /** Processes Escape and modal clicks before scenes run. Returns true if open. */
  handleInput(world: IWorld, router: SceneRouter): boolean {
    if (router.state === 'HANGAR') {
      this.open = false;
      return false;
    }
    if (this.input.isKeyJustPressed('Escape')) {
      this.open = !this.open;
      audioEngine.playSfx('ui_click');
      return this.open;
    }
    if (!this.open) return false;

    if (!this.input.isMouseJustPressed(0)) return true;
    const mouse = this.input.getMousePosition();
    const { width, height } = this.renderer.getCanvasSize();
    const mx = Math.round((width - MODAL_W) / 2);
    const my = Math.round((height - MODAL_H) / 2);
    const rects = this.layoutRects(mx, my);

    this.input.consumeMouse(0);
    const profile  = world.resource(Profile);
    const settings = world.resource(Settings);

    const persist = (): void => { saveProfile(profile); };

    if (inside(mouse, rects.sfxMinus)) {
      const v = Math.round(Math.max(0, audioEngine.getSfxVolume() - 0.1) * 10) / 10;
      audioEngine.setSfxVolume(v);
      profile.settings.sfxVolume = v;
      persist();
      audioEngine.playSfx('ui_click');
    } else if (inside(mouse, rects.sfxPlus)) {
      const v = Math.round(Math.min(1, audioEngine.getSfxVolume() + 0.1) * 10) / 10;
      audioEngine.setSfxVolume(v);
      profile.settings.sfxVolume = v;
      persist();
      audioEngine.playSfx('ui_click');
    } else if (inside(mouse, rects.musMinus)) {
      const v = Math.round(Math.max(0, audioEngine.getMusicVolume() - 0.1) * 10) / 10;
      audioEngine.setMusicVolume(v);
      profile.settings.musicVolume = v;
      persist();
      audioEngine.playSfx('ui_click');
    } else if (inside(mouse, rects.musPlus)) {
      const v = Math.round(Math.min(1, audioEngine.getMusicVolume() + 0.1) * 10) / 10;
      audioEngine.setMusicVolume(v);
      profile.settings.musicVolume = v;
      persist();
      audioEngine.playSfx('ui_click');
    } else if (inside(mouse, rects.muteBtn)) {
      profile.settings.muted = audioEngine.toggleMute();
      persist();
      if (!profile.settings.muted) audioEngine.playSfx('ui_click');
    } else if (inside(mouse, rects.autoBtn)) {
      settings.autofire = !settings.autofire;
      profile.settings.autofire = settings.autofire;
      persist();
      audioEngine.playSfx('ui_click');
    } else if (inside(mouse, rects.tutBtn)) {
      settings.tutorialEnabled = !settings.tutorialEnabled;
      profile.settings.tutorialEnabled = settings.tutorialEnabled;
      persist();
      audioEngine.playSfx('ui_click');
    } else if (inside(mouse, rects.resumeBtn)) {
      this.open = false;
      audioEngine.playSfx('ui_click');
    } else if (inside(mouse, rects.saveQuitBtn)) {
      // Save current run state when on map/event/store/upgrade; in combat keep last map auto-save.
      if (router.state !== 'COMBAT') saveActiveRun(world);
      this.open = false;
      audioEngine.playSfx('ui_click');
      router.goTo('HANGAR');
    }
    return this.open;
  }

  draw(world: IWorld): void {
    if (!this.open) return;
    const r = this.renderer;
    const ctx = r.getContext();
    const { width, height } = r.getCanvasSize();
    const mouse = this.input.getMousePosition();

    r.drawRect(0, 0, width, height, COLOR.scrim, true);

    const mx = Math.round((width - MODAL_W) / 2);
    const my = Math.round((height - MODAL_H) / 2);
    UIRenderer.drawSciFiPanel(ctx, mx, my, MODAL_W, MODAL_H, { title: 'PAUSED  ·  OPTIONS & CONTROLS' });

    const rects    = this.layoutRects(mx, my);
    const profile  = world.resource(Profile);
    const settings = world.resource(Settings);

    // ── Volume sliders ─────────────────────────────────────────────────────
    this.drawVolumeRow('SFX VOLUME',   audioEngine.getSfxVolume(),   mx + 24, rects.sfxMinus, rects.sfxPlus, mouse);
    this.drawVolumeRow('MUSIC VOLUME', audioEngine.getMusicVolume(), mx + 24, rects.musMinus, rects.musPlus, mouse);

    // ── Toggle pills ───────────────────────────────────────────────────────
    const muted = profile.settings.muted;
    drawButton(r, muted ? '🔇 MUTED [M]' : '🔊 AUDIO ON [M]', rects.muteBtn,
      muted ? CONTROL.danger : (inside(mouse, rects.muteBtn) ? CONTROL.hover : CONTROL.confirm));
    drawButton(r, settings.autofire ? 'AUTOFIRE: ON [V]' : 'AUTOFIRE: OFF [V]', rects.autoBtn,
      settings.autofire ? CONTROL.confirm : (inside(mouse, rects.autoBtn) ? CONTROL.hover : CONTROL.idle));
    drawButton(r, settings.tutorialEnabled ? 'TUTORIALS: ON' : 'TUTORIALS: OFF', rects.tutBtn,
      settings.tutorialEnabled ? CONTROL.confirm : (inside(mouse, rects.tutBtn) ? CONTROL.hover : CONTROL.idle));

    // ── Hotkeys cheat-sheet ────────────────────────────────────────────────
    const hkTop = rects.muteBtn.y + 44;
    r.drawLine(mx + 20, hkTop - 6, mx + MODAL_W - 20, hkTop - 6, COLOR.divider, 1);
    r.drawText('HOTKEYS', mx + 24, hkTop + 10, font('xs', 'bold'), COLOR.textDim, 'left');
    const colW = (MODAL_W - 56) / 2;
    HOTKEYS.forEach(([key, desc], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const kx = mx + 24 + col * (colW + 8);
      const ky = hkTop + 20 + row * 24;
      UIRenderer.drawPill(ctx, kx, ky, 68, 20, COLOR.inset);
      r.drawText(key, kx + 34, ky + 10 + baselineOffset('xs'), font('xs', 'bold'), COLOR.accent, 'center');
      r.drawText(desc, kx + 76, ky + 10 + baselineOffset('xs'), font('xs'), COLOR.textMuted, 'left');
    });

    // ── Bottom buttons: Resume + Save & Quit ───────────────────────────────
    drawButton(r, '▶  RESUME [ESC]', rects.resumeBtn,
      inside(mouse, rects.resumeBtn) ? CONTROL.selected : CONTROL.confirm);
    drawButton(r, 'SAVE & QUIT TO HANGAR', rects.saveQuitBtn,
      inside(mouse, rects.saveQuitBtn) ? CONTROL.hover : CONTROL.danger);
  }

  private drawVolumeRow(
    label: string, value: number, leftX: number, minus: Rect, plus: Rect, mouse: { x: number; y: number },
  ): void {
    const r = this.renderer;
    r.drawText(label, leftX, minus.y + 14 + baselineOffset('sm'), font('sm', 'semibold'), COLOR.text, 'left');
    drawButton(r, '−', minus, inside(mouse, minus) ? CONTROL.hover : CONTROL.idle);
    const barX = minus.x + minus.w + 8;
    const barW = plus.x - barX - 8;
    const steps = 10;
    const active = Math.round(value * steps);
    const segW = Math.floor((barW - (steps - 1) * 3) / steps);
    for (let i = 0; i < steps; i++) {
      r.drawRect(barX + i * (segW + 3), minus.y + 6, segW, 16, i < active ? COLOR.accent : COLOR.powerEmpty, true);
    }
    drawButton(r, '+', plus, inside(mouse, plus) ? CONTROL.hover : CONTROL.idle);
    r.drawText(`${Math.round(value * 100)}%`, plus.x + plus.w + 10, minus.y + 14 + baselineOffset('xs'),
      font('xs', 'bold'), COLOR.textMuted, 'left');
  }

  private layoutRects(mx: number, my: number): {
    sfxMinus: Rect; sfxPlus: Rect; musMinus: Rect; musPlus: Rect;
    muteBtn: Rect; autoBtn: Rect; tutBtn: Rect; resumeBtn: Rect; saveQuitBtn: Rect;
  } {
    const row1Y = my + 54;
    const row2Y = my + 94;
    const togY  = my + 140;
    const togW  = Math.floor((MODAL_W - 48 - 16) / 3);
    const btnY  = my + MODAL_H - 58;
    return {
      sfxMinus:    { x: mx + 168, y: row1Y, w: 32, h: 28 },
      sfxPlus:     { x: mx + MODAL_W - 102, y: row1Y, w: 32, h: 28 },
      musMinus:    { x: mx + 168, y: row2Y, w: 32, h: 28 },
      musPlus:     { x: mx + MODAL_W - 102, y: row2Y, w: 32, h: 28 },
      muteBtn:     { x: mx + 24, y: togY, w: togW, h: 32 },
      autoBtn:     { x: mx + 24 + togW + 8, y: togY, w: togW, h: 32 },
      tutBtn:      { x: mx + 24 + (togW + 8) * 2, y: togY, w: togW, h: 32 },
      resumeBtn:   { x: mx + 24, y: btnY, w: 224, h: 40 },
      saveQuitBtn: { x: mx + MODAL_W - 248, y: btnY, w: 224, h: 40 },
    };
  }
}
