import { purchaseBlock } from '../logic/StorePurchase';
import { findPlayerShip } from '../logic/ShipQueries';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { COLOR, CONTROL, PANEL, SPACE, baselineOffset, font } from '../../engine/ui/Theme';
import {
  PILL_GAP, PILL_H,
  drawButton, drawFooterButton, drawPanel, drawPill, drawResourceTabsRight, drawScreenTitle, inside,
  type Rect,
} from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { StoreInventory, StoreItem } from '../data/StoreInventory';

const PAD = SPACE.md;
const PRICE_FONT = font('sm', 'semibold');

export type StoreAction =
  | { readonly kind: 'BUY'; readonly itemId: string }
  | { readonly kind: 'LEAVE' };

/** Store: resources, weapons and systems in three panels. Returns BUY or LEAVE. */
export class StoreScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  /** The map backdrop is drawn by the scene first. */
  draw(world: IWorld, inventory: StoreInventory): StoreAction | null {
    const r = this.renderer;
    const { width, height } = r.getCanvasSize();
    const ship = findPlayerShip(world)?.ship;
    if (ship === undefined) return { kind: 'LEAVE' };

    const mouse   = this.input.getMousePosition();
    const clicked = this.input.isMouseJustPressed(0);
    let action: StoreAction | null = null;

    drawScreenTitle(r, 'STORE');
    drawResourceTabsRight(r, [
      ['SCRAP', String(ship.scrap)], ['FUEL', String(ship.fuel)],
      ['MISSILE', String(ship.missiles)], ['HULL', `${Math.ceil(ship.currentHull)}/${ship.maxHull}`],
    ], width - 10, 14);

    const PY = 76;
    const PH = height - PY - 64;
    const resources = inventory.items.filter((it) => it.category === 'RESOURCE');
    const weapons   = inventory.items.filter((it) => it.category === 'WEAPON');
    const systems   = inventory.items.filter((it) => it.category === 'SYSTEM');

    const LP_X = 10;
    const LP_W = 210;
    const CP_W = weapons.length > 0 ? 320 : 0;
    const CP_X = LP_X + LP_W + (CP_W > 0 ? 8 : 0);
    const RP_W = systems.length > 0 ? Math.max(200, width - CP_X - CP_W - 18) : 0;
    const RP_X = CP_X + CP_W + (RP_W > 0 ? 8 : 0);

    const column = (title: string, items: StoreItem[], x: number, w: number): void => {
      drawPanel(r, title, x, PY, w, PH);
      let y = PY + PANEL.headerHeight + SPACE.sm;
      for (const item of items) {
        if (this.itemRow(world, item, x, y, w, mouse) && clicked) action = { kind: 'BUY', itemId: item.id };
        y += PILL_H + PILL_GAP;
      }
    };
    column('RESOURCES', resources, LP_X, LP_W);
    if (CP_W > 0) column('WEAPONS', weapons, CP_X, CP_W);
    if (RP_W > 0 && RP_X + RP_W <= width) column('SYSTEMS', systems, RP_X, RP_W);

    const leave = drawFooterButton(r, '← Leave Store', mouse);
    if (clicked && inside(mouse, leave)) action = { kind: 'LEAVE' };
    return action;
  }

  /** Draws one item row. Returns true if the mouse is over an enabled BUY button. */
  private itemRow(world: IWorld, item: StoreItem, x: number, y: number, w: number, mouse: { x: number; y: number }): boolean {
    const r   = this.renderer;
    const ctx = r.getContext();
    const button: Rect = { x: x + w - PAD - 44, y: y + 2, w: 42, h: 20 };
    if (item.sold) {
      drawPill(r, item.label, x + PAD, y, button.x - SPACE.sm - x - PAD, 'muted');
      r.drawText('SOLD', button.x + button.w, y + PILL_H / 2 + baselineOffset('xs'), font('xs', 'bold'), COLOR.textDim, 'right');
      return false;
    }

    const block = purchaseBlock(world, item);
    const priceLabel = `${item.price}⚙`;
    const priceW = r.measureText(priceLabel, PRICE_FONT) + SPACE.sm * 2;
    const priceX = button.x - SPACE.xs - priceW;
    drawPill(r, item.label, x + PAD, y, priceX - SPACE.xs - x - PAD);
    UIRenderer.drawPill(ctx, priceX, y + 2, priceW, 20, block === 'SCRAP' ? CONTROL.danger.fill : COLOR.inset);
    r.drawText(priceLabel, priceX + SPACE.sm, y + PILL_H / 2 + baselineOffset('sm'), PRICE_FONT,
      block === 'SCRAP' ? COLOR.danger : COLOR.scrap, 'left');

    drawButton(r, block === 'NO_ROOM' ? 'FULL' : 'BUY', button, block === null ? CONTROL.confirm : CONTROL.disabled);
    return block === null && inside(mouse, button);
  }
}
