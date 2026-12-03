import { purchaseBlock } from '../logic/StorePurchase';
import { findPlayerShip } from '../logic/ShipQueries';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import {
  BUTTON_DISABLED, PILL_GAP, PILL_H, TITLE_F,
  drawButton, drawFooterButton, drawPanel, drawPill, drawPillsRightAligned, inside,
  type Rect,
} from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { StoreInventory, StoreItem } from '../data/StoreInventory';

const PAD = 12;
const BUY_STYLE = { bg: '#0a100a', border: '#44aa44', text: '#66cc66' };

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

    r.drawText('STORE', width / 2, 26, TITLE_F, '#ffffff', 'center');
    drawPillsRightAligned(r, [
      `SCRAP  ${ship.scrap}`, `FUEL  ${ship.fuel}`,
      `MSL  ${ship.missiles}`, `HULL  ${Math.ceil(ship.currentHull)}/${ship.maxHull}`,
    ], width - 10, 6);

    const PY = 42;
    const PH = height - PY - 58;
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
      let y = PY + 32;
      for (const item of items) {
        if (this.itemRow(world, item, x, y, w, mouse) && clicked) action = { kind: 'BUY', itemId: item.id };
        y += PILL_H + PILL_GAP;
      }
    };
    column('RESOURCES', resources, LP_X, LP_W);
    if (CP_W > 0) column('WEAPONS', weapons, CP_X, CP_W);
    if (RP_W > 0 && RP_X + RP_W <= width) column('SYSTEMS', systems, RP_X, RP_W);

    const leave = drawFooterButton(r, '← Leave Store');
    if (clicked && inside(mouse, leave)) action = { kind: 'LEAVE' };
    return action;
  }

  /** Draws one item row. Returns true if the mouse is over an enabled BUY button. */
  private itemRow(world: IWorld, item: StoreItem, x: number, y: number, w: number, mouse: { x: number; y: number }): boolean {
    const r   = this.renderer;
    const ctx = r.getContext();
    drawPill(r, item.label, x, y, w - 66 - PAD, item.sold ? '#aaaaaa' : '#00ccdd');
    if (item.sold) {
      r.drawText('SOLD', x + w - PAD - 40, y + PILL_H / 2 + 5, '10px monospace', '#888888', 'left');
      return false;
    }

    const block = purchaseBlock(world, item);
    const priceLabel = `${item.price}⚙`;
    ctx.font = '11px monospace';
    const priceW = ctx.measureText(priceLabel).width + 10;
    const priceX = x + w - PAD - priceW - 48;
    UIRenderer.drawPill(ctx, priceX, y + 3, priceW, 18, block === 'SCRAP' ? '#aa3333' : '#00bbaa');
    ctx.font = '11px monospace'; ctx.fillStyle = '#001820'; ctx.textAlign = 'left';
    ctx.fillText(priceLabel, priceX + 5, y + 15);

    const button: Rect = { x: x + w - PAD - 44, y: y + 2, w: 42, h: 20 };
    drawButton(r, block === 'NO_ROOM' ? 'FULL' : 'BUY', button, block === null ? BUY_STYLE : BUTTON_DISABLED);
    return block === null && inside(mouse, button);
  }
}
