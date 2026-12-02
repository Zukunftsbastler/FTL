import { TILE_SIZE } from '../../constants';
import {
  BOTTOM_HUD_H,
  WEAPON_BOX_H,
  WEAPON_BOX_W,
  computeWeaponBar,
  weaponBoxX,
} from '../../logic/CombatLayout';
import { findPlayerShip } from '../../logic/PlayerShip';
import { SYSPANEL_X, SYSTEM_COL_W } from '../PowerSystem';
import { findWeaponTemplate } from './WeaponName';
import type { IInput } from '../../../engine/IInput';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { CrewComponent } from '../../components/CrewComponent';
import type { OwnerComponent } from '../../components/OwnerComponent';
import type { PositionComponent } from '../../components/PositionComponent';
import type { RoomComponent } from '../../components/RoomComponent';
import type { SystemComponent } from '../../components/SystemComponent';
import type { WeaponComponent } from '../../components/WeaponComponent';
import type { PowerSystem } from '../PowerSystem';
import type { TargetingSystem } from '../TargetingSystem';

const CREW_HOVER_RADIUS = 14;

const SYSTEM_DESCRIPTION: Record<string, string> = {
  SHIELDS:       'Generates shield layers that absorb shots.',
  ENGINES:       'Provides evasion to dodge enemy fire.',
  WEAPONS:       'Powers weapons for targeting and firing.',
  OXYGEN:        'Replenishes ship atmosphere per second.',
  MEDBAY:        'Heals crew inside at 5 HP/s while powered.',
  PILOTING:      'Baseline evasion. Manning grants a bonus.',
  SENSORS:       'Reveals crew and system status on enemy.',
  DOORS:         'Remote door control for breach management.',
  CLOAKING:      'Cloaks ship, greatly boosting evasion.',
  TELEPORTER:    'Teleports crew to the enemy ship.',
  DRONE_CONTROL: 'Deploys combat and repair drones [D].',
  HACKING:       'Hacks enemy systems to disrupt them.',
};

/**
 * Hover tooltip, at most one per frame. Priority: weapon box → system power column →
 * crew member → player system room.
 */
export class TooltipRenderSystem {
  private readonly renderer: IRenderer;
  private readonly input: IInput;
  private readonly targetingSystem: TargetingSystem;
  private readonly powerSystem: PowerSystem;

  constructor(renderer: IRenderer, input: IInput, targetingSystem: TargetingSystem, powerSystem: PowerSystem) {
    this.renderer        = renderer;
    this.input           = input;
    this.targetingSystem = targetingSystem;
    this.powerSystem     = powerSystem;
  }

  update(world: IWorld): void {
    const mouse = this.input.getMousePosition();
    const card  = this.weaponCard(world, mouse)
               ?? this.systemColumnCard(world, mouse)
               ?? this.crewCard(world, mouse)
               ?? this.systemRoomCard(world, mouse);
    if (card !== null) this.renderer.drawTooltipCard(mouse.x, mouse.y, card.title, card.lines);
  }

  private weaponCard(world: IWorld, mouse: Point): Card | null {
    const { width, height } = this.renderer.getCanvasSize();
    const weapons = this.targetingSystem.getPlayerWeapons(world);
    const bar     = computeWeaponBar(weapons.length, width, height);
    for (let i = 0; i < weapons.length; i++) {
      const bx = weaponBoxX(bar.startX, i);
      if (mouse.x >= bx && mouse.x <= bx + WEAPON_BOX_W && mouse.y >= bar.y && mouse.y <= bar.y + WEAPON_BOX_H) {
        return this.buildWeaponCard(weapons[i][1]);
      }
    }
    return null;
  }

  private systemColumnCard(world: IWorld, mouse: Point): Card | null {
    const player = findPlayerShip(world);
    if (player === null) return null;
    const sysY0   = this.renderer.getCanvasSize().height - BOTTOM_HUD_H + 6;
    const systems = this.powerSystem.getPlayerSystems(world, player.entity);
    for (let i = 0; i < systems.length; i++) {
      const colX = SYSPANEL_X + i * SYSTEM_COL_W;
      if (mouse.x >= colX && mouse.x < colX + SYSTEM_COL_W && mouse.y >= sysY0 && mouse.y < sysY0 + BOTTOM_HUD_H) {
        return { title: systems[i].type, lines: this.buildSystemLines(systems[i]) };
      }
    }
    return null;
  }

