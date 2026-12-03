/**
 * Dev tool (not part of the game build): composes the combat screen from the SVG art builders
 * so the visual direction can be judged in one picture. Open /tools/svg-mockup.html on the
 * Vite dev server; ?view=gallery shows every ship, crew race and system icon instead.
 */
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import shipsJson from '../data/ships.json';
import { el, g, linearGradient, radialGradient, roundedD, svgDoc } from '../src/engine/svg/Svg';
import { COLOR, PIP } from '../src/engine/ui/Theme';
import { TILE_SIZE } from '../src/game/constants';
import { SPACE_ART, ROOM } from '../src/game/art/ArtPalette';
import { buildShipArt, mirrorRooms } from '../src/game/art/ShipArt';
import { buildCrewArt, CREW_ART_H, CREW_ART_W, type CrewFrame } from '../src/game/art/CrewArt';
import { buildSystemIcon, systemIconGroup } from '../src/game/art/SystemIconArt';
import type { ShipTemplate } from '../src/game/data/ShipTemplate';
import type { CrewRace } from '../src/game/data/CrewRace';
import type { SystemType } from '../src/game/data/SystemType';

const ships = shipsJson as ShipTemplate[];
const W = 1460, H = 820, T = TILE_SIZE;
const FONT = "Barlow, 'Segoe UI', sans-serif";
const text = (x: number, y: number, s: string, size: number, fill: string, weight = 600, anchor = 'start'): string =>
  el('text', { x, y, 'font-family': FONT, 'font-size': size, 'font-weight': weight, fill, 'text-anchor': anchor, 'letter-spacing': 0.4 }, s);

/** Places a standalone SVG document at (x, y). */
const place = (doc: string, x: number, y: number, scale = 1): string =>
  g({ transform: `translate(${x} ${y}) scale(${scale})` }, doc);

// ── Backdrop ──────────────────────────────────────────────────────────────────
function backdrop(): string {
  let seed = 7;
  const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const stars = Array.from({ length: 220 }, () =>
    el('circle', { cx: rnd() * W, cy: rnd() * H, r: rnd() * 1.1 + 0.3, fill: SPACE_ART.star, opacity: rnd() * 0.6 + 0.15 }));
  return g({},
    el('defs', {},
      linearGradient('space', [[0, SPACE_ART.top], [1, SPACE_ART.bottom]]),
      radialGradient('planet', [[0, '#2f5d78'], [0.7, '#1b3346'], [1, '#0e1a26']]),
      radialGradient('pshield', [[0.72, COLOR.shield, 0], [0.97, COLOR.shield, 0.16], [1, COLOR.shield, 0.5]]),
      radialGradient('eshield', [[0.72, COLOR.enemy, 0], [0.97, COLOR.enemy, 0.14], [1, COLOR.enemy, 0.45]]),
      linearGradient('panel', [[0, COLOR.panelTop], [1, COLOR.panelBottom]]),
    ),
    el('rect', { width: W, height: H, fill: 'url(#space)' }),
    ...stars,
    el('circle', { cx: 1250, cy: 760, r: 260, fill: 'url(#planet)', opacity: 0.55 }),
  );
}

// ── Ships, crew, doors, room icons ────────────────────────────────────────────
interface Placed { x: number; y: number; tpl: ShipTemplate; rooms: ShipTemplate['rooms'] }

function shipLayer(p: Placed, faction: 'PLAYER' | 'ENEMY'): string {
  const art = buildShipArt(p.rooms, faction);
  const gx = p.x - art.originX, gy = p.y - art.originY;
  const parts = [place(art.svg, gx, gy)];
  // System icons in the rooms (powered: green, unpowered: grey).
  for (const r of p.rooms) {
    if (r.system === undefined) continue;
    const installed = p.tpl.systems.some((s) => s.type === r.system);
    if (!installed) continue;
    const cx = p.x + (r.x + r.width / 2) * T, cy = p.y + (r.y + r.height / 2) * T;
    const color = r.system === 'CLOAKING' || r.system === 'TELEPORTER' || r.system === 'DRONE_CONTROL' ? '#7d8894' : '#3f8f52';
    parts.push(g({ opacity: 0.85 }, systemIconGroup(r.system as SystemType, color, cx - 13, cy - 13, 26)));
  }
  return g({}, ...parts);
}

