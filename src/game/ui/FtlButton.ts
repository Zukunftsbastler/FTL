import { ENEMY_PANEL_W } from '../logic/CombatLayout';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, withAlpha } from '../../engine/ui/Theme';
import { FtlJumpRequest } from '../intents/FtlJumpRequest';
import { findPlayerShip } from '../logic/ShipQueries';
import { UiAnchors } from '../resources/UiAnchors';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

const FTL_BTN_W   = 160;
const FTL_BTN_H   = 40;
/** Vertical offset: centres the 40 px button in the 50 px top bar. */
const FTL_BTN_TOP = 5;
/** Gap between the right edge of the FTL button and the left edge of the enemy panel. */
const FTL_BTN_GAP = 8;

/**
 * The FTL button in the combat top bar: shows the charge and, once fully charged, emits
 * FtlJumpRequest on click. CombatScene executes the escape.
 */
export class FtlButton {
  private readonly input:    IInput;
  private readonly renderer: IRenderer;

  constructor(input: IInput, renderer: IRenderer) {
    this.input    = input;
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const ftlCharge = findPlayerShip(world)?.ship.ftlCharge ?? 0;
    this.drawButton(world, ftlCharge);

    if (ftlCharge >= 1.0 && this.input.isMouseJustPressed(0) && this.isHovered()) {
      world.emit(FtlJumpRequest, {});
      this.input.consumeMouse(0);
    }
  }

  private buttonX(): number {
    return this.renderer.getCanvasSize().width - ENEMY_PANEL_W - FTL_BTN_GAP - FTL_BTN_W;
  }

  private isHovered(): boolean {
    const bx = this.buttonX();
    const mouse = this.input.getMousePosition();
    return mouse.x >= bx && mouse.x <= bx + FTL_BTN_W &&
           mouse.y >= FTL_BTN_TOP && mouse.y <= FTL_BTN_TOP + FTL_BTN_H;
  }

  private drawButton(world: IWorld, ftlCharge: number): void {
    const bx    = this.buttonX();
    const by    = FTL_BTN_TOP;
    const ctx   = this.renderer.getContext();
    world.resource(UiAnchors)['ftl_button'] = { x: bx, y: by, w: FTL_BTN_W, h: FTL_BTN_H };
    const isReady = ftlCharge >= 1.0;
    const label   = isReady ? 'FTL ESCAPE' : 'FTL CHARGING';

    // Beveled button — cyan when ready, dark when charging.
    UIRenderer.drawBeveledButton(ctx, bx, by, FTL_BTN_W, FTL_BTN_H, label, isReady);

    // Charge bar inside the button, below the tooltip.
    if (ftlCharge > 0 && !isReady) {
      this.renderer.drawRect(bx, by,
        Math.round(FTL_BTN_W * ftlCharge), FTL_BTN_H, withAlpha(COLOR.warning, 0.25), true);
    }

    // Tooltip on hover.
    if (this.isHovered()) {
      const mouse = this.input.getMousePosition();
      const tip = isReady
        ? 'Click to escape combat via FTL jump.'
        : `FTL drive charging. Requires crew in Piloting room and engine power. ${Math.round(ftlCharge * 100)}% charged.`;
      this.renderer.drawTooltip(mouse.x, mouse.y, tip);
    }
  }
}
