import { COLOR, font, withAlpha } from '../../../engine/ui/Theme';
import { chamferedRect, drawPlate, drawResourceIcon, RESOURCE_ICON_SIZE, type ResourceIcon } from '../../art/HudArt';
import { drawAugmentIcon } from '../../art/ArtSprites';
import { ABILITY_TAB, computeTopHud, type Rect, type TopHudLayout } from '../../logic/CombatHud';
import { FLAGSHIP_ID, flagshipPhaseConfig } from '../../logic/FinalBattle';
import { currentNodeHazard } from '../../logic/StarMapNavigation';
import { Run } from '../../resources/RunState';
import { Settings } from '../../resources/Settings';
import { findEnemyShip, findPlayerShip, ownedBy } from '../../logic/ShipQueries';
import { Cloak, type CloakComponent } from '../../components/CloakComponent';
import { Hacking, type HackingComponent } from '../../components/HackingComponent';
import { Oxygen } from '../../components/OxygenComponent';
import { Shield, type ShieldComponent } from '../../components/ShieldComponent';
import { Teleporter, type TeleporterComponent } from '../../components/TeleporterComponent';
import { UiAnchors } from '../../resources/UiAnchors';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { ShipComponent } from '../../components/ShipComponent';

const LABEL_FONT = font('xs', 'bold');
const VALUE_FONT = font('sm', 'bold');
const BAND_H     = 14;
const SHIELD_R   = 7;

/**
 * Top of the combat HUD (geometry: logic/CombatHud): the status plate with hull band, shield
 * layers, evasion and oxygen; resource tabs attached to it; ability tabs below them; the enemy
 * plate at the right edge. The FTL plate between them is drawn by ui/FtlButton.
 */
