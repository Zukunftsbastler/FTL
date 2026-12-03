import { TILE_SIZE } from '../../constants';
import { inRect, powerColumnAt, weaponSlotAt } from '../../logic/CombatHud';
import { playerConsole, playerRack } from '../../logic/PlayerHud';
import { findPlayerShip, ownedBy } from '../../logic/ShipQueries';
import { findWeaponTemplate } from './WeaponName';
import { Crew } from '../../components/CrewComponent';
import { Position } from '../../components/PositionComponent';
import { Room } from '../../components/RoomComponent';
import { System, type SystemComponent } from '../../components/SystemComponent';
import type { IInput } from '../../../engine/IInput';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';
import type { WeaponComponent } from '../../components/WeaponComponent';

const CREW_HOVER_RADIUS = 14;

const SYSTEM_DESCRIPTION: Record<string, string> = {
  SHIELDS:       'Generates shield layers that absorb shots.',
  ENGINES:       'Provides evasion to dodge enemy fire.',
  WEAPONS:       'Powers weapons for targeting and firing.',
  OXYGEN:        'Replenishes ship atmosphere per second.',
  MEDBAY:        'Heals crew inside, 5 HP/s per power bar.',
  PILOTING:      'Needs a pilot to dodge or jump (autopilot: Lv 2).',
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

  constructor(renderer: IRenderer, input: IInput) {
    this.renderer = renderer;
    this.input    = input;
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
    const rack = playerRack(world, this.renderer.getCanvasSize().height);
    const i = weaponSlotAt(rack.layout, mouse.x, mouse.y);
    return i === null ? null : this.buildWeaponCard(rack.weapons[i].weapon);
  }

  private systemColumnCard(world: IWorld, mouse: Point): Card | null {
    const console = playerConsole(world, this.renderer.getCanvasSize().height);
    const i = powerColumnAt(console.layout, mouse.x, mouse.y);
    if (i !== null) {
      const sys = console.systems[i].system;
      return { title: sys.type, lines: this.buildSystemLines(sys) };
    }
    const j = console.layout.subColumns.findIndex((c) => inRect(c.hit, mouse.x, mouse.y));
    if (j === -1) return null;
    const sub = console.subsystems[j].system;
    return { title: sub.type, lines: this.buildSystemLines(sub) };
  }

  private crewCard(world: IWorld, mouse: Point): Card | null {
    for (const entity of world.query([Crew, Position])) {
      const pos  = world.get(entity, Position);
      const crew = world.get(entity, Crew);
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
    for (const entity of ownedBy(world, player.entity, [Room, System, Position])) {
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
      const sys  = world.get(entity, System);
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
