import { AssetLoader } from '../../utils/AssetLoader';
import { UIRenderer } from '../../engine/ui/UIRenderer';
import { BEACON, COLOR, CONTROL, SPACE, baselineOffset, font, withAlpha } from '../../engine/ui/Theme';
import { distanceToExit, jumpableNodeIds, neighbours, shortestPathToExit } from '../logic/StarMapGraph';
import { fleetAdvanceMultiplier, isNebulaBeacon, projectedFleetAdvance, REBEL_ADVANCE } from '../logic/StarMapNavigation';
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

const NODE_RADIUS = 18;
/** Drawn size of a beacon picture (its glow reaches past the click radius). */
const BEACON_DRAW = 52;
/** Lanes bow sideways by this share of their length. */
const LANE_BOW = 0.11;

const LABEL_FONT = font('sm', 'semibold');
const TAG_FONT   = font('xs', 'bold');

const REBEL_FILL = withAlpha(COLOR.danger, 0.16);
/** Darkens the sector background so beacons, edges and labels stand out against it. */
const BACKGROUND_DIM = withAlpha(COLOR.backdrop, 0.52);
/** Title panel at the top centre. */
const TITLE_H    = 58;
const TITLE_HINT = 'Hover any beacon to preview routes · Click a glowing beacon to jump (-1 Fuel)';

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
  'Hull Integrity: Repair at Stores (green [STORE] beacons).',
  'Fuel: Required for interstellar jumps (1 per jump).',
  'Missiles: Ammo consumed by missile weapons.',
  'Drone Parts: Required to deploy drones or trigger Hacking.',
  'Scrap: Currency used in stores and for ship upgrades.',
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
 * Beacon map of the current sector: full star-chart lane network, partial intel, store
 * transponders, hover route-to-EXIT preview, rebel fleet forecast, hull/resource bar and
 * route margin HUD.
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

    // Detect hovered beacon (ANY beacon on the map!) so players can inspect full routes & distances.
    const hoveredNode = interactive
      ? (map.nodes.find((n) => (mouse.x - n.x) ** 2 + (mouse.y - n.y) ** 2 <= (NODE_RADIUS + 6) ** 2) ?? null)
      : null;

    const hoverPath = hoveredNode !== null ? shortestPathToExit(map, hoveredNode.id) : [];
    this.drawEdges(map, jumpable, hoveredNode, hoverPath);
    if (hoveredNode !== null && jumpable.has(hoveredNode.id)) {
      this.drawFleetForecast(world, map, hoveredNode, height);
    }

    const player = findPlayerShip(world);
    const hasScanners = player?.ship.augments.includes('long_ranged_scanners') ?? false;
    const sensorLvl   = player !== null ? (systemLevel(world, player.entity, 'SENSORS') ?? 1) : 1;
    const twoHopIds   = this.nodesWithinTwoHops(map, map.currentNodeId);
    for (const node of map.nodes) {
      this.drawNode(world, run, map, node, jumpable, hoveredNode, hasScanners, sensorLvl, twoHopIds);
    }
    this.drawPlayerIcon(run, map);
    this.drawQuestMarkers(run, map);
    // Behind an overlay screen only the map itself is shown, not its HUD.
    if (!interactive) return null;

    this.drawSectorPanel(world, run, map, height);
    this.drawLegendPanel(width, height);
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

    if (hoveredNode !== null) {
      this.drawBeaconTooltip(world, map, hoveredNode, jumpable.has(hoveredNode.id), hasScanners, sensorLvl, twoHopIds, mouse);
    }

    if (clicked && action === null) {
      const node = map.nodes.find((n) => jumpable.has(n.id) && (mouse.x - n.x) ** 2 + (mouse.y - n.y) ** 2 <= (NODE_RADIUS + 4) ** 2);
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
    const zoneEnd = Math.max(0, x - FLEET_FRONT_W + 20);
    if (zoneEnd > 0) r.drawRect(0, 0, zoneEnd, height, REBEL_FILL, true);
    drawFleetFront(r, x, height, COLOR.danger);
    r.drawText('REBEL FLEET', Math.max(6, x - 30), height / 2, font('md', 'bold'), COLOR.danger, 'right');
    world.resource(UiAnchors)['fleet'] = { x: Math.max(0, x - 98), y: height / 2 - 22, w: 90, h: 28 };
  }

  /** Soft purple clouds marking Nebula / Ion Storm beacons across the sector (slows Rebel Fleet 50%). */
  private drawNebulaZones(map: StarMap): void {
    const ctx = this.renderer.getContext();
    const nebNodes = map.nodes.filter((n) => isNebulaBeacon(n));
    if (nebNodes.length === 0) return;
    ctx.save();
    for (const node of nebNodes) {
      ctx.fillStyle = withAlpha(COLOR.nebula, 0.16);
      ctx.beginPath();
      ctx.arc(node.x, node.y, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = withAlpha(COLOR.nebula, 0.08);
      ctx.beginPath();
      ctx.arc(node.x + 10, node.y - 8, 90, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha(COLOR.nebula, 0.22);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(node.x, node.y, 66, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // Subtle cluster watermark above the topmost nebula beacon
    const topNeb = [...nebNodes].sort((a, b) => a.y - b.y)[0];
    this.renderer.drawText('NEBULA ZONE · ½ FLEET SPEED', topNeb.x, Math.max(TITLE_H + 18, topNeb.y - 48),
      TAG_FONT, withAlpha(COLOR.nebula, 0.78), 'center');
  }

  /** Dashed forecast line showing where the Rebel Fleet will advance if jumping to `target`. */
  private drawFleetForecast(world: IWorld, map: StarMap, target: StarMapNode, height: number): void {
    const step  = projectedFleetAdvance(world.resource(Settings).difficulty, target);
    const nextX = map.rebelFleetX + step;
    if (nextX <= 0) return;
    const ctx = this.renderer.getContext();
    const isNeb = isNebulaBeacon(target);
    const col = isNeb ? COLOR.nebula : COLOR.danger;
    ctx.save();
    ctx.strokeStyle = withAlpha(col, 0.85);
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(nextX, TITLE_H + 4);
    ctx.lineTo(nextX, height - 60);
    ctx.stroke();
    ctx.restore();
    const label = isNeb ? 'FLEET AFTER JUMP (50% NEBULA DELAY)' : 'FLEET AFTER JUMP';
    this.renderer.drawText(label, nextX + 8, height - 68, TAG_FONT, col, 'left');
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
   * Draws the complete jump-lane network across the sector so players can see upper, middle,
   * and lower routes at all times — with glowing cyan next-hops and gold hover route-to-EXIT preview.
   */
  private drawEdges(
    map: StarMap,
    jumpable: Set<number>,
    hoveredNode: StarMapNode | null,
    hoverPath: readonly number[],
  ): void {
    const ctx = this.renderer.getContext();
    const vis = (id: number) => map.nodes[id].visibility;
    const known = (id: number): boolean => vis(id) === 'VISITED' || vis(id) === 'ADJACENT' || vis(id) === 'VISIBLE';
    const pathEdges = new Set<string>();
    for (let i = 0; i < hoverPath.length - 1; i++) {
      const a = hoverPath[i], b = hoverPath[i + 1];
      pathEdges.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
    }

    for (const [a, b] of map.edges) {
      const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
      const onExitPreview = pathEdges.has(key);
      const hoverAdj  = hoveredNode !== null && (a === hoveredNode.id || b === hoveredNode.id);
      const active    = (a === map.currentNodeId && jumpable.has(b)) || (b === map.currentNodeId && jumpable.has(a));
      const travelled = vis(a) === 'VISITED' && vis(b) === 'VISITED';
      const bothKnown = known(a) && known(b);
      const oneKnown  = known(a) || known(b);
      const na = map.nodes[a], nb = map.nodes[b];
      const ends = { ax: na.x, ay: na.y, bx: nb.x, by: nb.y };

      const strokes = active
        ? [{ color: withAlpha(COLOR.accent, 0.24), width: 9 }, { color: COLOR.accent, width: 2.2 }]
        : onExitPreview
          ? [{ color: withAlpha(COLOR.warning, 0.22), width: 7 }, { color: withAlpha(COLOR.warning, 0.92), width: 2.2, dash: [6, 4] }]
        : hoverAdj
          ? [{ color: withAlpha(COLOR.warning, 0.65), width: 1.8, dash: [4, 4] }]
        : travelled
          ? [{ color: withAlpha(COLOR.text, 0.62), width: 2.4 }]
        : bothKnown
          ? [{ color: withAlpha(COLOR.border, 0.9), width: 1.6 }]
        : oneKnown
          ? [{ color: withAlpha(COLOR.border, 0.58), width: 1.4, dash: [4, 5] }]
        : [{ color: withAlpha(COLOR.border, 0.34), width: 1.2, dash: [3, 6] }];

      strokeLane(ctx, ends, LANE_BOW, laneSide(a, b), strokes);
    }
  }

  private drawNode(
    world: IWorld, run: Readonly<RunState>, map: StarMap, node: StarMapNode,
    jumpable: Set<number>, hoveredNode: StarMapNode | null,
    hasScanners: boolean, sensorLvl: number, twoHopIds: Set<number>,
  ): void {
    const r = this.renderer;
    const { x, y } = node;
    const inTwoHops = twoHopIds.has(node.id);
    const isHovered = hoveredNode?.id === node.id;
    const fleetOverrun = node.x <= map.rebelFleetX && node.visibility !== 'VISITED' && !node.isExit;

    if (isHovered) {
      r.drawCircle(x, y, NODE_RADIUS + 9, withAlpha(COLOR.warning, 0.85), false, 2);
    }

    if (node.visibility === 'HIDDEN') {
      // Commercial Store transponders broadcast softly across the whole sector so players can always
      // route to a shop; Hazards are astronomically visible; Scanners reveal ships within 2 hops.
      const showStore  = node.nodeType === 'STORE';
      const showHazard = node.hazard !== null;
      const showShip   = hasScanners && inTwoHops && node.nodeType === 'COMBAT';
      if (showStore) {
        const size = inTwoHops ? 38 : 30;
        drawBeacon(r, 'STORE', withAlpha(BEACON.store, inTwoHops ? 0.95 : 0.72), x, y, size);
        r.drawText('[STORE]', x, y + (inTwoHops ? 22 : 18), TAG_FONT, withAlpha(COLOR.positive, inTwoHops ? 1 : 0.85), 'center');
      } else {
        const dotR = showHazard || showShip ? 5.5 : 4;
        const dotCol = fleetOverrun ? COLOR.danger
          : showHazard ? HAZARD_COLORS[node.hazard!]
          : showShip ? COLOR.enemy
          : withAlpha(COLOR.textMuted, 0.78);
        r.drawCircle(x, y, dotR + 3, withAlpha(dotCol, 0.22), true);
        r.drawCircle(x, y, dotR, dotCol, true);
        if (showHazard) {
          r.drawText(`⚡ ${node.hazard!.replace('_', ' ')}`, x, y + 16, TAG_FONT, withAlpha(HAZARD_COLORS[node.hazard!], 0.85), 'center');
        } else if (showShip) {
          r.drawText('[SHIP]', x, y + 16, TAG_FONT, withAlpha(COLOR.enemy, 0.85), 'center');
        }
      }
      return;
    }

    if (node.id === map.currentNodeId) {
      r.drawCircle(x, y, NODE_RADIUS + 7, COLOR.text, false, 2);
      world.resource(UiAnchors)['current_node'] = { x: x - NODE_RADIUS, y: y - NODE_RADIUS, w: NODE_RADIUS * 2, h: NODE_RADIUS * 2 };
    } else if (jumpable.has(node.id)) {
      r.drawCircle(x, y, NODE_RADIUS + 5, fleetOverrun ? COLOR.danger : COLOR.accent, false, 1.8);
    }

    const below = y + NODE_RADIUS + 16;
    if (node.visibility === 'ADJACENT') {
      if (node.nodeType === 'STORE') {
        drawBeacon(r, 'STORE', BEACON.store, x, y, BEACON_DRAW);
        r.drawText('[STORE]', x, below, TAG_FONT, COLOR.positive, 'center');
        return;
      }
      drawBeacon(r, 'UNKNOWN', fleetOverrun ? COLOR.danger : node.hazard !== null ? HAZARD_COLORS[node.hazard] : COLOR.textMuted, x, y, BEACON_DRAW);
      r.drawText(fleetOverrun ? '!' : '?', x, y + baselineOffset('sm'), LABEL_FONT, fleetOverrun ? COLOR.danger : COLOR.text, 'center');
      const tags: Array<{ text: string; color: string }> = [];
      if (fleetOverrun) tags.push({ text: '⚠ REBELS', color: COLOR.danger });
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

    // VISIBLE or VISITED: full information.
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

  /** Hover tooltip explaining beacon intel, hops to EXIT, and fleet safety. */
  private drawBeaconTooltip(
    world: IWorld, map: StarMap, node: StarMapNode, isJumpable: boolean,
    hasScanners: boolean, sensorLvl: number, twoHopIds: Set<number>, mouse: { x: number; y: number },
  ): void {
    const hops = distanceToExit(map, node.id);
    const parts: string[] = [];

    if (node.id === map.currentNodeId) {
      parts.push('CURRENT POSITION');
    } else if (node.isExit) {
      parts.push(map.sector?.type === 'BOSS' ? 'FLAGSHIP — Final Boss Encounter' : 'SECTOR EXIT — Jump to Next Sector');
    } else if (node.visibility === 'VISITED') {
      parts.push('VISITED — Safe Passage');
    } else if (node.nodeType === 'STORE') {
      parts.push('STORE — Repairs, Fuel, Weapons & Systems');
    } else if (node.nodeType === 'DISTRESS' && node.visibility === 'VISIBLE') {
      parts.push('DISTRESS SIGNAL — Rescue Event / Reward');
    } else if (node.nodeType === 'COMBAT' && (node.visibility === 'VISIBLE' || ((hasScanners || sensorLvl >= 2) && (isJumpable || (hasScanners && twoHopIds.has(node.id)))))) {
      parts.push('HOSTILE SHIP DETECTED');
    } else {
      parts.push('UNCHARTED BEACON');
    }

    if (node.hazard !== null) {
      const hazNote = isNebulaBeacon(node) ? `${node.hazard.replace('_', ' ')} (slows fleet 50%)` : node.hazard.replace('_', ' ');
      parts.push(`Hazard: ${hazNote}`);
    }

    if (!node.isExit) parts.push(`${hops} jump${hops === 1 ? '' : 's'} to EXIT`);

    if (isJumpable) {
      const nextFleetX = map.rebelFleetX + projectedFleetAdvance(world.resource(Settings).difficulty, node);
      if (node.x <= nextFleetX && node.visibility !== 'VISITED' && !node.isExit) {
        parts.push('⚠ Rebel Fleet overrun!');
      } else {
        parts.push('Click to jump (-1 Fuel)');
      }
    }

    this.renderer.drawTooltip(mouse.x, mouse.y, parts.join('  ·  '));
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

  /** Bottom-left: sector number, name, and live EXIT-vs-FLEET route margin indicator. */
  private drawSectorPanel(world: IWorld, run: Readonly<RunState>, map: StarMap, height: number): void {
    const exitNode = map.nodes.find((n) => n.isExit);
    const curHops  = distanceToExit(map, map.currentNodeId);
    const step     = REBEL_ADVANCE * fleetAdvanceMultiplier(world.resource(Settings).difficulty);
    const fleetJumps = exitNode !== undefined ? Math.max(0, Math.floor((exitNode.x - map.rebelFleetX) / Math.max(1, step))) : 99;
    const margin   = fleetJumps - curHops;
    const routeTag = curHops === 0
      ? 'AT EXIT'
      : `EXIT: ${curHops} JUMPS · FLEET: ~${fleetJumps} JUMPS`;
    const routeColor = margin <= 0 ? COLOR.danger : margin <= 2 ? COLOR.warning : COLOR.positive;

    const labels = [`SECTOR  ${run.sectorNumber}`, map.sector?.name.toUpperCase() ?? '— UNKNOWN —', routeTag];
    const panelH = PILL_H + PANEL_PAD * 2;
    const panelY = height - panelH - 10;
    const panelW = this.pillRowWidth(labels) + PANEL_PAD * 2;
    world.resource(UiAnchors)['sector_info'] = { x: 0, y: panelY, w: panelW, h: panelH };
    UIRenderer.drawSciFiPanel(this.renderer.getContext(), 0, panelY, panelW, panelH, EDGE_PANEL);

    let x = PANEL_PAD;
    for (let i = 0; i < labels.length; i++) {
      if (i === 2) {
        const pw = pillWidth(this.renderer, labels[i]);
        UIRenderer.drawPill(this.renderer.getContext(), x, panelY + PANEL_PAD, pw, PILL_H, COLOR.inset);
        this.renderer.drawText(labels[i], x + SPACE.sm + 1, panelY + PANEL_PAD + PILL_H / 2 + baselineOffset('sm'),
          font('sm', 'semibold'), routeColor, 'left');
        x += pw + PILL_GAP;
      } else {
        const w = drawPill(this.renderer, labels[i], x, panelY + PANEL_PAD);
        x += w + PILL_GAP;
      }
    }
  }

  /** Bottom-right compact legend so every beacon symbol & color is self-explanatory. */
  private drawLegendPanel(width: number, height: number): void {
    const r = this.renderer;
    const items: Array<{ dot: string; label: string }> = [
      { dot: COLOR.positive, label: 'STORE' },
      { dot: COLOR.nebula,   label: 'NEBULA (½ FLEET)' },
      { dot: COLOR.warning,  label: 'DISTRESS / EXIT' },
      { dot: COLOR.enemy,    label: 'SHIP' },
    ];
    let innerW = 0;
    for (const it of items) innerW += 16 + r.measureText(it.label, TAG_FONT) + 14;
    const panelW = Math.round(innerW + PANEL_PAD * 2 - 14);
    const panelH = 34;
    const px = width - panelW;
    const py = height - panelH - 10;
    UIRenderer.drawSciFiPanel(r.getContext(), px, py, panelW, panelH, { chamfer: 6 });
    let x = px + PANEL_PAD;
    const cy = py + panelH / 2;
    for (const it of items) {
      r.drawCircle(x + 4, cy, 4, it.dot, true);
      r.drawText(it.label, x + 13, cy + baselineOffset('xs'), TAG_FONT, COLOR.textMuted, 'left');
      x += 16 + r.measureText(it.label, TAG_FONT) + 14;
    }
  }

  /** Top-left: hull, fuel, missiles, drone parts, scrap (with hover tips) and the SHIP button below. */
  private drawResourcePanel(world: IWorld): Rect {
    const r     = this.renderer;
    const ship  = findPlayerShip(world)?.ship;
    const items: ResourceItem[] = ship === undefined ? [] : [
      ['HULL', `${Math.ceil(ship.currentHull)}/${ship.maxHull}`],
      ['FUEL', String(ship.fuel)],
      ['MISSILE', String(ship.missiles)],
      ['DRONE', String(ship.droneParts)],
      ['SCRAP', String(ship.scrap)],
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