function doorsLayer(p: Placed, mirrored: boolean): string {
  const width = Math.max(...p.tpl.rooms.map((r) => r.x + r.width));
  return g({}, ...p.tpl.doors.map((d) => {
    // Mirror door tiles like the rooms when the layout was turned around.
    const x = mirrored ? (d.vertical ? width - d.x : width - 1 - d.x) : d.x;
    const px = p.x + x * T, py = p.y + d.y * T;
    return d.vertical
      ? el('rect', { x: px - 3, y: py + 12, width: 6, height: T - 24, rx: 1.5, fill: ROOM.door, stroke: ROOM.doorEdge, 'stroke-width': 1 })
      : el('rect', { x: px + 12, y: py - 3, width: T - 24, height: 6, rx: 1.5, fill: ROOM.door, stroke: ROOM.doorEdge, 'stroke-width': 1 });
  }));
}

function crewAt(p: Placed, roomId: number, race: CrewRace, faction: 'PLAYER' | 'ENEMY', tile = 0, frame: CrewFrame = 0, selected = false): string {
  const r = p.rooms.find((q) => q.roomId === roomId);
  if (r === undefined) return '';
  const tx = r.x + (tile % r.width), ty = r.y + Math.floor(tile / r.width);
  const cx = p.x + (tx + 0.5) * T, cy = p.y + (ty + 0.5) * T;
  const ring = selected
    ? el('ellipse', { cx, cy: cy + 17, rx: 13, ry: 4, fill: 'none', stroke: COLOR.positive, 'stroke-width': 2 })
    : '';
  return g({}, ring, place(buildCrewArt(race, faction, frame), cx - CREW_ART_W / 2, cy + 19 - CREW_ART_H));
}

function shieldBubble(p: Placed, faction: 'PLAYER' | 'ENEMY'): string {
  const w = Math.max(...p.rooms.map((r) => r.x + r.width)) * T, h = Math.max(...p.rooms.map((r) => r.y + r.height)) * T;
  return el('ellipse', {
    cx: p.x + w / 2 + (faction === 'PLAYER' ? 10 : -10), cy: p.y + h / 2, rx: w / 2 + 110, ry: h / 2 + 88,
    fill: `url(#${faction === 'PLAYER' ? 'pshield' : 'eshield'})`,
    stroke: faction === 'PLAYER' ? COLOR.shield : COLOR.enemy, 'stroke-width': 1.5, 'stroke-opacity': 0.55,
  });
}

// ── HUD: plates that grow out of the screen edges and connect ─────────────────
const plate = (pts: Array<[number, number]>, r = 6): string =>
  el('path', { d: roundedD(pts.map(([x, y]) => ({ x, y })), r), fill: 'url(#panel)', stroke: COLOR.border, 'stroke-width': 1.5 });

function hullBand(x: number, y: number, n: number, filled: number, segW: number, color: string): string {
  return g({}, ...Array.from({ length: n }, (_, i) =>
    el('rect', { x: x + i * (segW + 2), y, width: segW, height: 14, rx: 1.5, fill: i < filled ? color : COLOR.powerEmpty })));
}

function resourceTab(x: number, y: number, icon: string, value: string): string {
  return g({}, el('rect', { x, y, width: 78, height: 26, rx: 5, fill: COLOR.inset, stroke: COLOR.divider }), icon, text(x + 30, y + 18, value, 14, COLOR.text, 700));
}

const ICON_FUEL = (x: number, y: number) => g({ transform: `translate(${x} ${y})` },
  el('path', { d: 'M3 4 H11 L14 7 V18 H3 Z', fill: 'none', stroke: COLOR.warning, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }),
  el('path', { d: 'M6 11 H11', stroke: COLOR.warning, 'stroke-width': 1.8 }));