  private crewCard(world: IWorld, mouse: Point): Card | null {
    for (const entity of world.query(['Crew', 'Position'])) {
      const pos  = world.getComponent<PositionComponent>(entity, 'Position');
      const crew = world.getComponent<CrewComponent>(entity, 'Crew');
      if (pos === undefined || crew === undefined) continue;
      const dx = mouse.x - pos.x;
      const dy = mouse.y - pos.y;
      if (dx * dx + dy * dy > CREW_HOVER_RADIUS * CREW_HOVER_RADIUS) continue;
      const hpPct = Math.round(crew.health / crew.maxHealth * 100);
      return {
        title: `${crew.name}  [${crew.crewClass}]`,
        lines: [
          `Race:        ${crew.race}`,
          `HP:          ${Math.round(crew.health)}/${crew.maxHealth} (${hpPct}%)`,
          `Piloting:    ${crew.skills.piloting}`,
          `Engineering: ${crew.skills.engineering}`,
          `Gunnery:     ${crew.skills.gunnery}`,
          `Repair:      ${crew.skills.repair}`,
          `Combat:      ${crew.skills.combat}`,
        ],
      };
    }
    return null;
  }

  private systemRoomCard(world: IWorld, mouse: Point): Card | null {
    const player = findPlayerShip(world);
    if (player === null) return null;
    for (const entity of world.query(['Room', 'System', 'Position', 'Owner'])) {
      if (world.getComponent<OwnerComponent>(entity, 'Owner')?.shipEntity !== player.entity) continue;
      const pos  = world.getComponent<PositionComponent>(entity, 'Position');
      const room = world.getComponent<RoomComponent>(entity, 'Room');
      const sys  = world.getComponent<SystemComponent>(entity, 'System');
      if (pos === undefined || room === undefined || sys === undefined) continue;
      if (mouse.x >= pos.x && mouse.x < pos.x + room.width * TILE_SIZE
       && mouse.y >= pos.y && mouse.y < pos.y + room.height * TILE_SIZE) {
        return { title: sys.type, lines: this.buildSystemLines(sys) };
      }
    }
    return null;
  }

  private buildWeaponCard(weapon: WeaponComponent): Card | null {
    const tpl = findWeaponTemplate(weapon.templateId);
    if (tpl === undefined) return null;
    const lines = [
      `Power Required: ${tpl.powerCost}`,
      `Charge Time:    ${tpl.cooldown.toFixed(1)}s`,
      `Damage (Hull):  ${tpl.damage.hull}`,
      `Damage (Sys):   ${tpl.damage.system}`,
    ];
    if (tpl.damage.ion > 0)  lines.push(`Ion Damage:     ${tpl.damage.ion}`);
    if (tpl.damage.crew > 0) lines.push(`Crew Damage:    ${tpl.damage.crew}`);
    lines.push(tpl.neverMisses ? 'Accuracy:       Never Misses' : `Accuracy:       ${Math.round(tpl.accuracy * 100)}%`);
    if (tpl.missileCost > 0)  lines.push(`Missile Cost:   ${tpl.missileCost}`);
    if (tpl.fireChance > 0)   lines.push(`Fire Chance:    ${Math.round(tpl.fireChance * 100)}%`);
    if (tpl.breachChance > 0) lines.push(`Breach Chance:  ${Math.round(tpl.breachChance * 100)}%`);
    const status = weapon.userPowered
      ? (weapon.isPowered ? `Charged: ${Math.round(weapon.charge / weapon.maxCharge * 100)}%` : 'Charging...')
      : 'UNPOWERED';
    lines.push(`Status:         ${status}`);
    return { title: tpl.name, lines };
  }

  private buildSystemLines(sys: SystemComponent): string[] {
    const lines = [`Power:  ${sys.currentPower} / ${sys.maxCapacity}`];
    if (sys.damageAmount > 0) lines.push(`Damage: ${sys.damageAmount.toFixed(0)} (needs repair)`);
    const description = SYSTEM_DESCRIPTION[sys.type];
    if (description !== undefined) lines.push(description);
    return lines;
  }
}

type Point = { readonly x: number; readonly y: number };
type Card  = { readonly title: string; readonly lines: string[] };
