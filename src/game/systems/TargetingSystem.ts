import { TILE_SIZE } from '../constants';
import { WEAPON_BOX_H, WEAPON_BOX_MARGIN, WEAPON_BOX_W, computeWeaponBar } from '../logic/CombatLayout';
import { Position } from '../components/PositionComponent';
import { Room } from '../components/RoomComponent';
import { WeaponPowerRequest } from '../intents/WeaponPowerRequest';
import { WeaponTargetRequest } from '../intents/WeaponTargetRequest';
import { canPowerWeapon, playerWeapons, type PlayerWeapon } from '../logic/PlayerWeapons';
import { findEnemyShip, ownedBy } from '../logic/ShipQueries';
import { enqueueTutorial } from '../logic/Tutorials';
import { Targeting } from '../resources/TargetingState';
import type { Entity } from '../../engine/Entity';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

/**
 * Weapon bar input and the two-step targeting interaction:
 *   - Left-click an unpowered weapon box → WeaponPowerRequest(on).
 *   - Left-click a powered weapon box → enter (or leave) targeting mode.
 *   - In targeting mode, left-click an enemy room → WeaponTargetRequest; any click ends the mode.
 *   - Right-click a weapon box → WeaponPowerRequest(off); right-click elsewhere cancels targeting.
 *
 * Orders are executed by WeaponCommandSystem. The targeting mode itself is UI state in the
 * `Targeting` resource (WeaponBarRenderSystem highlights the selected box).
 */
export class TargetingSystem {
  private readonly input: IInput;
  private readonly renderer: IRenderer;

  constructor(input: IInput, renderer: IRenderer) {
    this.input    = input;
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const targeting = world.resource(Targeting);
    const weapons   = playerWeapons(world);
    // A weapon that was sold, destroyed or unequipped cannot stay selected.
    if (targeting.selectedWeapon !== null && !weapons.some((w) => w.entity === targeting.selectedWeapon)) {
      targeting.selectedWeapon = null;
    }
    const hovered = this.weaponUnderMouse(weapons);

    this.updateCursor(world, hovered, targeting.selectedWeapon !== null);

    if (this.input.isMouseJustPressed(2)) {
      if (hovered !== null) {
        world.emit(WeaponPowerRequest, { weaponEntity: hovered.entity, on: false });
        if (targeting.selectedWeapon === hovered.entity) targeting.selectedWeapon = null;
        this.input.consumeMouse(2);
      } else if (targeting.selectedWeapon !== null) {
        // The right-click meant "cancel" and must not also send the selected crew somewhere.
        targeting.selectedWeapon = null;
        this.input.consumeMouse(2);
      }
      return;
    }

    if (!this.input.isMouseJustPressed(0)) return;

    if (hovered !== null) {
      if (!hovered.weapon.userPowered) {
        // The power-on click does not enter targeting mode.
        world.emit(WeaponPowerRequest, { weaponEntity: hovered.entity, on: true });
      } else {
        const wasIdle = targeting.selectedWeapon === null;
        targeting.selectedWeapon = targeting.selectedWeapon === hovered.entity ? null : hovered.entity;
        if (wasIdle && targeting.selectedWeapon !== null) {
          enqueueTutorial(world, 'tut_target_select',
            'Targeting active! Click on a room inside the enemy ship to set it as the target.',
            'INFO');
        }
      }
      this.input.consumeMouse(0);
      return;
    }

    if (targeting.selectedWeapon !== null) {
      const mouse = this.input.getMousePosition();
      const room  = this.enemyRoomAt(world, mouse.x, mouse.y);
      if (room !== null) {
        world.emit(WeaponTargetRequest, { weaponEntity: targeting.selectedWeapon, roomEntity: room });
      }
      // Hit or miss, the click belonged to targeting: leave the mode, crew selection must not react.
      targeting.selectedWeapon = null;
      this.input.consumeMouse(0);
    }
  }

  private updateCursor(world: IWorld, hovered: PlayerWeapon | null, targetingActive: boolean): void {
    if (targetingActive) {
      this.input.setCursor('crosshair');
    } else if (hovered !== null) {
      const usable = hovered.weapon.userPowered || canPowerWeapon(world, hovered.weapon);
      this.input.setCursor(usable ? 'pointer' : 'not-allowed');
    }
  }

  private weaponUnderMouse(weapons: PlayerWeapon[]): PlayerWeapon | null {
    const { width, height } = this.renderer.getCanvasSize();
    const bar   = computeWeaponBar(weapons.length, width, height);
    const mouse = this.input.getMousePosition();
    for (let i = 0; i < weapons.length; i++) {
      const bx = bar.startX + i * (WEAPON_BOX_W + WEAPON_BOX_MARGIN);
      if (mouse.x >= bx && mouse.x <= bx + WEAPON_BOX_W &&
          mouse.y >= bar.y && mouse.y <= bar.y + WEAPON_BOX_H) {
        return weapons[i];
      }
    }
    return null;
  }

  private enemyRoomAt(world: IWorld, mx: number, my: number): Entity | null {
    const enemy = findEnemyShip(world);
    if (enemy === null) return null;
    for (const entity of ownedBy(world, enemy.entity, [Room, Position])) {
      const pos  = world.get(entity, Position);
      const room = world.get(entity, Room);
      if (pos === undefined || room === undefined) continue;
      if (mx >= pos.x && mx < pos.x + room.width * TILE_SIZE &&
          my >= pos.y && my < pos.y + room.height * TILE_SIZE) {
        return entity;
      }
    }
    return null;
  }
}
