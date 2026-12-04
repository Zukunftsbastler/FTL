import { AssetLoader } from '../../utils/AssetLoader';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { BEACON, COLOR, CONTROL, SPACE, baselineOffset, font, withAlpha } from '../../engine/ui/Theme';
import { jumpableNodeIds, neighbours } from '../logic/StarMapGraph';
import { isNebulaBeacon, projectedFleetAdvance } from '../logic/StarMapNavigation';
import { findPlayerShip } from '../logic/ShipQueries';
import { systemLevel } from '../logic/SystemPower';
import { Settings } from '../resources/Settings';
import { UiAnchors } from '../resources/UiAnchors';
import { BackgroundGenerator } from '../world/BackgroundGenerator';
import { getPlanetNodeColor } from '../world/PlanetGenerator';
import { drawBeacon, drawFleetFront, drawShipMiniature } from '../art/ArtSprites';
import { hullSpecOf } from '../art/HullStyle';
import { FLEET_FRONT_W, type BeaconKind } from '../art/BeaconArt';
import { laneSide, strokeLane } from './Lanes';
import {
  PILL_H, drawButton, drawPill, drawResourceTabs, inside, pillWidth, resourceTabsWidth, type Rect, type ResourceItem,
} from './PanelWidgets';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { HazardType, StarMap, StarMapNode } from '../data/StarMap';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { RunState } from '../resources/RunState';

const NODE_RADIUS         = 18;
/** Drawn size of a beacon picture (its glow reaches past the click radius). */
const BEACON_DRAW = 52;
/** Lanes bow sideways by this share of their length. */
const LANE_BOW = 0.12;

const LABEL_FONT = font('sm', 'semibold');
const TAG_FONT   = font('xs', 'bold');