export class TopBarRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const layout = computeTopHud(this.renderer.getCanvasSize().width);
    const player = findPlayerShip(world);
    const enemy  = findEnemyShip(world);

    if (player !== null) {
      this.drawResources(world, layout, player.ship);
      this.drawStatus(world, layout.status, player.entity, player.ship);
      this.drawAbilities(
        world, layout, player.ship,
        world.get(player.entity, Cloak), world.get(player.entity, Teleporter), world.get(player.entity, Hacking),
      );
    }
    if (enemy !== null) this.drawEnemy(world, layout.enemy, enemy.ship, world.get(enemy.entity, Shield));
  }

  /** Hull band on the first row; shields, evasion, oxygen and the hull number on the second. */
  private drawStatus(world: IWorld, r: Rect, ship: Entity, s: ShipComponent): void {
    const right = r.x + r.w;
    drawPlate(this.renderer, [
      { x: -10, y: -10 }, { x: right, y: -10 }, { x: right, y: r.h - 16 }, { x: right - 16, y: r.h }, { x: -10, y: r.h },
    ]);
    const hull = Math.max(0, Math.ceil(s.currentHull));
    this.renderer.drawText('HULL', 16, 24, LABEL_FONT, COLOR.textMuted, 'left');
    this.drawBand(62, 12, right - 16 - 62, s.maxHull, hull, hull / Math.max(1, s.maxHull) > 0.33 ? COLOR.hull : COLOR.danger);

    const rowY = 50;
    this.renderer.drawText('SHIELDS', 16, rowY, LABEL_FONT, COLOR.textMuted, 'left');
    let x = this.drawShieldPips(84, rowY - 4, world.get(ship, Shield));
    x += 14;
    this.renderer.drawText(`EVASION ${Math.round(s.evasion * 100)}%`, x, rowY, LABEL_FONT, COLOR.textMuted, 'left');
    x += 112;
    const o2 = this.averageOxygen(world, ship);
    this.renderer.drawText(`O₂ ${o2}%`, x, rowY, LABEL_FONT, o2 < 25 ? COLOR.danger : COLOR.textMuted, 'left');
    this.renderer.drawText(`${hull} / ${s.maxHull}`, right - 18, rowY, VALUE_FONT, COLOR.text, 'right');
  }

  /** One segment per hull point, or a plain bar when there are too many to tell apart. */
  private drawBand(x: number, y: number, w: number, max: number, value: number, color: string): void {
    const n   = Math.max(1, max);
    const gap = 2;
    const seg = Math.floor((w + gap) / n) - gap;
    if (seg < 3) {
      this.renderer.drawRect(x, y, w, BAND_H, COLOR.powerEmpty, true);
      this.renderer.drawRect(x, y, Math.round(w * Math.min(1, value / n)), BAND_H, color, true);
      return;
    }
    for (let i = 0; i < n; i++) {
      this.renderer.drawRect(x + i * (seg + gap), y, seg, BAND_H, i < value ? color : COLOR.powerEmpty, true);
    }
  }

  /** Filled circle per active layer, hollow for a layer that is down; returns the right edge. */
  private drawShieldPips(x: number, cy: number, shield: ShieldComponent | undefined): number {
    const max = shield?.maxLayers ?? 0;
    const cur = Math.floor(shield?.currentLayers ?? 0);
    for (let i = 0; i < max; i++) {
      const cx = x + SHIELD_R + i * (SHIELD_R * 2 + 6);
      if (i < cur) this.renderer.drawCircle(cx, cy, SHIELD_R, COLOR.shield, true);
      else         this.renderer.drawCircle(cx, cy, SHIELD_R, withAlpha(COLOR.shield, 0.6), false, 1.5);
    }
    return x + Math.max(1, max) * (SHIELD_R * 2 + 6);
  }

  private averageOxygen(world: IWorld, ship: Entity): number {
    const rooms = ownedBy(world, ship, [Oxygen]).flatMap((e) => world.get(e, Oxygen) ?? []);
    if (rooms.length === 0) return 100;
    return Math.round(rooms.reduce((sum, o) => sum + o.level, 0) / rooms.length);
  }

  /** Fuel, missiles, drone parts and scrap on tabs in the plate attached to the status plate. */
  private drawResources(world: IWorld, layout: TopHudLayout, s: ShipComponent): void {
    const r = layout.resources;
    drawPlate(this.renderer, [
      { x: r.x - 16, y: -10 }, { x: r.x + r.w, y: -10 }, { x: r.x + r.w, y: r.h - 12 }, { x: r.x + r.w - 12, y: r.h }, { x: r.x - 16, y: r.h },
    ]);
    const items: Array<[ResourceIcon, number]> = [['FUEL', s.fuel], ['MISSILE', s.missiles], ['DRONE', s.droneParts], ['SCRAP', s.scrap]];
    items.forEach(([icon, value], i) => {
      const tab = layout.resourceTab(i);
      this.renderer.drawRect(tab.x, tab.y, tab.w, tab.h, COLOR.inset, true);
      this.renderer.drawRect(tab.x, tab.y, tab.w, tab.h, COLOR.divider, false);
      drawResourceIcon(this.renderer, icon, tab.x + 7, tab.y + (tab.h - RESOURCE_ICON_SIZE) / 2);
      this.renderer.drawText(String(value), tab.x + 32, tab.y + 19, VALUE_FONT, COLOR.text, 'left');
      // Tutorial spotlight anchor for the missile counter.
      if (icon === 'MISSILE') world.resource(UiAnchors)['msl_counter'] = tab;
    });
  }

  /** Cloak, teleporter, hacking, autofire, active hazard and owned augment icons below the resource plate. */
  private drawAbilities(
    world: IWorld, layout: TopHudLayout, ship: ShipComponent,
    cloak: CloakComponent | undefined, tele: TeleporterComponent | undefined, hack: HackingComponent | undefined,
  ): void {
    const tabs: Array<[string, string]> = [];
    if (cloak !== undefined) tabs.push(this.cloakStatus(cloak));
    if (tele  !== undefined) tabs.push(this.teleporterStatus(tele));
    if (hack  !== undefined) tabs.push(this.hackingStatus(hack));
    const autofire = world.resource(Settings).autofire;
    tabs.push([autofire ? 'AUTOFIRE ON [V]' : 'AUTOFIRE OFF [V]', autofire ? COLOR.positive : COLOR.textMuted]);
    const hazard = currentNodeHazard(world.resource(Run));
    if (hazard !== null) {
      const hCol = hazard === 'SOLAR_FLARE' ? COLOR.warning
        : hazard === 'ION_STORM' ? COLOR.ion
        : hazard === 'NEBULA' ? COLOR.nebula
        : COLOR.textMuted;
      tabs.push([`⚠ ${hazard.replace('_', ' ')}`, hCol]);
    }
    let x = layout.resources.x + 12;
    const y = ABILITY_TAB.top;
    for (const [label, color] of tabs) {
      const w = this.renderer.measureText(label, LABEL_FONT) + 20;
      drawPlate(this.renderer, chamferedRect(x, y - 6, w, ABILITY_TAB.h + 6, { bl: 6, br: 6 }), { radius: 3 });
      this.renderer.drawText(label, x + 10, y + 13, LABEL_FONT, color, 'left');
      x += w + ABILITY_TAB.gap;
    }
    // Compact visual badges for installed augments.
    if (ship.augments.length > 0) {
      const aw = ship.augments.length * 22 + 10;
      drawPlate(this.renderer, chamferedRect(x, y - 6, aw, ABILITY_TAB.h + 6, { bl: 6, br: 6 }), { radius: 3 });
      ship.augments.forEach((augId, i) => {
        drawAugmentIcon(this.renderer, augId, x + 5 + i * 22, y - 1, 19);
      });
    }
  }

  private cloakStatus(cloak: CloakComponent): [string, string] {
    if (cloak.isActive)          return [`CLOAK ${cloak.durationTimer.toFixed(1)}s`, COLOR.accent];
    if (cloak.cooldownTimer > 0) return [`CLOAK ${cloak.cooldownTimer.toFixed(1)}s`, COLOR.textDim];
    return ['CLOAK READY [C]', COLOR.text];
  }

  private teleporterStatus(tele: TeleporterComponent): [string, string] {
    return tele.recharge <= 0
      ? ['TELEPORT READY [T]', COLOR.text]
      : [`TELEPORT ${tele.recharge.toFixed(1)}s`, COLOR.textDim];
  }

  private hackingStatus(hack: HackingComponent): [string, string] {
    if (hack.isActive)          return [`HACK ${hack.targetSystem ?? ''} ${hack.durationTimer.toFixed(1)}s`, COLOR.ion];
    if (hack.cooldownTimer > 0) return [`HACK ${hack.cooldownTimer.toFixed(1)}s`, COLOR.textDim];
    return ['HACK READY [H]', COLOR.text];
  }

  /** Enemy name, shield layers, hull band, and Flagship phase/surge banner at the right edge. */
  private drawEnemy(world: IWorld, r: Rect, ship: ShipComponent, shield: ShieldComponent | undefined): void {
    const right = r.x + r.w;
    drawPlate(this.renderer, [
      { x: r.x, y: -10 }, { x: right + 10, y: -10 }, { x: right + 10, y: r.h }, { x: r.x + 20, y: r.h }, { x: r.x, y: r.h - 20 },
    ], { border: withAlpha(COLOR.enemy, 0.7) });
    const hull = Math.max(0, Math.ceil(ship.currentHull));
    this.renderer.drawText(ship.name.toUpperCase(), r.x + 24, 24, VALUE_FONT, COLOR.enemy, 'left');
    const max = shield?.maxLayers ?? 0;
    this.drawShieldPips(right - 18 - max * (SHIELD_R * 2 + 6), 19, shield);
    this.drawBand(r.x + 24, 34, r.w - 48 - 54, ship.maxHull, hull, COLOR.enemy);
    this.renderer.drawText(`${hull}/${ship.maxHull}`, right - 18, 46, LABEL_FONT, COLOR.text, 'right');

    if (ship.id === FLAGSHIP_ID) {
      const run = world.resource(Run);
      const cfg = flagshipPhaseConfig(run.flagshipPhase);
      const surge = cfg.surgeInterval > 0
        ? `  ·  ⚡ ${cfg.surgeLabel} IN ${Math.max(0, Math.ceil(run.flagshipSurgeTimer))}s`
        : '';
      const label = `BOSS PHASE ${run.flagshipPhase}/3${surge}`;
      const w = this.renderer.measureText(label, LABEL_FONT) + 22;
      const bx = right - w - 10;
      const by = r.h + 2;
      const warn = cfg.surgeInterval > 0 && run.flagshipSurgeTimer <= 4;
      drawPlate(this.renderer, chamferedRect(bx, by - 4, w, 24, { bl: 6, br: 6 }), {
        radius: 3, border: warn ? COLOR.warning : withAlpha(COLOR.enemy, 0.7),
      });
      this.renderer.drawText(label, bx + 11, by + 13, LABEL_FONT, warn ? COLOR.warning : COLOR.enemy, 'left');
    }
  }
}
