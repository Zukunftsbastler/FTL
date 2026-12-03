import { powerColumnAt } from '../logic/CombatHud';
import { playerConsole } from '../logic/PlayerHud';
import { SystemPowerRequest } from '../intents/SystemPowerRequest';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

/**
 * Power panel input: left-click on a system column asks for one power unit more, right-click
 * for one less (SystemPowerRequest; PowerAllocationSystem decides). Sub-systems (PILOTING,
 * SENSORS, DOORS) take no reactor power and ignore clicks. Drawing: PowerPanelRenderSystem.
 */
export class PowerPanelInputSystem {
  private readonly input: IInput;
  private readonly renderer: IRenderer;

  constructor(input: IInput, renderer: IRenderer) {
    this.input    = input;
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const { height: canvasH } = this.renderer.getCanvasSize();
    const mouse   = this.input.getMousePosition();
    const console = playerConsole(world, canvasH);
    const i = powerColumnAt(console.layout, mouse.x, mouse.y);
    if (i === null) return;

    this.input.setCursor('pointer');
    const systemEntity = console.systems[i].entity;
    if (this.input.isMouseJustPressed(0)) {
      world.emit(SystemPowerRequest, { systemEntity, delta: 1 });
      this.input.consumeMouse(0);
    }
    if (this.input.isMouseJustPressed(2)) {
      world.emit(SystemPowerRequest, { systemEntity, delta: -1 });
      this.input.consumeMouse(2);
    }
  }
}
