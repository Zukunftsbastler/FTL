import { COLOR } from '../../engine/ui/Theme';
import { startNewRun } from '../logic/RunSetup';
import { Settings } from '../resources/Settings';
import { HangarScreen } from '../ui/HangarScreen';
import type { Scene } from './Scene';
import type { SceneContext } from './SceneContext';

/** Main menu: ship and difficulty selection. LAUNCH starts a new run. */
export class HangarScene implements Scene {
  private readonly ctx: SceneContext;
  private readonly screen: HangarScreen;

  constructor(ctx: SceneContext) {
    this.ctx    = ctx;
    this.screen = new HangarScreen(ctx.renderer, ctx.input);
  }

  update(): void {
    const { world, renderer, router, systems } = this.ctx;
    const settings = world.resource(Settings);
    renderer.clear(COLOR.backdrop);

    const action = this.screen.draw(settings);
    if (action === null) return;
    switch (action.kind) {
      case 'SET_DIFFICULTY':  settings.difficulty = action.difficulty; break;
      case 'TOGGLE_TUTORIAL': settings.tutorialEnabled = !settings.tutorialEnabled; break;
      case 'LAUNCH':
        router.goTo(startNewRun(world, systems, action.shipId, renderer.getCanvasSize()));
        break;
    }
  }
}
