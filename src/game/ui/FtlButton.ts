import { COLOR, font } from '../../engine/ui/Theme';
import { drawPlate, chamferedRect } from '../art/HudArt';
import { computeTopHud, inRect, type TopHudLayout } from '../logic/CombatHud';
import { FtlJumpRequest } from '../intents/FtlJumpRequest';
import { findPlayerShip } from '../logic/ShipQueries';
import { UiAnchors } from '../resources/UiAnchors';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

/**
 * The FTL plate in the combat HUD (logic/CombatHud): drive charge bar and the JUMP button,
 * which emits FtlJumpRequest on click once fully charged. CombatScene executes the escape.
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
    const layout    = computeTopHud(this.renderer.getCanvasSize().width);
    this.draw(world, layout, ftlCharge);

    if (ftlCharge >= 1.0 && this.input.isMouseJustPressed(0) && this.isHovered(layout)) {
      world.emit(FtlJumpRequest, {});
      this.input.consumeMouse(0);
    }
  }

  private isHovered(layout: TopHudLayout): boolean {
    const mouse = this.input.getMousePosition();
    return inRect(layout.jump, mouse.x, mouse.y);
  }

  private draw(world: IWorld, layout: TopHudLayout, ftlCharge: number): void {
    const { ftl, jump, ftlCharge: bar } = layout;
    world.resource(UiAnchors)['ftl_button'] = ftl;
    const isReady = ftlCharge >= 1.0;
    const hovered = this.isHovered(layout);

    drawPlate(this.renderer, [
      { x: ftl.x, y: -10 }, { x: ftl.x + ftl.w, y: -10 }, { x: ftl.x + ftl.w, y: ftl.h - 18 },
      { x: ftl.x + ftl.w - 18, y: ftl.h }, { x: ftl.x + 18, y: ftl.h }, { x: ftl.x, y: ftl.h - 18 },
    ]);
    this.renderer.drawText('FTL DRIVE', bar.x, 26, font('xs', 'bold'), COLOR.textMuted, 'left');
    this.renderer.drawText(isReady ? 'READY' : `${Math.round(ftlCharge * 100)}%`, bar.x + bar.w, 26,
      font('xs', 'bold'), isReady ? COLOR.accent : COLOR.textDim, 'right');
    this.renderer.drawRect(bar.x, bar.y, bar.w, bar.h, COLOR.powerEmpty, true);
    this.renderer.drawRect(bar.x, bar.y, Math.round(bar.w * Math.min(1, ftlCharge)), bar.h, COLOR.accent, true);

    drawPlate(this.renderer, chamferedRect(jump.x, jump.y, jump.w, jump.h, { tl: 6, br: 6 }), isReady
      ? { radius: 2, border: hovered ? COLOR.accentHover : COLOR.accent, fillTop: hovered ? COLOR.accentHover : COLOR.accent, fillBottom: COLOR.accent }
      : { radius: 2, border: COLOR.divider, fillTop: COLOR.inset, fillBottom: COLOR.inset });
    this.renderer.drawText('JUMP', jump.x + jump.w / 2, jump.y + jump.h / 2 + 5, font('md', 'bold'),
      isReady ? COLOR.textOnAccent : COLOR.textDim, 'center');

    if (hovered) {
      const mouse = this.input.getMousePosition();
      const tip = isReady
        ? 'Click to escape combat via FTL jump.'
        : `FTL drive charging. Requires crew in Piloting room and engine power. ${Math.round(ftlCharge * 100)}% charged.`;
      this.renderer.drawTooltip(mouse.x, mouse.y, tip);
    }
  }
}