const ICON_MISSILE = (x: number, y: number) => g({ transform: `translate(${x} ${y})` },
  el('path', { d: 'M2 11 H13 L17 8 L13 5 H2 Z M2 5 L0 2 M2 11 L0 14', fill: 'none', stroke: COLOR.enemy, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }));
const ICON_DRONE = (x: number, y: number) => g({ transform: `translate(${x} ${y})` },
  el('rect', { x: 5, y: 5, width: 8, height: 8, rx: 2, fill: 'none', stroke: COLOR.accent, 'stroke-width': 1.8 }),
  el('path', { d: 'M5 5 L1 1 M13 5 L17 1 M5 13 L1 17 M13 13 L17 17', stroke: COLOR.accent, 'stroke-width': 1.6 }));
const ICON_SCRAP = (x: number, y: number) => g({ transform: `translate(${x} ${y})` },
  el('circle', { cx: 9, cy: 9, r: 5, fill: 'none', stroke: COLOR.scrap, 'stroke-width': 2.2, 'stroke-dasharray': '3 2' }),
  el('circle', { cx: 9, cy: 9, r: 1.8, fill: COLOR.scrap }));

function statusPlate(): string {
  const seg = 11;
  return g({},
    plate([[-10, -10], [470, -10], [470, 52], [450, 72], [-10, 72]]),
    text(16, 24, 'HULL', 12, COLOR.textMuted, 700),
    hullBand(58, 12, 30, 27, seg, COLOR.hull),
    // Shield layers and readouts.
    text(16, 54, 'SHIELDS', 12, COLOR.textMuted, 700),
    ...[0, 1].map((i) => el('circle', { cx: 88 + i * 20, cy: 50, r: 7, fill: i < 2 ? COLOR.shield : 'none', stroke: COLOR.shield, 'stroke-width': 1.5, opacity: i < 2 ? 0.95 : 0.5 })),
    text(140, 54, 'EVASION 15%', 12, COLOR.textMuted, 700),
    text(250, 54, 'O₂ 100%', 12, COLOR.textMuted, 700),
    // Resource tabs hang from the plate.
    plate([[470, -10], [820, -10], [820, 38], [805, 52], [470, 52]]),
    resourceTab(480, 13, ICON_FUEL(488, 17), '16'),
    resourceTab(564, 13, ICON_MISSILE(488 + 86, 18), '8'),
    resourceTab(648, 13, ICON_DRONE(488 + 170, 17), '3'),
    resourceTab(732, 13, ICON_SCRAP(488 + 252, 17), '42'),
  );
}

function crewPanel(): string {
  const crew: Array<[string, CrewRace, number]> = [['Ari', 'HUMAN', 1], ['Bex', 'ENGI', 0.7], ['Caden', 'MANTIS', 1]];
  const parts: string[] = [el('line', { x1: 6, y1: 72, x2: 6, y2: 84 + crew.length * 46, stroke: COLOR.border, 'stroke-width': 2 })];
  crew.forEach(([name, race, hp], i) => {
    const y = 84 + i * 46;
    const sel = i === 2;
    parts.push(
      el('line', { x1: 6, y1: y + 20, x2: 14, y2: y + 20, stroke: COLOR.border, 'stroke-width': 2 }),
      el('path', { d: roundedD([{ x: 14, y }, { x: 176, y }, { x: 176, y: y + 40 }, { x: 14, y: y + 40 }], 6), fill: 'url(#panel)', stroke: sel ? COLOR.positive : COLOR.border, 'stroke-width': sel ? 2 : 1.5 }),
      el('rect', { x: 19, y: y + 4, width: 32, height: 32, rx: 4, fill: COLOR.inset }),
      el('clipPath', { id: `card${i}` }, el('rect', { x: 19, y: y + 4, width: 32, height: 32, rx: 4 })),
      g({ 'clip-path': `url(#card${i})` }, place(buildCrewArt(race, 'PLAYER'), 19 - 8, y + 2, 1.5)),
      text(58, y + 18, name, 14, COLOR.text, 700),
      el('rect', { x: 58, y: y + 25, width: 110, height: 6, rx: 2, fill: COLOR.powerEmpty }),
      el('rect', { x: 58, y: y + 25, width: 110 * hp, height: 6, rx: 2, fill: hp > 0.75 ? COLOR.positive : COLOR.warning }),
    );
  });
  return g({}, ...parts);
}

