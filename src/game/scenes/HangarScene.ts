import { audioEngine } from '../../engine/audio/AudioEngine';
import { COLOR } from '../../engine/ui/Theme';
import { startNewRun } from '../logic/RunSetup';
import { buyFleetPerk, toggleFleetPerk } from '../meta/FleetPerks';
import { saveProfile } from '../meta/MetaProfile';
import { loadSavedRun, restoreSavedRun, type SavedRunSnapshot } from '../meta/RunPersistence';
import { Profile } from '../resources/Profile';
import { Settings } from '../resources/Settings';
import { HangarScreen } from '../ui/HangarScreen';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Main menu: ship fleet, unlocks, Continue Run, difficulty/tutorial settings, and Stats/Achievements. */
export class HangarScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: HangarScreen;
  private savedRun: SavedRunSnapshot | null = null;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen = new HangarScreen(ctx.renderer, ctx.input);
    this.savedRun = loadSavedRun();
  }

  enter(): void {
    audioEngine.setMusicMode('EXPLORE');
    this.savedRun = loadSavedRun();
  }

  update(): void {
    const { world, renderer, router, systems } = this.ctx;
    const settings = world.resource(Settings);
    const profile  = world.resource(Profile);
    renderer.clear(COLOR.backdrop);

    const action = this.screen.draw(settings, profile, this.savedRun);
    if (action === null) return;
    switch (action.kind) {
      case 'SET_DIFFICULTY':
        settings.difficulty = action.difficulty;
        profile.settings.difficulty = action.difficulty;
        saveProfile(profile);
        break;
      case 'TOGGLE_TUTORIAL':
        settings.tutorialEnabled = !settings.tutorialEnabled;
        profile.settings.tutorialEnabled = settings.tutorialEnabled;
        saveProfile(profile);
        audioEngine.playSfx('ui_click');
        break;
      case 'TOGGLE_MUTE':
        profile.settings.muted = audioEngine.toggleMute();
        saveProfile(profile);
        if (!profile.settings.muted) audioEngine.playSfx('ui_click');
        break;
      case 'BUY_PERK':
        if (buyFleetPerk(profile, action.perkId)) {
          saveProfile(profile);
          audioEngine.playSfx('ui_buy');
        } else {
          audioEngine.playSfx('ui_error');
        }
        break;
      case 'TOGGLE_PERK':
        toggleFleetPerk(profile, action.perkId);
        saveProfile(profile);
        audioEngine.playSfx('ui_click');
        break;
      case 'TOGGLE_PURIST':
        profile.puristMode = !profile.puristMode;
        saveProfile(profile);
        audioEngine.playSfx('ui_click');
        break;
      case 'CONTINUE':
        if (this.savedRun !== null) {
          audioEngine.playSfx('jump');
          router.goTo(restoreSavedRun(world, systems, this.savedRun, renderer.getCanvasSize()));
        }
        break;
      case 'LAUNCH':
        audioEngine.playSfx('jump');
        router.goTo(startNewRun(world, systems, action.shipId, renderer.getCanvasSize()));
        break;
    }
  }
}
