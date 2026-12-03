import { AssetLoader } from '../../utils/AssetLoader';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { BEACON, COLOR, CONTROL, SPACE, baselineOffset, font, withAlpha } from '../../engine/ui/Theme';
import { jumpableNodeIds } from '../logic/StarMapGraph';
import { findPlayerShip } from '../logic/ShipQueries';
import { UiAnchors } from '../resources/UiAnchors';
import { BackgroundGenerator } from '../world/BackgroundGenerator';
import { getPlanetNodeColor } from '../world/PlanetGenerator';
import { drawShipIcon } from '../world/ShipIconRenderer';
import { PILL_H, drawButton, drawPill, inside, pillWidth, type Rect } from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { HazardType, StarMap, StarMapNode } from '../data/StarMap';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { RunState } from '../resources/RunState';

const NODE_RADIUS         = 18;
const NODE_HIDDEN_RADIUS  = 10;

const LABEL_FONT = font('sm', 'semibold');
const TAG_FONT   = font('xs', 'bold');

const REBEL_FILL = withAlpha(COLOR.danger, 0.3);
/** Darkens the sector background so beacons, edges and labels stand out against it. */
const BACKGROUND_DIM = withAlpha(COLOR.backdrop, 0.55);
/** Title panel at the top centre. */
const TITLE_H    = 58;
const TITLE_HINT = 'Click a connected beacon to jump (costs 1 fuel)';

const HAZARD_COLORS: Record<HazardType, string> = {
  ASTEROIDS:   COLOR.textMuted,
  SOLAR_FLARE: COLOR.warning,
  ION_STORM:   COLOR.ion,
  NEBULA:      COLOR.nebula,
};

const TYPE_TAG: Partial<Record<StarMapNode['nodeType'], { text: string; color: string }>> = {
  COMBAT:   { text: '[SHIP]',     color: COLOR.enemy },
  STORE:    { text: '[STORE]',    color: COLOR.positive },
  DISTRESS: { text: '[DISTRESS]', color: COLOR.warning },
};

const RESOURCE_TIPS = [
  'Fuel: Required for interstellar jumps.',
  'Missiles: Ammo consumed by missile and bomb weapons.',
  'Drone Parts: Required to deploy active drones.',
  'Scrap: Currency used in stores and for upgrades.',
];