const REBEL_FILL = withAlpha(COLOR.danger, 0.16);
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
 * Ship Overview) it draws only the map, without its HUD.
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
    this.drawNebulaZones(map);
    this.drawRebelFleet(world, map, height);

    // Detect hovered jumpable node to render outgoing route preview & projected fleet advance.
    const hoveredNode = interactive
      ? (map.nodes.find((n) => jumpable.has(n.id) && (mouse.x - n.x) ** 2 + (mouse.y - n.y) ** 2 <= (NODE_RADIUS + 4) ** 2) ?? null)
      : null;

    this.drawEdges(map, jumpable, hoveredNode);
    if (hoveredNode !== null) this.drawFleetForecast(world, map, hoveredNode, height);

    const player = findPlayerShip(world);
    const hasScanners = player?.ship.augments.includes('long_ranged_scanners') ?? false;
    const sensorLvl   = player !== null ? (systemLevel(world, player.entity, 'SENSORS') ?? 1) : 1;
    const twoHopIds   = this.nodesWithinTwoHops(map, map.currentNodeId);
    for (const node of map.nodes) {
      this.drawNode(world, run, map, node, jumpable, hasScanners, sensorLvl, twoHopIds);
    }
    this.drawPlayerIcon(run, map);
    this.drawQuestMarkers(run, map);
    // Behind an overlay screen only the map itself is shown, not its HUD.
    if (!interactive) return null;
    this.drawSectorPanel(world, run, map, height);
    this.drawTitle(width);

    const shipButton = this.drawResourcePanel(world);
    if (clicked && inside(mouse, shipButton)) {
      this.input.consumeMouse(0);
      action = { kind: 'OPEN_SHIP' };
    }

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
    // Flat tint up to where the front picture starts; the picture continues it to the ragged edge.
    const zoneEnd = Math.max(0, x - FLEET_FRONT_W + 20);
    if (zoneEnd > 0) r.drawRect(0, 0, zoneEnd, height, REBEL_FILL, true);
    drawFleetFront(r, x, height, COLOR.danger);
    r.drawText('REBEL FLEET', Math.max(6, x - 30), height / 2, font('md', 'bold'), COLOR.danger, 'right');
    world.resource(UiAnchors)['fleet'] = { x: Math.max(0, x - 98), y: height / 2 - 22, w: 90, h: 28 };
  }

  /** Soft purple clouds marking Nebula / Ion Storm beacons across the sector (slows Rebel Fleet 50%). */
  private drawNebulaZones(map: StarMap): void {
    const ctx = this.renderer.getContext();
    ctx.save();
    for (const node of map.nodes) {
      if (!isNebulaBeacon(node)) continue;
      ctx.fillStyle = withAlpha(COLOR.nebula, 0.14);
      ctx.beginPath();
      ctx.arc(node.x, node.y, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = withAlpha(COLOR.nebula, 0.08);
      ctx.beginPath();
      ctx.arc(node.x + 12, node.y - 8, 86, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Dashed red forecast line showing where the Rebel Fleet will advance if jumping to `target`. */
  private drawFleetForecast(world: IWorld, map: StarMap, target: StarMapNode, height: number): void {
    const step  = projectedFleetAdvance(world.resource(Settings).difficulty, target);
    const nextX = map.rebelFleetX + step;
    if (nextX <= 0) return;
    const ctx = this.renderer.getContext();
    ctx.save();
    ctx.strokeStyle = withAlpha(isNebulaBeacon(target) ? COLOR.nebula : COLOR.danger, 0.8);
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(nextX, 0);
    ctx.lineTo(nextX, height);
    ctx.stroke();
    ctx.restore();
    const label = isNebulaBeacon(target) ? 'FLEET AFTER JUMP (50% NEBULA DELAY)' : 'FLEET AFTER JUMP';
    this.renderer.drawText(label, nextX + 8, height - 18, TAG_FONT, isNebulaBeacon(target) ? COLOR.nebula : COLOR.danger, 'left');
  }

  /** Set of beacon IDs within 1–2 jumps from `originId` (for partial Store/Scanner intel). */
  private nodesWithinTwoHops(map: StarMap, originId: number): Set<number> {
    const out = new Set<number>();
    for (const n1 of neighbours(map, originId)) {
      out.add(n1);
      for (const n2 of neighbours(map, n1)) out.add(n2);
    }
    return out;
  }

  /**
   * Lanes between beacons, bowed into gentle curves. Hovering a jumpable beacon previews all
   * of its outgoing lanes so players can plan multi-jump routes without blind dead-ends.
   */
  private drawEdges(map: StarMap, jumpable: Set<number>, hoveredNode: StarMapNode | null): void {
    const ctx = this.renderer.getContext();
    const vis = (id: number) => map.nodes[id].visibility;
    const known = (id: number): boolean => vis(id) === 'VISITED' || vis(id) === 'ADJACENT' || vis(id) === 'VISIBLE';
    for (const [a, b] of map.edges) {
      const hoverPreview = hoveredNode !== null && (a === hoveredNode.id || b === hoveredNode.id);
      if (!hoverPreview && !known(a) && !known(b)) continue;
      const active    = (a === map.currentNodeId && jumpable.has(b)) || (b === map.currentNodeId && jumpable.has(a));
      const travelled = vis(a) === 'VISITED' && vis(b) === 'VISITED';
      const unknown   = !known(a) || !known(b);
      const na = map.nodes[a], nb = map.nodes[b];
      const ends = { ax: na.x, ay: na.y, bx: nb.x, by: nb.y };
      strokeLane(ctx, ends, LANE_BOW, laneSide(a, b),
        hoverPreview && !active ? [{ color: withAlpha(COLOR.warning, 0.85), width: 2.2, dash: [5, 4] }]
        : active    ? [{ color: withAlpha(COLOR.accent, 0.22), width: 8 }, { color: COLOR.accent, width: 2 }]
        : travelled ? [{ color: withAlpha(COLOR.text, 0.55), width: 2 }]
        : [{ color: withAlpha(COLOR.border, unknown ? 0.6 : 0.9), width: 1.5, dash: unknown ? [4, 6] : [] }]);
    }
  }

  private drawNode(
    world: IWorld, run: Readonly<RunState>, map: StarMap, node: StarMapNode,
    jumpable: Set<number>, hasScanners: boolean, sensorLvl: number, twoHopIds: Set<number>,
  ): void {
    const r = this.renderer;
    const { x, y } = node;
    const inTwoHops = twoHopIds.has(node.id);
    if (node.visibility === 'HIDDEN') {
      // Uncharted beacon: still reveal astronomical Hazards, Store broadcasts (within 2 hops),
      // and Long-Ranged Scanner ship detections (within 2 hops) for informed route planning!
      const showStore  = inTwoHops && node.nodeType === 'STORE';
      const showHazard = node.hazard !== null;
      const showShip   = hasScanners && inTwoHops && node.nodeType === 'COMBAT';
      if (showStore) {
        drawBeacon(r, 'STORE', withAlpha(BEACON.store, 0.75), x, y, 34);
        r.drawText('[STORE]', x, y + 20, TAG_FONT, COLOR.positive, 'center');
      } else {
        r.drawCircle(x, y, showHazard || showShip ? 4 : 2.5,
          showHazard ? HAZARD_COLORS[node.hazard!] : showShip ? COLOR.enemy : withAlpha(COLOR.textMuted, 0.7), true);
        if (showHazard) r.drawText(`⚡ ${node.hazard!.replace('_', ' ')}`, x, y + 14, TAG_FONT, withAlpha(HAZARD_COLORS[node.hazard!], 0.8), 'center');
        else if (showShip) r.drawText('[SHIP]', x, y + 14, TAG_FONT, withAlpha(COLOR.enemy, 0.8), 'center');
      }
      return;
    }

    if (node.id === map.currentNodeId) {
      r.drawCircle(x, y, NODE_RADIUS + 7, COLOR.text, false, 2);
      world.resource(UiAnchors)['current_node'] = { x: x - NODE_RADIUS, y: y - NODE_RADIUS, w: NODE_RADIUS * 2, h: NODE_RADIUS * 2 };
    } else if (jumpable.has(node.id)) {
      r.drawCircle(x, y, NODE_RADIUS + 5, COLOR.accent, false, 1.5);
    }

    const below = y + NODE_RADIUS + 16;
    if (node.visibility === 'ADJACENT') {
      // Partial short-range intel: Stores, astronomical Hazards, and (with Sensors Lv 2+ or Scanners) Hostile ships!
      if (node.nodeType === 'STORE') {
        drawBeacon(r, 'STORE', BEACON.store, x, y, BEACON_DRAW);
        r.drawText('[STORE]', x, below, TAG_FONT, COLOR.positive, 'center');
        return;
      }
      drawBeacon(r, 'UNKNOWN', node.hazard !== null ? HAZARD_COLORS[node.hazard] : COLOR.textMuted, x, y, BEACON_DRAW);
      r.drawText('?', x, y + baselineOffset('sm'), LABEL_FONT, COLOR.text, 'center');
      const tags: Array<{ text: string; color: string }> = [];
      if ((hasScanners || sensorLvl >= 2) && node.nodeType === 'COMBAT') {
        tags.push({ text: '[SHIP DETECTED]', color: COLOR.enemy });
      }
      if (node.hazard !== null) {
        const suffix = isNebulaBeacon(node) ? ' (½ FLEET)' : '';
        tags.push({ text: `⚡ ${node.hazard.replace('_', ' ')}${suffix}`, color: HAZARD_COLORS[node.hazard] });
      }
      tags.forEach((t, i) => r.drawText(t.text, x, below + i * 13, TAG_FONT, t.color, 'center'));
      return;
    }

    // VISIBLE or VISITED: full information. Only START and EXIT carry a name, as in the
    // original; other beacons show what they hold (until visited).
    const look = beaconLook(run, node);
    drawBeacon(r, look.kind, look.color, x, y, BEACON_DRAW);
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

  /** The player's ship in miniature above the current beacon. */
  private drawPlayerIcon(run: Readonly<RunState>, map: StarMap): void {
    const node = map.nodes[map.currentNodeId];
    const tpl  = AssetLoader.getJSON<ShipTemplate[]>('ships')?.find((s) => s.id === run.playerShipTemplateId);
    if (node === undefined || tpl === undefined) return;
    drawShipMiniature(this.renderer, tpl.rooms, hullSpecOf(tpl.id, 'PLAYER'), node.x, node.y - NODE_RADIUS - 22, 70);
  }

  private drawQuestMarkers(run: Readonly<RunState>, map: StarMap): void {
    for (const quest of run.activeQuests) {
      const node = quest.nodeId === null ? undefined : map.nodes[quest.nodeId];
      if (node === undefined) continue;
      const distress = quest.markerType === 'DISTRESS';
      this.renderer.drawText(distress ? '⚠ DISTRESS' : '★ QUEST', node.x, node.y - NODE_RADIUS - 8,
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
  private drawResourcePanel(world: IWorld): Rect {
    const r     = this.renderer;
    const ship  = findPlayerShip(world)?.ship;
    const items: ResourceItem[] = ship === undefined ? [] : [
      ['FUEL', String(ship.fuel)], ['MISSILE', String(ship.missiles)], ['DRONE', String(ship.droneParts)], ['SCRAP', String(ship.scrap)],
    ];
    const panelW = resourceTabsWidth(r, items) + PANEL_PAD * 2;
    const panelH = PILL_H + PANEL_PAD * 2;
    world.resource(UiAnchors)['resources'] = { x: 0, y: 0, w: panelW, h: panelH };
    UIRenderer.drawSciFiPanel(r.getContext(), 0, 0, panelW, panelH, EDGE_PANEL);
    const pills = drawResourceTabs(r, items, PANEL_PAD, PANEL_PAD);

    const button: Rect = { x: 0, y: panelH + 6, w: 110, h: 34 };
    world.resource(UiAnchors)['ship_menu'] = button;
    const mouse = this.input.getMousePosition();
    drawButton(r, '⚙  SHIP', button, inside(mouse, button) ? CONTROL.hover : CONTROL.idle);

    const tip = pills.findIndex((p) => inside(mouse, p));
    if (tip !== -1) r.drawTooltip(mouse.x, mouse.y, RESOURCE_TIPS[tip]);
    else if (inside(mouse, button)) r.drawTooltip(mouse.x, mouse.y, 'View your ship\'s systems and weapons.');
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

/** Which beacon picture a known beacon shows, and in what colour. */
function beaconLook(run: Readonly<RunState>, node: StarMapNode): { kind: BeaconKind; color: string } {
  if (node.isExit) return { kind: 'EXIT', color: BEACON.exit };
  if (node.visibility === 'VISITED') return { kind: 'VISITED', color: COLOR.textDim };
  const quest = run.activeQuests.find((q) => q.nodeId === node.id);
  if (quest !== undefined) {
    return quest.markerType === 'DISTRESS'
      ? { kind: 'DISTRESS', color: BEACON.distress }
      : { kind: 'QUEST', color: COLOR.warning };
  }
  switch (node.nodeType) {
    case 'COMBAT':   return { kind: 'COMBAT', color: BEACON.combat };
    case 'STORE':    return { kind: 'STORE', color: BEACON.store };
    case 'DISTRESS': return { kind: 'DISTRESS', color: BEACON.distress };
    default:         return { kind: 'EVENT', color: run.planetTheme !== null ? getPlanetNodeColor(run.planetTheme) : BEACON.event };
  }
}
