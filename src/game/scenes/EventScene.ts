import { COLOR } from '../../engine/ui/Theme';
import { startEncounter } from '../logic/EncounterSetup';
import { resolveEventChoice } from '../logic/EventChoices';
import { stageEvent } from '../logic/EventDeck';
import { findPlayerShip } from '../logic/ShipQueries';
import { applyEventReward } from '../logic/RewardApplier';
import { Run } from '../resources/RunState';
import { EventScreen } from '../ui/EventScreen';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Narrative event screen. Shows `run.currentEvent` (staged via logic/EventDeck). */
export class EventScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: EventScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen = new EventScreen(ctx.renderer, ctx.input);
  }

  update(): void {
    const { world, renderer, router, systems } = this.ctx;
    const run   = world.resource(Run);
    const event = run.currentEvent;
    if (event === null) { router.goTo('STAR_MAP'); return; }

    renderer.clear(COLOR.backdrop);
    const choice = this.screen.draw(world, event);
    if (choice === null) return;

    const outcome = resolveEventChoice(run, choice);
    switch (outcome.kind) {
      case 'COMBAT':
        run.currentEvent = null;
        if (outcome.reward !== undefined) applyEventReward(world, outcome.reward);
        if (this.playerDestroyed()) { router.goTo('GAME_OVER'); break; }
        startEncounter(world, systems, outcome.shipId, renderer.getCanvasSize());
        router.goTo('COMBAT');
        break;
      case 'REWARD':
        run.currentEvent = null;
        applyEventReward(world, outcome.reward);
        if (this.playerDestroyed()) { router.goTo('GAME_OVER'); break; }
        // A follow-up event stays on this screen; without one (or if it is unknown) back to the map.
        if (outcome.nextEventId === undefined || !stageEvent(run, outcome.nextEventId)) router.goTo('STAR_MAP');
        break;
      case 'NEXT_EVENT':
        // A broken chain (unknown ID) ends the event instead of leaving it stuck on screen.
        if (!stageEvent(run, outcome.eventId)) {
          run.currentEvent = null;
          router.goTo('STAR_MAP');
        }
        break;
      case 'STORE':
        run.currentEvent = null;
        router.goTo('STORE');
        break;
      case 'CONTINUE':
        run.currentEvent = null;
        router.goTo('STAR_MAP');
        break;
    }
  }

  /** Event damage can destroy the ship. */
  private playerDestroyed(): boolean {
    const player = findPlayerShip(this.ctx.world);
    return player !== null && player.ship.currentHull <= 0;
  }
}