const PANEL_PAD = SPACE.sm + 2;
const PILL_GAP  = SPACE.xs + 2;
const EDGE_PANEL = { noLeftChamfer: true };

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
    r.drawRect(0, 0, width, height, BACKGROUND_DIM, true);
    this.drawRebelFleet(world, map, height);
    this.drawEdges(map, jumpable);
    const hasScanners = findPlayerShip(world)?.ship.augments.includes('long_range_scanners') ?? false;
    for (const node of map.nodes) this.drawNode(world, run, map, node, jumpable, hasScanners);
    this.drawPlayerIcon(run, map);
    this.drawQuestMarkers(run, map);
    this.drawSectorPanel(world, run, map, height);
    this.drawTitle(width);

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
    r.drawLine(x, 0, x, height, COLOR.danger, 2);
    r.drawText('⚠ REBEL FLEET', Math.max(6, x - 6), height / 2, font('md', 'bold'), COLOR.danger, 'right');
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
      this.renderer.drawLine(na.x, na.y, nb.x, nb.y, active ? COLOR.accent : COLOR.border, active ? 2 : 1);
    }
  }

  private drawNode(
    world: IWorld, run: Readonly<RunState>, map: StarMap, node: StarMapNode, jumpable: Set<number>, hasScanners: boolean,
  ): void {
    const r = this.renderer;
    const { x, y } = node;
    if (node.visibility === 'HIDDEN') {
      r.drawPolygon(diamond(x, y, NODE_HIDDEN_RADIUS), COLOR.textDim, true);
      r.drawPolygon(diamond(x, y, NODE_HIDDEN_RADIUS), COLOR.textMuted, false, 1);
      return;
    }

    if (node.id === map.currentNodeId) {
      r.drawPolygon(diamond(x, y, NODE_RADIUS + 6), COLOR.text, false, 2);
      world.resource(UiAnchors)['current_node'] = { x: x - NODE_RADIUS, y: y - NODE_RADIUS, w: NODE_RADIUS * 2, h: NODE_RADIUS * 2 };
    } else if (jumpable.has(node.id)) {
      r.drawPolygon(diamond(x, y, NODE_RADIUS + 4), COLOR.accent, false, 1.5);
    }

    const below = y + NODE_RADIUS + 16;
    if (node.visibility === 'ADJACENT') {
      // Unknown contents.
      this.drawDiamond(x, y, BEACON.unknown);
      r.drawText('???', x, y + baselineOffset('sm'), LABEL_FONT, COLOR.textMuted, 'center');
      // Long-range scanners leak ships and hazards of neighbouring beacons.
      if (hasScanners && node.nodeType === 'COMBAT') {
        r.drawText('[SHIP DETECTED]', x, below, TAG_FONT, COLOR.enemy, 'center');
      } else if (hasScanners && node.hazard !== null) {
        r.drawText('[HAZARD]', x, below, TAG_FONT, HAZARD_COLORS[node.hazard], 'center');
      }
      return;
    }

    // VISIBLE or VISITED: full information. Only START and EXIT carry a name, as in the
    // original; other beacons show what they hold (until visited).
    this.drawDiamond(x, y, nodeFill(run, node));
    const lines: Array<{ text: string; font: string; color: string }> = [];
    const named = node.id === 0 || node.isExit;
    if (named) lines.push({ text: node.label, font: LABEL_FONT, color: node.isExit ? COLOR.warning : COLOR.text });
    if (node.visibility !== 'VISITED') {
      const tag = node.isExit ? undefined : TYPE_TAG[node.nodeType];
      if (tag !== undefined) lines.push({ text: tag.text, font: TAG_FONT, color: tag.color });
      if (node.hazard !== null) lines.push({ text: `⚡ ${node.hazard.replace('_', ' ')}`, font: TAG_FONT, color: HAZARD_COLORS[node.hazard] });
    }
    lines.forEach((line, i) => r.drawText(line.text, x, below + i * 13, line.font, line.color, 'center'));
  }

  /** Drop shadow, filled diamond, white border. */
  private drawDiamond(x: number, y: number, fill: string): void {
    this.renderer.drawPolygon(diamond(x + 3, y + 4, NODE_RADIUS), COLOR.scrim, true);
    this.renderer.drawPolygon(diamond(x, y, NODE_RADIUS), fill, true);
    this.renderer.drawPolygon(diamond(x, y, NODE_RADIUS), COLOR.text, false, 1.5);
  }

  private drawPlayerIcon(run: Readonly<RunState>, map: StarMap): void {
    const node = map.nodes[map.currentNodeId];
    const tpl  = AssetLoader.getJSON<ShipTemplate[]>('ships')?.find((s) => s.id === run.playerShipTemplateId);
    if (node === undefined || tpl === undefined) return;
    drawShipIcon(this.renderer.getContext(), tpl, node.x, node.y - NODE_RADIUS - 20, 0.08, COLOR.accent);
  }

  private drawQuestMarkers(run: Readonly<RunState>, map: StarMap): void {
    for (const quest of run.activeQuests) {
      const node = quest.nodeId === null ? undefined : map.nodes[quest.nodeId];
      if (node === undefined) continue;
      const distress = quest.markerType === 'DISTRESS';
      this.renderer.drawText(distress ? '⚠ DISTRESS' : '★ QUEST', node.x, node.y - NODE_RADIUS - 6,
        font('xs', 'bold'), distress ? COLOR.danger : COLOR.warning, 'center');
    }
  }

  /** Bottom-left: sector number and name. */
  private drawSectorPanel(world: IWorld, run: Readonly<RunState>, map: StarMap, height: number): void {
    const labels = [`SECTOR  ${run.sectorNumber}`, map.sector?.name.toUpperCase() ?? '— UNKNOWN —'];
    const panelH = PILL_H + PANEL_PAD * 2;
    const panelY = height - panelH - 10;
    const panelW = this.pillRowWidth(labels) + PANEL_PAD * 2;
    world.resource(UiAnchors)['sector_info'] = { x: 0, y: panelY, w: panelW, h: panelH };
    UIRenderer.drawSciFiPanel(this.renderer.getContext(), 0, panelY, panelW, panelH, EDGE_PANEL);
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
    UIRenderer.drawSciFiPanel(r.getContext(), 0, 0, panelW, panelH, EDGE_PANEL);
    const pills = this.drawPillRow(labels, PANEL_PAD, PANEL_PAD);

    const button: Rect = { x: 0, y: panelH + 6, w: 110, h: 34 };
    world.resource(UiAnchors)['ship_menu'] = button;
    const mouse = this.input.getMousePosition();
    drawButton(r, '⚙  SHIP', button, interactive && inside(mouse, button) ? CONTROL.hover : CONTROL.idle);

    if (interactive) {
      const tip = pills.findIndex((p) => inside(mouse, p));
      if (tip !== -1) r.drawTooltip(mouse.x, mouse.y, RESOURCE_TIPS[tip]);
      else if (inside(mouse, button)) r.drawTooltip(mouse.x, mouse.y, 'View your ship\'s systems and weapons.');
    }
    return button;
  }

  /** Top centre: screen title and how to jump. */
  private drawTitle(width: number): void {
    const r = this.renderer;
    const w = Math.max(r.measureText('STAR MAP', font('lg', 'bold')), r.measureText(TITLE_HINT, font('xs'))) + SPACE.xl * 2;
    const x = Math.round(width / 2 - w / 2);
    UIRenderer.drawSciFiPanel(r.getContext(), x, 0, w, TITLE_H, { chamfer: 8 });
    r.drawText('STAR MAP', width / 2, 27, font('lg', 'bold'), COLOR.text, 'center');
    r.drawText(TITLE_HINT, width / 2, 46, font('xs'), COLOR.textMuted, 'center');
  }

  /** Out of fuel: jumps are blocked; WAIT is the only way on. Returns the WAIT button. */
  private drawOutOfFuelPanel(width: number): Rect {
    const r  = this.renderer;
    const PW = 500, PH = 118, PY = TITLE_H + SPACE.sm;
    const PX = Math.round(width / 2 - PW / 2);
    UIRenderer.drawSciFiPanel(r.getContext(), PX, PY, PW, PH, { borderColor: COLOR.danger });
    r.drawText('OUT OF FUEL', width / 2, PY + 30, font('lg', 'bold'), COLOR.danger, 'center');
    r.drawText('Jumps cost 1 fuel. Wait for a passing ship — the rebels close in.',
      width / 2, PY + 54, font('sm'), COLOR.text, 'center');
    const button: Rect = { x: Math.round(width / 2 - 80), y: PY + PH - 36 - 14, w: 160, h: 36 };
    UIRenderer.drawBeveledButton(r.getContext(), button.x, button.y, button.w, button.h, 'WAIT', inside(this.input.getMousePosition(), button));
    return button;
  }

  private pillRowWidth(labels: string[]): number {
    return labels.reduce((sum, l) => sum + pillWidth(this.renderer, l), 0) + Math.max(0, labels.length - 1) * PILL_GAP;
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
  if (node.isExit) return BEACON.exit;
  if (node.visibility === 'VISITED') return BEACON.visited;
  switch (node.nodeType) {
    case 'COMBAT':   return BEACON.combat;
    case 'STORE':    return BEACON.store;
    case 'DISTRESS': return BEACON.distress;
    default:         return run.planetTheme !== null ? getPlanetNodeColor(run.planetTheme) : BEACON.event;
  }
}

/** Vertices of a diamond (square rotated 45°) around (cx, cy). */
function diamond(cx: number, cy: number, r: number): { x: number; y: number }[] {
  return [{ x: cx, y: cy - r }, { x: cx + r, y: cy }, { x: cx, y: cy + r }, { x: cx - r, y: cy }];
}
