import { AssetLoader } from '../../utils/AssetLoader';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { jumpableNodeIds } from '../logic/StarMapGraph';
import { findPlayerShip } from '../logic/ShipQueries';
import { UiAnchors } from '../resources/UiAnchors';
import { BackgroundGenerator } from '../world/BackgroundGenerator';
import { getPlanetNodeColor } from '../world/PlanetGenerator';
import { drawShipIcon } from '../world/ShipIconRenderer';
import { PILL_H, drawPill, inside, type Rect } from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { HazardType, StarMap, StarMapNode } from '../data/StarMap';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { RunState } from '../resources/RunState';

const NODE_RADIUS         = 18;
const NODE_HIDDEN_RADIUS  = 10;
const NODE_HIDDEN_FILL    = '#556677';
const NODE_HIDDEN_BORDER  = '#778899';
const NODE_CURRENT_RING   = '#ffffff';
const NODE_REACHABLE_RING = '#44aaff';
const NODE_VISITED_FILL   = '#1a2e3e';
const NODE_EVENT_FILL     = '#aaddff';
const NODE_COMBAT_FILL    = '#cc4433';
const NODE_STORE_FILL     = '#44cc77';
const NODE_DISTRESS_FILL  = '#ddaa22';
const NODE_EXIT_FILL      = '#ffdd44';
const NODE_SHADOW         = 'rgba(0,0,0,0.45)';

const EDGE_COLOR        = '#1c3a55';
const EDGE_ACTIVE_COLOR = '#3366aa';

const LABEL_FONT           = '11px monospace';
const LABEL_COLOR          = '#88aacc';
const ADJACENT_LABEL_COLOR = '#3a5060';
const EXIT_LABEL_COLOR     = '#ffee88';
const TAG_FONT             = '9px monospace';

const REBEL_FILL        = 'rgba(180,20,20,0.40)';
const REBEL_EDGE_COLOR  = '#cc2222';
const REBEL_LABEL_FONT  = '13px monospace';
const REBEL_LABEL_COLOR = '#ff4444';

const HAZARD_COLORS: Record<HazardType, string> = {
  ASTEROIDS:   '#cc8844',
  SOLAR_FLARE: '#ffaa22',
  ION_STORM:   '#44aaff',
  NEBULA:      '#9966cc',
};

const TYPE_TAG: Partial<Record<StarMapNode['nodeType'], { text: string; color: string }>> = {
  COMBAT:   { text: '[SHIP]',     color: '#ff6644' },
  STORE:    { text: '[STORE]',    color: '#44ff88' },
  DISTRESS: { text: '[DISTRESS]', color: '#ffdd44' },
};

const RESOURCE_TIPS = [
  'Fuel: Required for interstellar jumps.',
  'Missiles: Ammo consumed by missile and bomb weapons.',
  'Drone Parts: Required to deploy active drones.',
  'Scrap: Currency used in stores and for upgrades.',
];

const PANEL_PAD = 10;
const PILL_GAP  = 6;
const LIGHT_PANEL = { noLeftChamfer: true, lightBg: true, borderColor: '#ffffff', alpha: 0.93 };

/** Procedural background per sector map, generated on first draw. */
const backgrounds = new WeakMap<StarMap, HTMLCanvasElement>();

export type StarMapAction =
  | { readonly kind: 'JUMP'; readonly nodeId: number }
  | { readonly kind: 'WAIT' }
  | { readonly kind: 'OPEN_SHIP' };

/**
 * Beacon map of the current sector: fog of war, rebel fleet, quest markers, resources and
 * the SHIP button. Returns the clicked action; with `interactive` false (backdrop of Store and
 * Ship Overview) it only draws.
 */
