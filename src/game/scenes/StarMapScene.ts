import { audioEngine } from '../../engine/audio/AudioEngine';
import { COLOR } from '../../engine/ui/Theme';
import { startEncounter } from '../logic/EncounterSetup';
import { stageEvent, stageRandomEvent } from '../logic/EventDeck';
import { assignQuestNodes, enterSector, jumpTo, waitForRescue, type MapOutcome } from '../logic/StarMapNavigation';
import { saveActiveRun } from '../meta/RunPersistence';
import { Run } from '../resources/RunState';
import { StarMapScreen } from '../ui/StarMapScreen';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Beacon map of the current sector. Choosing a beacon leads to an event, store or fight. */
export class StarMapScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: StarMapScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen = new StarMapScreen(ctx.renderer, ctx.input);
  }

  enter(): void {
    audioEngine.setMusicMode('EXPLORE');
    saveActiveRun(this.ctx.world);
  }

  update(): void {
    const { world, renderer, router, systems } = this.ctx;
    const run = world.resource(Run);

    // Oxygen and suffocation keep running on the map (open airlocks, damaged O2).
    systems.oxygen.update(world);
    systems.crew.update(world);

    const { width, height } = renderer.getCanvasSize();
    if (run.starMap === null) enterSector(run, width, height);
    assignQuestNodes(run);

    renderer.clear(COLOR.backdrop);
    systems.tutorialTriggers.updateStarMap(world);

    const action = this.screen.draw(world, run, true);
    if (action === null) return;
    if (action.kind === 'OPEN_SHIP') { router.goTo('UPGRADE'); return; }
    const outcome = action.kind === 'JUMP' ? jumpTo(world, action.nodeId) : waitForRescue(world);
    if (outcome !== null) {
      if (action.kind === 'JUMP') audioEngine.playSfx('jump');
      this.arrive(outcome);
    }
  }

  private arrive(outcome: MapOutcome): void {
    const { world, renderer, router, systems } = this.ctx;
    const run = world.resource(Run);
    switch (outcome.kind) {
      case 'COMBAT':
        startEncounter(world, systems, outcome.shipId, renderer.getCanvasSize());
        router.goTo('COMBAT');
        break;
      case 'EVENT': {
        const staged = (outcome.eventId !== undefined && stageEvent(run, outcome.eventId)) || stageRandomEvent(run);
        if (staged) router.goTo('EVENT');
        break;
      }
      case 'STORE': router.goTo('STORE');                break;
      case 'EXIT':  router.goTo('SECTOR_MAP_SELECTION'); break;
    }
  }
}
