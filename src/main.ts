import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import { audioEngine } from './engine/audio/AudioEngine';
import { AssetLoader } from './utils/AssetLoader';
import { font } from './engine/ui/Theme';
import { Input } from './engine/Input';
import { fitViewport } from './engine/Viewport';
import { svgRaster } from './engine/svg/SvgRaster';
import { crewPreloadList } from './game/art/ArtSprites';
import { Renderer } from './engine/Renderer';
import { Time } from './engine/Time';
import { World } from './engine/World';
import { pregenerateExplosions } from './game/vfx/ExplosionGenerator';
import { createGameSystems } from './game/scenes/GameSystems';
import { SceneRouter } from './game/scenes/SceneRouter';
import { HangarScene } from './game/scenes/HangarScene';
import { StarMapScene } from './game/scenes/StarMapScene';
import { SectorSelectionScene } from './game/scenes/SectorSelectionScene';
import { CombatScene } from './game/scenes/CombatScene';
import { VictoryScene } from './game/scenes/VictoryScene';
import { GameOverScene } from './game/scenes/GameOverScene';
import { EventScene } from './game/scenes/EventScene';
import { ShipOverviewScene } from './game/scenes/ShipOverviewScene';
import { StoreScene } from './game/scenes/StoreScene';
import { OptionsOverlay } from './game/ui/OptionsOverlay';
import { isTutorialOpen } from './game/logic/Tutorials';
import { loadProfile, saveProfile } from './game/meta/MetaProfile';
import { Profile } from './game/resources/Profile';
import { Run, createRunState } from './game/resources/RunState';
import { Settings, createSettings } from './game/resources/Settings';
import { Targeting, createTargetingState } from './game/resources/TargetingState';
import { Tutorial, createTutorialState } from './game/resources/TutorialState';
import { UiAnchors } from './game/resources/UiAnchors';
import type { SceneContext } from './game/scenes/SceneContext';
import type { AugmentTemplate } from './game/data/AugmentTemplate';
import type { CrewRaceStats } from './game/data/CrewRaceStats';
import type { DroneTemplate } from './game/data/DroneTemplate';
import type { EventTemplate } from './game/data/EventTemplate';
import type { SectorTemplate } from './game/data/SectorTemplate';
import type { ShipTemplate } from './game/data/ShipTemplate';
import type { StoryTemplate } from './game/data/StoryTemplate';
import type { WeaponTemplate } from './game/data/WeaponTemplate';

/**
 * Entry point: loads data, builds systems and scenes, runs the frame loop.
 * Game logic lives in the scenes (src/game/scenes) and systems, not here.
 */

// ── Canvas ────────────────────────────────────────────────────────────────────

const canvas = document.getElementById('game-canvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('main: #game-canvas is missing or not a <canvas>.');
}
const ctx2d = canvas.getContext('2d');
if (ctx2d === null) {
  throw new Error('main: failed to acquire 2D rendering context.');
}

const renderer = new Renderer(ctx2d);
const world    = new World();
// Run is empty until the Hangar starts a run (startNewRun replaces it); the others live
// for the whole session.
const profile = loadProfile();
audioEngine.setMuted(profile.settings.muted);
audioEngine.setSfxVolume(profile.settings.sfxVolume);
audioEngine.setMusicVolume(profile.settings.musicVolume);
world.setResource(Profile, profile);
world.setResource(Run, createRunState());
world.setResource(Settings, {
  ...createSettings(),
  difficulty:      profile.settings.difficulty,
  tutorialEnabled: profile.settings.tutorialEnabled,
  autofire:        profile.settings.autofire,
});
world.setResource(Tutorial, createTutorialState());
world.setResource(UiAnchors, {});
world.setResource(Targeting, createTargetingState());
const input    = new Input(canvas);

/**
 * Fits the canvas to the window at the screen's pixel density (sharp on Retina); windows
 * below the minimum logical size show the game scaled down (engine/Viewport).
 */