export class StarMapScreen {
  private readonly renderer: IRenderer;
  private readonly input: IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(world: IWorld, run: Readonly<RunState>, interactive: boolean): StarMapAction | null {
    const map = run.starMap;
    if (map === null) return null;
    const r = this.renderer;
    const { width, height } = r.getCanvasSize();
    const mouse    = this.input.getMousePosition();
    const clicked  = interactive && this.input.isMouseJustPressed(0);
    const jumpable = jumpableNodeIds(map);
    let action: StarMapAction | null = null;

    r.drawCanvas(this.background(map, width, height), 0, 0);
    this.drawRebelFleet(world, map, height);
    this.drawEdges(map, jumpable);
    const hasScanners = findPlayerShip(world)?.ship.augments.includes('long_range_scanners') ?? false;
    for (const node of map.nodes) this.drawNode(world, run, map, node, jumpable, hasScanners);
    this.drawPlayerIcon(run, map);
    this.drawQuestMarkers(run, map);
    this.drawSectorPanel(world, run, map, height);

    const shipButton = this.drawResourcePanel(world, interactive);
    if (clicked && inside(mouse, shipButton)) {
      this.input.consumeMouse(0);
      action = { kind: 'OPEN_SHIP' };
    }
    if (!interactive) return action;

    const fuel = findPlayerShip(world)?.ship.fuel ?? 0;
    if (fuel <= 0) {
      const wait = this.drawOutOfFuelPanel(width);
      if (clicked && inside(mouse, wait)) {
        this.input.consumeMouse(0);
        action = { kind: 'WAIT' };
      }
    }

    if (clicked && action === null) {
      const node = map.nodes.find((n) => jumpable.has(n.id) && (mouse.x - n.x) ** 2 + (mouse.y - n.y) ** 2 <= NODE_RADIUS ** 2);
      if (node !== undefined) {
        this.input.consumeMouse(0);
        if (fuel > 0) action = { kind: 'JUMP', nodeId: node.id };
      }
    }
    return action;
  }

  private background(map: StarMap, width: number, height: number): HTMLCanvasElement {
    let canvas = backgrounds.get(map);
    if (canvas === undefined) {
      canvas = BackgroundGenerator.generate(
        map.sector?.type === 'NEBULA' ? 'NEBULA' : 'STANDARD', width, height, Math.floor(Math.random() * 99991),
      );
      backgrounds.set(map, canvas);
    }
    return canvas;
  }

  private drawRebelFleet(world: IWorld, map: StarMap, height: number): void {
    const x = map.rebelFleetX;
    if (x <= 0) return;
    const r = this.renderer;
    r.drawRect(0, 0, x, height, REBEL_FILL, true);
    r.drawLine(x, 0, x, height, REBEL_EDGE_COLOR, 2);
    r.drawText('⚠ REBEL FLEET', Math.max(6, x - 6), height / 2, REBEL_LABEL_FONT, REBEL_LABEL_COLOR, 'right');
    world.resource(UiAnchors)['fleet'] = { x: Math.max(0, x - 98), y: height / 2 - 22, w: 90, h: 28 };
  }

  /** Edges with at least one known (VISITED or ADJACENT) end; edges from here to a jump target are highlighted. */
  private drawEdges(map: StarMap, jumpable: Set<number>): void {
    const known = (id: number): boolean => map.nodes[id].visibility === 'VISITED' || map.nodes[id].visibility === 'ADJACENT';
    for (const [a, b] of map.edges) {
      if (!known(a) && !known(b)) continue;
      const active = (a === map.currentNodeId && jumpable.has(b)) || (b === map.currentNodeId && jumpable.has(a));
      const na = map.nodes[a];
      const nb = map.nodes[b];
      this.renderer.drawLine(na.x, na.y, nb.x, nb.y, active ? EDGE_ACTIVE_COLOR : EDGE_COLOR, active ? 2 : 1);
    }
  }

