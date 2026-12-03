import { BOTTOM_HUD_H } from '../logic/CombatLayout';
import { SYSPANEL_X, SYSTEM_COL_W, playerPanelSystems } from '../logic/PowerPanel';
import { SystemPowerRequest } from '../intents/SystemPowerRequest';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

/**
 * Power panel input: left-click on a system column asks for one power unit more, right-click
 * for one less (SystemPowerRequest; PowerAllocationSystem decides). Sub-systems (PILOTING,
 * SENSORS, DOORS) have no column. Drawing: PowerPanelRenderSystem.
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
    const sysY0   = canvasH - BOTTOM_HUD_H + 6;
    const mouse   = this.input.getMousePosition();
    const columns = playerPanelSystems(world);

    if (mouse.y < sysY0 || mouse.y >= sysY0 + BOTTOM_HUD_H) return;
    const i = Math.floor((mouse.x - SYSPANEL_X) / SYSTEM_COL_W);
    if (mouse.x < SYSPANEL_X || i >= columns.length) return;

    this.input.setCursor('pointer');
    const systemEntity = columns[i].entity;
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