interface Col { type: SystemType; level: number; power: number }

function powerConsole(): string {
  const y0 = H - 128;
  const reactor = { total: 8, free: 1 };
  const cols: Col[] = [
    { type: 'SHIELDS', level: 2, power: 2 }, { type: 'ENGINES', level: 2, power: 2 }, { type: 'OXYGEN', level: 1, power: 1 },
    { type: 'WEAPONS', level: 3, power: 2 }, { type: 'MEDBAY', level: 1, power: 0 }, { type: 'CLOAKING', level: 1, power: 0 },
  ];
  const subs: Col[] = [{ type: 'PILOTING', level: 1, power: 1 }, { type: 'SENSORS', level: 1, power: 1 }, { type: 'DOORS', level: 1, power: 1 }];
  const conduitY = H - 12;
  const parts: string[] = [plate([[-10, y0], [430, y0], [450, y0 + 20], [450, H + 10], [-10, H + 10]])];

  // Reactor tube: free bars lit, the rest dark (they are out in the systems).
  parts.push(el('rect', { x: 14, y: y0 + 12, width: 30, height: 8 * 11 + 8, rx: 6, fill: COLOR.inset, stroke: COLOR.divider }));
  for (let i = 0; i < reactor.total; i++) {
    const lit = i < reactor.free;
    parts.push(el('rect', { x: 19, y: y0 + 16 + (reactor.total - 1 - i) * 11, width: 20, height: 8, rx: 1.5, fill: lit ? PIP.powered.fill : PIP.used.fill, stroke: lit ? PIP.powered.border : PIP.used.border }));
  }
  // Main conduit from the reactor along the console; lit as far as the last powered system.
  const colX = (i: number): number => 78 + i * 46;
  const lastPowered = cols.reduce((m, c, i) => (c.power > 0 ? i : m), -1);
  parts.push(
    el('path', { d: `M29 ${y0 + 108} V${conduitY} H${colX(cols.length - 1) + 12}`, fill: 'none', stroke: PIP.used.fill, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    el('path', { d: `M29 ${y0 + 108} V${conduitY} H${colX(lastPowered) + 12}`, fill: 'none', stroke: COLOR.power, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.9 }),
  );
  cols.forEach((c, i) => {
    const x = colX(i);
    const lit = c.power > 0;
    // Riser from the conduit up to the column.
    parts.push(el('line', { x1: x + 12, y1: conduitY, x2: x + 12, y2: H - 22, stroke: lit ? COLOR.power : PIP.used.fill, 'stroke-width': lit ? 3 : 4 }));
    for (let p = 0; p < c.level; p++) {
      const on = p < c.power;
      parts.push(el('rect', { x: x + 2, y: H - 64 - p * 13, width: 20, height: 10, rx: 1.5, fill: on ? PIP.powered.fill : PIP.empty.fill, stroke: on ? PIP.powered.border : PIP.empty.border }));
    }
    const iconColor = lit ? COLOR.power : COLOR.textDim;
    parts.push(systemIconGroup(c.type, iconColor, x, H - 48, 24));
  });
  // Weapons bus: the WEAPONS column feeds the rack along the bottom edge.
  const wi = cols.findIndex((c) => c.type === 'WEAPONS');
  parts.push(el('path', { d: `M${colX(wi) + 12} ${H - 22} V${H - 4} H462`, fill: 'none', stroke: COLOR.power, 'stroke-width': 3, 'stroke-linejoin': 'round', opacity: 0.9 }));
  // Sub-systems: no conduit, they run on their own bars.
  const sx0 = colX(cols.length) + 20;
  parts.push(el('line', { x1: sx0 - 10, y1: y0 + 24, x2: sx0 - 10, y2: H - 10, stroke: COLOR.divider, 'stroke-width': 1.5 }));
  subs.forEach((c, i) => {
    const x = sx0 + i * 34;
    parts.push(
      el('rect', { x: x + 4, y: H - 64, width: 16, height: 10, rx: 1.5, fill: PIP.powered.fill, stroke: PIP.powered.border, opacity: 0.85 }),
      systemIconGroup(c.type, COLOR.textMuted, x, H - 48, 24),
    );
  });
  return g({}, ...parts);
}

function weaponRack(): string {
  const x0 = 450, y0 = H - 96;
  const weapons = [
    { name: 'BURST LASER II', bars: 2, powered: true, charge: 0.65 },
    { name: 'ARTEMIS MISSILE', bars: 1, powered: false, charge: 0 },
    { name: 'EMPTY', bars: 0, powered: false, charge: 0 },
  ];
  const parts: string[] = [plate([[x0 - 4, y0], [x0 + 3 * 172 + 24, y0], [x0 + 3 * 172 + 44, y0 + 20], [x0 + 3 * 172 + 44, H + 10], [x0 - 4, H + 10]])];
  // The conduit continues from the console's weapons column into the rack.
  const conduitY = H - 4;
  parts.push(
    el('line', { x1: x0 - 4, y1: conduitY, x2: x0 + 2 * 172 + 90, y2: conduitY, stroke: PIP.used.fill, 'stroke-width': 5 }),
    el('line', { x1: x0 - 4, y1: conduitY, x2: x0 + 14 + 80, y2: conduitY, stroke: COLOR.power, 'stroke-width': 3 }),
  );
  weapons.forEach((w, i) => {
    const x = x0 + 14 + i * 172;
    const lit = w.powered;
    if (w.bars > 0) parts.push(el('line', { x1: x + 80, y1: conduitY, x2: x + 80, y2: H - 30, stroke: lit ? COLOR.power : PIP.used.fill, 'stroke-width': lit ? 3 : 4 }));
    parts.push(
      el('path', { d: roundedD([{ x, y: y0 + 12 }, { x: x + 160, y: y0 + 12 }, { x: x + 160, y: H - 30 }, { x, y: H - 30 }], 5),
        fill: COLOR.inset, stroke: lit ? COLOR.power : COLOR.divider, 'stroke-width': lit ? 1.8 : 1.2, 'stroke-dasharray': w.bars === 0 ? '4 3' : undefined }),
      text(x + 10, y0 + 31, w.name, 12, w.bars === 0 ? COLOR.textDim : lit ? COLOR.text : COLOR.textMuted, 700),
    );
    if (w.bars > 0) {
      for (let b = 0; b < w.bars; b++) {
        parts.push(el('rect', { x: x + 136 - b * 14, y: y0 + 21, width: 11, height: 11, rx: 1.5, fill: lit ? PIP.powered.fill : PIP.empty.fill, stroke: lit ? PIP.powered.border : PIP.empty.border }));
      }
      parts.push(
        el('rect', { x: x + 10, y: y0 + 42, width: 140, height: 6, rx: 2, fill: COLOR.powerEmpty }),
        el('rect', { x: x + 10, y: y0 + 42, width: 140 * w.charge, height: 6, rx: 2, fill: COLOR.accent }),
      );
    }
  });
  return g({}, ...parts);
}

function ftlPlate(): string {
  const cx = 1010;
  return g({},
    plate([[cx - 110, -10], [cx + 110, -10], [cx + 110, 44], [cx + 92, 62], [cx - 92, 62], [cx - 110, 44]]),
    text(cx - 92, 26, 'FTL DRIVE', 12, COLOR.textMuted, 700),
    el('rect', { x: cx - 92, y: 34, width: 120, height: 8, rx: 3, fill: COLOR.powerEmpty }),
    el('rect', { x: cx - 92, y: 34, width: 120 * 0.4, height: 8, rx: 3, fill: COLOR.accent }),
    el('rect', { x: cx + 38, y: 14, width: 58, height: 32, rx: 5, fill: COLOR.inset, stroke: COLOR.divider }),
    text(cx + 67, 35, 'JUMP', 13, COLOR.textDim, 700, 'middle'),
  );
}

function enemyPlate(): string {
  const x0 = W - 330;
  return g({},
    plate([[x0, -10], [W + 10, -10], [W + 10, 72], [x0 + 20, 72], [x0, 52]]),
    text(x0 + 24, 24, 'REBEL FIGHTER', 13, COLOR.enemy, 700),
    hullBand(x0 + 24, 34, 10, 10, 20, COLOR.enemy),
    ...[0, 1].map((i) => el('circle', { cx: W - 66 + i * 20, cy: 19, r: 7, fill: i < 1 ? COLOR.shield : 'none', stroke: COLOR.shield, 'stroke-width': 1.5 })),
  );
}

function combatView(): string {
  const kestrel = ships.find((s) => s.id === 'kestrel_a');
  const rebel   = ships.find((s) => s.id === 'rebel_a');
  if (kestrel === undefined || rebel === undefined) return '';
  const player: Placed = { x: 300, y: 330, tpl: kestrel, rooms: mirrorRooms(kestrel.rooms) };
  const enemy:  Placed = { x: 1000, y: 352, tpl: rebel, rooms: rebel.rooms };
  return svgDoc(W, H,
    backdrop(),
    shieldBubble(player, 'PLAYER'), shieldBubble(enemy, 'ENEMY'),
    shipLayer(player, 'PLAYER'), shipLayer(enemy, 'ENEMY'),
    doorsLayer(player, true), doorsLayer(enemy, false),
    crewAt(player, 0, 'HUMAN', 'PLAYER', 0), crewAt(player, 5, 'ENGI', 'PLAYER', 1, 1),
    crewAt(player, 2, 'MANTIS', 'PLAYER', 2, 0, true), crewAt(player, 3, 'HUMAN', 'PLAYER', 1, 2),
    crewAt(enemy, 4, 'HUMAN', 'ENEMY', 0), crewAt(enemy, 1, 'LANIUS', 'ENEMY', 1),
    statusPlate(), crewPanel(), powerConsole(), weaponRack(), ftlPlate(), enemyPlate(),
  );
}

function gallery(): string {
  const races: CrewRace[] = ['HUMAN', 'ENGI', 'MANTIS', 'ROCKMAN', 'ZOLTAN', 'SLUG', 'LANIUS', 'CRYSTAL'];
  const icons: SystemType[] = ['SHIELDS', 'ENGINES', 'WEAPONS', 'OXYGEN', 'MEDBAY', 'PILOTING', 'SENSORS', 'DOORS', 'CLOAKING', 'TELEPORTER', 'DRONE_CONTROL', 'HACKING'];
  const parts: string[] = [el('rect', { width: W, height: 1500, fill: SPACE_ART.bottom })];
  races.forEach((r, i) => {
    for (const [j, f] of (['PLAYER', 'ENEMY'] as const).entries()) {
      for (let fr = 0; fr < 3; fr++) parts.push(place(buildCrewArt(r, f, fr as CrewFrame), 30 + i * 175 + fr * 50, 20 + j * 100, 1.25));
    }
    parts.push(text(30 + i * 175, 230, r, 13, COLOR.textMuted, 700));
  });
  icons.forEach((t, i) => parts.push(place(buildSystemIcon(t, COLOR.text), 30 + i * 70, 260, 1.5), text(30 + i * 70, 312, t.slice(0, 7), 10, COLOR.textDim)));
  let y = 340;
  for (const s of ships) {
    const faction = s.playable ? 'PLAYER' : 'ENEMY';
    const art = buildShipArt(s.playable ? mirrorRooms(s.rooms) : s.rooms, faction);
    const scale = Math.min(1, 640 / art.width);
    const col = ships.indexOf(s) % 2;
    parts.push(place(art.svg, 30 + col * 720, y, scale), text(30 + col * 720, y + art.height * scale + 16, s.id, 12, COLOR.textMuted));
    if (col === 1) y += 260;
  }
  return svgDoc(W, 1500, ...parts);
}

const stage = document.getElementById('stage');
if (stage !== null) stage.innerHTML = new URLSearchParams(location.search).get('view') === 'gallery' ? gallery() : combatView();
