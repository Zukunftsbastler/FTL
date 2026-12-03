import { UIRenderer }    from '../../engine/ui/UIRenderer';
import { COLOR, baselineOffset, font } from '../../engine/ui/Theme';
import { AssetLoader }   from '../../utils/AssetLoader';
import { drawShipIcon }  from '../world/ShipIconRenderer';
import type { IInput }          from '../../engine/IInput';
import type { IRenderer }       from '../../engine/IRenderer';
import type { SectorNode }      from '../data/SectorNode';
import type { SectorTemplate }  from '../data/SectorTemplate';
import type { ShipTemplate }    from '../data/ShipTemplate';
import type { RunState } from '../resources/RunState';

// ── Layout constants ───────────────────────────────────────────────────────────

const MARGIN_X   = 80;
const MARGIN_TOP = 90;
const MARGIN_BOT = 80;
const NODE_R     = 22;

const TYPE_COLORS: Record<string, string> = {
  CIVILIAN: COLOR.positive,
  HOSTILE:  COLOR.enemy,
  NEBULA:   COLOR.nebula,
  BOSS:     COLOR.danger,
};

const LEGEND: ReadonlyArray<readonly [string, string]> = [
  ['CIVILIAN', 'Civilian'], ['HOSTILE', 'Hostile'], ['NEBULA', 'Nebula'], ['BOSS', 'Boss'],
];

/** The sector the player picked at a sector exit. */
export interface SectorChoice {
  readonly node:     SectorNode;
  readonly template: SectorTemplate;
}

/**
 * The sector-selection graph shown at a sector exit. `draw(run)` draws one frame and returns
 * the sector the player clicked (only reachable ones), or null. SectorSelectionScene applies it.
 */