  private drawNode(
    world: IWorld, run: Readonly<RunState>, map: StarMap, node: StarMapNode, jumpable: Set<number>, hasScanners: boolean,
  ): void {
    const r = this.renderer;
    const { x, y } = node;
    if (node.visibility === 'HIDDEN') {
      r.drawPolygon(diamond(x, y, NODE_HIDDEN_RADIUS), NODE_HIDDEN_FILL, true);
      r.drawPolygon(diamond(x, y, NODE_HIDDEN_RADIUS), NODE_HIDDEN_BORDER, false, 1);
      return;
    }

    if (node.id === map.currentNodeId) {
      r.drawPolygon(diamond(x, y, NODE_RADIUS + 6), NODE_CURRENT_RING, false, 2);
      world.resource(UiAnchors)['current_node'] = { x: x - NODE_RADIUS, y: y - NODE_RADIUS, w: NODE_RADIUS * 2, h: NODE_RADIUS * 2 };
    } else if (jumpable.has(node.id)) {
      r.drawPolygon(diamond(x, y, NODE_RADIUS + 4), NODE_REACHABLE_RING, false, 1);
    }

    const below = y + NODE_RADIUS + 16;
    if (node.visibility === 'ADJACENT') {
      // Unknown contents.
      this.drawDiamond(x, y, '#554400');
      r.drawText('???', x, y + 5, LABEL_FONT, ADJACENT_LABEL_COLOR, 'center');
      // Long-range scanners leak ships and hazards of neighbouring beacons.
      if (hasScanners && node.nodeType === 'COMBAT') {
        r.drawText('[SHIP DETECTED]', x, below, TAG_FONT, '#ff6644', 'center');
      } else if (hasScanners && node.hazard !== null) {
        r.drawText('[HAZARD]', x, below, TAG_FONT, HAZARD_COLORS[node.hazard], 'center');
      }
      return;
    }

    // VISIBLE or VISITED: full information.
    this.drawDiamond(x, y, nodeFill(run, node));
    r.drawText(node.label, x, below, LABEL_FONT, node.isExit ? EXIT_LABEL_COLOR : LABEL_COLOR, 'center');
    if (node.visibility === 'VISITED') return;
    const tag = node.isExit ? undefined : TYPE_TAG[node.nodeType];
    if (tag !== undefined) r.drawText(tag.text, x, below + 11, TAG_FONT, tag.color, 'center');
    if (node.hazard !== null) {
      r.drawText(`⚡${node.hazard}`, x, y + NODE_RADIUS + (node.isExit ? 26 : 37), TAG_FONT, HAZARD_COLORS[node.hazard], 'center');
    }
  }

  /** Drop shadow, filled diamond, white border. */
  private drawDiamond(x: number, y: number, fill: string): void {
    this.renderer.drawPolygon(diamond(x + 3, y + 4, NODE_RADIUS), NODE_SHADOW, true);
    this.renderer.drawPolygon(diamond(x, y, NODE_RADIUS), fill, true);
    this.renderer.drawPolygon(diamond(x, y, NODE_RADIUS), '#ffffff', false, 1.5);
  }

  private drawPlayerIcon(run: Readonly<RunState>, map: StarMap): void {
    const node = map.nodes[map.currentNodeId];
    const tpl  = AssetLoader.getJSON<ShipTemplate[]>('ships')?.find((s) => s.id === run.playerShipTemplateId);
    if (node === undefined || tpl === undefined) return;
    drawShipIcon(this.renderer.getContext(), tpl, node.x, node.y - NODE_RADIUS - 20, 0.08, '#00ffcc');
  }

  private drawQuestMarkers(run: Readonly<RunState>, map: StarMap): void {
    for (const quest of run.activeQuests) {
      const node = quest.nodeId === null ? undefined : map.nodes[quest.nodeId];
      if (node === undefined) continue;
      const distress = quest.markerType === 'DISTRESS';
      this.renderer.drawText(distress ? '⚠ DISTRESS' : '★ QUEST', node.x, node.y - NODE_RADIUS - 6,
        'bold 10px monospace', distress ? '#ff4444' : '#ffee00', 'center');
    }
  }

  /** Bottom-left: sector number and name. */
  private drawSectorPanel(world: IWorld, run: Readonly<RunState>, map: StarMap, height: number): void {
    const labels = [`SECTOR  ${run.sectorNumber}`, map.sector?.name.toUpperCase() ?? '— UNKNOWN —'];
    const panelH = PILL_H + PANEL_PAD * 2;
    const panelY = height - panelH - 10;
    const panelW = this.pillRowWidth(labels) + PANEL_PAD * 2;
    world.resource(UiAnchors)['sector_info'] = { x: 0, y: panelY, w: panelW, h: panelH };
    UIRenderer.drawSciFiPanel(this.renderer.getContext(), 0, panelY, panelW, panelH, LIGHT_PANEL);
    this.drawPillRow(labels, PANEL_PAD, panelY + PANEL_PAD);
  }