function resizeCanvas(): void {
  const view = fitViewport(window.innerWidth, window.innerHeight);
  renderer.resize(view.width, view.height, window.devicePixelRatio || 1, view.scale);
  input.setViewScale(view.scale);
  svgRaster.setScale((window.devicePixelRatio || 1) * view.scale);
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// ── Assets ────────────────────────────────────────────────────────────────────

const STORY_IDS = [
  'story_quarantine', 'story_baddies', 'story_simulation', 'story_relativity', 'story_trojan',
  'story_bait', 'story_omelas', 'story_paradox', 'story_zoo', 'story_amnesia',
];

function generatePlaceholderAssets(): Promise<void> {
  const SIZE = 32;
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width  = SIZE;
  tmpCanvas.height = SIZE;
  const tmpCtx = tmpCanvas.getContext('2d');
  if (tmpCtx === null) {
    return Promise.reject(new Error('generatePlaceholderAssets: failed to get 2D context.'));
  }
  tmpCtx.fillStyle   = '#00ccff';
  tmpCtx.fillRect(0, 0, SIZE, SIZE);
  tmpCtx.strokeStyle = '#ffffff';
  tmpCtx.lineWidth   = 2;
  tmpCtx.strokeRect(1, 1, SIZE - 2, SIZE - 2);
  return AssetLoader.loadImage('cursor-sprite', tmpCanvas.toDataURL());
}

/**
 * Loads the self-hosted UI font before the first frame, so canvas text never flashes a fallback.
 * Not fatal: if it fails, the Theme's fallback fonts are used.
 */
async function loadUiFont(): Promise<void> {
  try {
    await Promise.all([font('sm'), font('sm', 'semibold'), font('sm', 'bold')].map((f) => document.fonts.load(f)));
  } catch (err: unknown) {
    console.warn('[main] UI font failed to load, using fallback fonts:', err);
  }
}

async function loadAssets(): Promise<void> {
  await Promise.all([
    generatePlaceholderAssets(),
    AssetLoader.loadJSON<ShipTemplate[]>('ships',       '/data/ships.json'),
    AssetLoader.loadJSON<WeaponTemplate[]>('weapons',   '/data/weapons.json'),
    AssetLoader.loadJSON<EventTemplate[]>('events',     '/data/events.json'),
    AssetLoader.loadJSON<CrewRaceStats[]>('crew_stats', '/data/crew_stats.json'),
    AssetLoader.loadJSON<AugmentTemplate[]>('augments', '/data/augments.json'),
    AssetLoader.loadJSON<DroneTemplate[]>('drones',     '/data/drones.json'),
    AssetLoader.loadJSON<SectorTemplate[]>('sectors',   '/data/sectors.json'),
    ...STORY_IDS.map((id) => AssetLoader.loadJSON<StoryTemplate>(id, `/data/stories/${id}.json`)),
    loadUiFont(),
  ]);
  // Pre-render explosion spritesheets once (WebGL → cached canvases) and decode the crew
  // figures, so the first frame with crew is complete.
  pregenerateExplosions();
  await svgRaster.preload(crewPreloadList());
}

// ── Start ─────────────────────────────────────────────────────────────────────

async function init(): Promise<void> {
  await loadAssets();

  const router  = new SceneRouter('HANGAR');
  const systems = createGameSystems(renderer, input);
  const options = new OptionsOverlay(renderer, input);
  const ctx: SceneContext = { world, renderer, input, router, systems };

  router.register('HANGAR',               new HangarScene(ctx));
  router.register('STAR_MAP',             new StarMapScene(ctx));
  router.register('SECTOR_MAP_SELECTION', new SectorSelectionScene(ctx));
  router.register('COMBAT',               new CombatScene(ctx));
  router.register('VICTORY',              new VictoryScene(ctx));
  router.register('GAME_OVER',            new GameOverScene(ctx, 'LOST'));
  router.register('RUN_WON',              new GameOverScene(ctx, 'WON'));
  router.register('EVENT',                new EventScene(ctx));
  router.register('UPGRADE',              new ShipOverviewScene(ctx));
  router.register('STORE',                new StoreScene(ctx));

  const unlockAudio = (): void => { audioEngine.unlock(); };
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);
  audioEngine.setMusicMode('EXPLORE');

  let lastTimestamp = performance.now();

  function frame(timestamp: number): void {
    if (input.isKeyJustPressed('KeyM')) {
      profile.settings.muted = audioEngine.toggleMute();
      saveProfile(profile);
    }
    if (input.isKeyJustPressed('KeyV')) {
      const settings = world.resource(Settings);
      settings.autofire = !settings.autofire;
      profile.settings.autofire = settings.autofire;
      saveProfile(profile);
      audioEngine.playSfx('ui_click');
    }
    // Pause/Options overlay (Escape) and Tutorial modal swallow input before scenes run.
    const optionsOpen = options.handleInput(world, router);
    if (!optionsOpen) systems.tutorial.handleInput(world);

    // Moving the window to a screen with a different pixel density fires no resize event.
    if ((window.devicePixelRatio || 1) !== renderer.getPixelRatio()) resizeCanvas();

    // Re-centre ships after a window resize (no-op while the canvas size is unchanged).
    const { width, height } = renderer.getCanvasSize();
    systems.shipLayout.update(world, width, height);

    // dt = 0 while paused, options open, or tutorial modal open: all timers freeze.
    const frozen = optionsOpen || router.isPaused() || isTutorialOpen(world);
    Time.tick(frozen ? lastTimestamp : timestamp, lastTimestamp);
    lastTimestamp = timestamp;

    router.update();

    // Events emitted this frame become readable next frame (see World.emit).
    world.flushEvents();

    // Overlays draw on top of every scene.
    systems.tutorial.draw(world);
    options.draw(world);

    // Flush "just pressed" last, so every system above saw this frame's input.
    input.update();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

init().catch((err: unknown) => console.error('[main] Initialisation failed:', err));