export class SectorMapScreen {
  private readonly renderer: IRenderer;
  private readonly input:    IInput;

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
  }

  draw(run: Readonly<RunState>): SectorChoice | null {
    const { renderer, input } = this;
    const { width, height } = renderer.getCanvasSize();
    const ctx               = renderer.getContext();
    const mouse             = input.getMousePosition();

    const tree       = run.sectorTree;
    const curId      = run.currentSectorNodeId;
    const curNode    = tree.find((n) => n.id === curId);
    const reachable  = new Set(curNode?.nextNodeIds ?? []);
    const templates  = AssetLoader.getJSON<SectorTemplate[]>('sectors') ?? [];

    renderer.clear(COLOR.backdrop);

    // ── Title panel ──────────────────────────────────────────────────────────
    renderer.drawText('SECTOR MAP', width / 2, 44, font('xl', 'bold'), COLOR.text, 'center');

    // ── Compute node screen positions ─────────────────────────────────────────
    const usableW = width  - MARGIN_X * 2;
    const usableH = height - MARGIN_TOP - MARGIN_BOT;

    const byLevel = new Map<number, SectorNode[]>();
    for (const node of tree) {
      if (!byLevel.has(node.level)) byLevel.set(node.level, []);
      byLevel.get(node.level)!.push(node);
    }

    const positions = new Map<number, { x: number; y: number }>();
    for (const [level, nodes] of byLevel) {
      const nx   = MARGIN_X + ((level - 1) / 7) * usableW;
      const step = usableH / (nodes.length + 1);
      nodes.forEach((n, i) => {
        positions.set(n.id, { x: Math.round(nx), y: Math.round(MARGIN_TOP + step * (i + 1)) });
      });
    }

    // ── Edges ─────────────────────────────────────────────────────────────────
    for (const node of tree) {
      const from = positions.get(node.id);
      if (from === undefined) continue;
      for (const nextId of node.nextNodeIds) {
        const to = positions.get(nextId);
        if (to === undefined) continue;
        const isLive = node.id === curId && reachable.has(nextId);
        renderer.drawLine(from.x, from.y, to.x, to.y,
          isLive ? COLOR.accent : COLOR.divider, isLive ? 2 : 1);
      }
    }

    // ── Nodes ─────────────────────────────────────────────────────────────────
    let hoveredNode: SectorNode | null = null;

    for (const node of tree) {
      const pos = positions.get(node.id);
      if (pos === undefined) continue;

      const isCurrent   = node.id === curId;
      const isReachable = reachable.has(node.id);
      const isPast      = node.level < (curNode?.level ?? 1);
      const tmpl        = templates.find((t) => t.id === node.sectorTemplateId);
      const typeColor   = TYPE_COLORS[tmpl?.type ?? 'CIVILIAN'] ?? COLOR.accent;

      const dx = mouse.x - pos.x;
      const dy = mouse.y - pos.y;
      const isHovered = dx * dx + dy * dy <= NODE_R * NODE_R;
      if (isHovered) hoveredNode = node;

      const fillColor = isCurrent   ? COLOR.panelHeader
        : isReachable  ? typeColor
        :                COLOR.inset;

      const borderColor = isCurrent   ? COLOR.text
        : isReachable   ? COLOR.accentHover
        : isHovered     ? COLOR.borderStrong
        :                 COLOR.border;

      // Shadow.
      renderer.drawCircle(pos.x + 3, pos.y + 4, NODE_R, COLOR.scrim, true);
      // Fill.
      renderer.drawCircle(pos.x, pos.y, NODE_R, fillColor, true);
      // Border.
      renderer.drawCircle(pos.x, pos.y, NODE_R, borderColor, false, isCurrent ? 2.5 : 1.5);
      // Level label.
      const labelColor = isCurrent ? COLOR.text
        : isReachable ? COLOR.textOnAccent
        : isPast      ? COLOR.textDim
        :               COLOR.textMuted;
      renderer.drawText(String(node.level), pos.x, pos.y + baselineOffset('md'),
        font('md', 'bold'), labelColor, 'center');
    }

    // ── Legend (bottom-right) ─────────────────────────────────────────────────
    {
      const LW = 150; const LH = 104; const LX = width - LW - 10; const LY = height - LH - 10;
      UIRenderer.drawSciFiPanel(ctx, LX, LY, LW, LH, { chamfer: 8 });
      renderer.drawText('SECTOR TYPES', LX + 12, LY + 20, font('xs', 'bold'), COLOR.textDim, 'left');
      LEGEND.forEach(([type, label], i) => {
        const ey = LY + 32 + i * 17;
        renderer.drawRect(LX + 12, ey, 10, 10, TYPE_COLORS[type], true);
        renderer.drawText(label, LX + 30, ey + 10, font('sm'), COLOR.text, 'left');
      });
    }

    // ── Player ship icon at current sector node ────────────────────────────────
    {
      const shipId = run.playerShipTemplateId;
      const allShips = AssetLoader.getJSON<ShipTemplate[]>('ships') ?? [];
      const shipTpl  = allShips.find((s) => s.id === shipId);
      if (shipTpl !== undefined && curNode !== undefined) {
        const pos = positions.get(curNode.id);
        if (pos !== undefined) {
          drawShipIcon(ctx, shipTpl, pos.x, pos.y - NODE_R - 20, 0.09, COLOR.accent);
        }
      }
    }

    // ── Bottom hint ───────────────────────────────────────────────────────────
    renderer.drawText('Click a highlighted sector to jump there.',
      width / 2, height - 18, font('sm'), COLOR.textMuted, 'center');

    // ── Hover tooltip (last, above the legend) ───────────────────────────────
    if (hoveredNode !== null) {
      const node = hoveredNode;
      const tmpl = templates.find((t) => t.id === node.sectorTemplateId);
      const lines = [`Level ${node.level}  ·  ${tmpl?.type ?? ''}`, tmpl?.description ?? '']
        .filter((l) => l.length > 0);
      renderer.drawTooltipCard(mouse.x, mouse.y, (tmpl?.name ?? node.sectorTemplateId).toUpperCase(), lines);
    }

    // ── Click handling ────────────────────────────────────────────────────────
    if (!input.isMouseJustPressed(0)) return null;
    for (const node of tree) {
      if (!reachable.has(node.id)) continue;
      const pos = positions.get(node.id);
      if (pos === undefined) continue;
      const dx = mouse.x - pos.x;
      const dy = mouse.y - pos.y;
      if (dx * dx + dy * dy <= NODE_R * NODE_R) {
        const template = templates.find((t) => t.id === node.sectorTemplateId);
        return template === undefined ? null : { node, template };
      }
    }
    return null;
  }
}