  /** Top-left: fuel, missiles, drone parts, scrap (with hover tips) and the SHIP button below. Returns the button. */
  private drawResourcePanel(world: IWorld, interactive: boolean): Rect {
    const r     = this.renderer;
    const ship  = findPlayerShip(world)?.ship;
    const labels = ship === undefined ? [] : [
      `FUEL  ${ship.fuel}`, `MSL  ${ship.missiles}`, `DRONES  ${ship.droneParts}`, `SCRAP  ${ship.scrap}`,
    ];
    const panelW = this.pillRowWidth(labels) + PANEL_PAD * 2;
    const panelH = PILL_H + PANEL_PAD * 2;
    world.resource(UiAnchors)['resources'] = { x: 0, y: 0, w: panelW, h: panelH };
    UIRenderer.drawSciFiPanel(r.getContext(), 0, 0, panelW, panelH, LIGHT_PANEL);
    const pills = this.drawPillRow(labels, PANEL_PAD, PANEL_PAD);

    const button: Rect = { x: 0, y: panelH + 6, w: 110, h: 34 };
    world.resource(UiAnchors)['ship_menu'] = button;
    UIRenderer.drawSciFiPanel(r.getContext(), button.x, button.y, button.w, button.h, { ...LIGHT_PANEL, alpha: 0.95 });
    r.drawText('⚙  SHIP', button.x + button.w / 2, button.y + button.h / 2 + 6, 'bold 12px monospace', '#001830', 'center');

    if (interactive) {
      const mouse = this.input.getMousePosition();
      const tip = pills.findIndex((p) => inside(mouse, p));
      if (tip !== -1) r.drawTooltip(mouse.x, mouse.y, RESOURCE_TIPS[tip]);
      else if (inside(mouse, button)) r.drawTooltip(mouse.x, mouse.y, 'View your ship\'s systems and weapons.');
    }
    return button;
  }

  /** Out of fuel: jumps are blocked; WAIT is the only way on. Returns the WAIT button. */
  private drawOutOfFuelPanel(width: number): Rect {
    const r  = this.renderer;
    const PW = 500, PH = 118, PY = 16;
    const PX = Math.round(width / 2 - PW / 2);
    UIRenderer.drawSciFiPanel(r.getContext(), PX, PY, PW, PH, { borderColor: '#ff4444', alpha: 0.95 });
    r.drawText('OUT OF FUEL', width / 2, PY + 28, 'bold 16px monospace', '#ff5555', 'center');
    r.drawText('Jumps cost 1 fuel. Wait for a passing ship — the rebels close in.',
      width / 2, PY + 50, '11px monospace', '#ccd6e0', 'center');
    const button: Rect = { x: Math.round(width / 2 - 80), y: PY + PH - 36 - 14, w: 160, h: 36 };
    UIRenderer.drawBeveledButton(r.getContext(), button.x, button.y, button.w, button.h, 'WAIT', inside(this.input.getMousePosition(), button));
    return button;
  }

  private pillRowWidth(labels: string[]): number {
    const ctx = this.renderer.getContext();
    ctx.font = '12px monospace';
    return labels.reduce((sum, l) => sum + ctx.measureText(l).width + 18, 0) + Math.max(0, labels.length - 1) * PILL_GAP;
  }

  /** Draws pills left to right; returns their rectangles. */
  private drawPillRow(labels: string[], x: number, y: number): Rect[] {
    const rects: Rect[] = [];
    for (const label of labels) {
      const w = drawPill(this.renderer, label, x, y);
      rects.push({ x, y, w, h: PILL_H });
      x += w + PILL_GAP;
    }
    return rects;
  }
}

function nodeFill(run: Readonly<RunState>, node: StarMapNode): string {
  if (node.isExit) return NODE_EXIT_FILL;
  if (node.visibility === 'VISITED') return NODE_VISITED_FILL;
  switch (node.nodeType) {
    case 'COMBAT':   return NODE_COMBAT_FILL;
    case 'STORE':    return NODE_STORE_FILL;
    case 'DISTRESS': return NODE_DISTRESS_FILL;
    default:         return run.planetTheme !== null ? getPlanetNodeColor(run.planetTheme) : NODE_EVENT_FILL;
  }
}

/** Vertices of a diamond (square rotated 45°) around (cx, cy). */
function diamond(cx: number, cy: number, r: number): { x: number; y: number }[] {
  return [{ x: cx, y: cy - r }, { x: cx + r, y: cy }, { x: cx, y: cy + r }, { x: cx - r, y: cy }];
}
