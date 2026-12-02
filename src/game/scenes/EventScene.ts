import { startEncounter } from '../logic/EncounterSetup';
import { findPlayerShip } from '../logic/ShipQueries';
import { applyEventReward } from '../logic/RewardApplier';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Narrative event screen. The event must be loaded into EventSystem before switching here. */
export class EventScene implements Scene {
  private readonly ctx: SceneContext;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  update(): void {
    const { world, renderer, input, router, systems } = this.ctx;
    renderer.clear('#020810');
    systems.events.drawEventScreen(renderer, input, world, {
      onCombat: (shipId) => {
        startEncounter(world, systems, shipId, renderer.getCanvasSize());
        router.goTo('COMBAT');
      },
      onReward: (reward) => {
        applyEventReward(world, reward, systems.map);
        // Event damage can destroy the ship.
        const player = findPlayerShip(world);
        router.goTo(player !== null && player.ship.currentHull <= 0 ? 'GAME_OVER' : 'STAR_MAP');
      },
      onInstantReward: (reward) => { applyEventReward(world, reward, systems.map); },
      onNextEvent:     (id)     => { systems.events.loadEvent(id); },
      onStore:         ()       => { router.goTo('STORE'); },
      onContinue:      ()       => { router.goTo('STAR_MAP'); },
    });
  }
}
