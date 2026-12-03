import { startEncounter } from '../logic/EncounterSetup';
import { stageEvent, stageRandomEvent } from '../logic/EventDeck';
import { Run } from '../resources/RunState';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Beacon map of the current sector. Choosing a beacon leads to an event, store or fight. */
export class StarMapScene implements Scene {
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  update(): void {
    const { world, renderer, input, router, systems } = this.ctx;

    // Oxygen and suffocation keep running on the map (open airlocks, damaged O2).
    systems.oxygen.update(world);
    systems.crew.update(world);

    const { width } = renderer.getCanvasSize();
    renderer.clear('#00000f');
    renderer.drawText('STAR MAP', width / 2, 55, '28px monospace', '#aaccff', 'center');
    renderer.drawText('Click a connected node to jump (costs 1 Fuel)', width / 2, 80, '12px monospace', '#445566', 'center');

    systems.tutorialTriggers.updateStarMap(world);

    systems.map.drawStarMap(renderer, input, world, {
      onCombat: (shipId) => {
        startEncounter(world, systems, shipId, renderer.getCanvasSize());
        router.goTo('COMBAT');
      },
      onEvent: (eventId) => {
        const run    = world.resource(Run);
        const staged = (eventId !== undefined && stageEvent(run, eventId)) || stageRandomEvent(run);
        router.goTo(staged ? 'EVENT' : 'STAR_MAP');
      },
      onStore: () => { router.goTo('STORE'); },
      onShip:  () => { router.goTo('UPGRADE'); },
      onExit:  () => { router.goTo('SECTOR_MAP_SELECTION'); },
    });
  }
}
