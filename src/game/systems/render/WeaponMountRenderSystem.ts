import { Time } from '../../../engine/Time';
import { TILE_SIZE } from '../../constants';
import { hullSpecOf } from '../../art/HullStyle';
import { shipHardpoints } from '../../art/ShipHull';
import { WEAPON_ART } from '../../art/ArtPalette';
import { weaponAccentColor, type WeaponArtState } from '../../art/WeaponArt';
import { drawWeaponMounted } from '../../art/ArtSprites';
import { Cloak } from '../../components/CloakComponent';
import { Faction } from '../../components/FactionComponent';
import { Position } from '../../components/PositionComponent';
import { Room, type RoomComponent } from '../../components/RoomComponent';
import { Ship } from '../../components/ShipComponent';
import { Weapon, type WeaponComponent } from '../../components/WeaponComponent';
import { WeaponFired } from '../../events/WeaponFiredEvent';
import { ownedBy } from '../../logic/ShipQueries';
import type { Entity } from '../../../engine/Entity';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

/** Duration of mechanical kickback & muzzle flash after firing (s). */
const RECOIL_DURATION = 0.22;
/** Maximum kickback along the barrel axis (px). */
const RECOIL_DISTANCE = 5;
/** Scale of mounted weapons on the hull relative to WEAPON_ART_W × WEAPON_ART_H. */
const MOUNT_SCALE = 0.78;

/**
 * Draws every ship's actually equipped weapons on its hull hardpoints (slots 0–3), for both
 * player and enemy ships. Reflects power state, charge glow, recoil kickback and muzzle flash.
 */
export class WeaponMountRenderSystem {
  private readonly renderer: IRenderer;
  /** Remaining recoil time (s) per weapon entity. */
  private readonly recoil = new Map<Entity, number>();

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const dt = Time.deltaTime;
    for (const ev of world.read(WeaponFired)) {
      this.recoil.set(ev.weaponEntity, RECOIL_DURATION);
    }
    for (const [e, t] of this.recoil) {
      const next = t - dt;
      if (next <= 0) this.recoil.delete(e);
      else this.recoil.set(e, next);
    }

    const ctx = this.renderer.getContext();
    for (const shipEntity of world.query([Ship, Faction])) {
      const ship    = world.get(shipEntity, Ship);
      const faction = world.get(shipEntity, Faction);
      if (ship === undefined || faction === undefined) continue;

      const rooms: RoomComponent[] = [];
      let originX = Infinity, originY = Infinity;
      for (const e of ownedBy(world, shipEntity, [Room, Position])) {
        const room = world.get(e, Room);
        const pos  = world.get(e, Position);
        if (room === undefined || pos === undefined) continue;
        rooms.push(room);
        originX = Math.min(originX, pos.x - room.x * TILE_SIZE);
        originY = Math.min(originY, pos.y - room.y * TILE_SIZE);
      }
      if (rooms.length === 0) continue;

      const weapons: Array<[Entity, WeaponComponent]> = [];
      for (const e of ownedBy(world, shipEntity, [Weapon])) {
        const w = world.get(e, Weapon);
        if (w !== undefined) weapons.push([e, w]);
      }
      if (weapons.length === 0) continue;
      weapons.sort(([a], [b]) => a - b);

      const spec = hullSpecOf(ship.id, faction.id);
      const hardpoints = shipHardpoints(rooms, spec, originX, originY);
      const cloaked = world.get(shipEntity, Cloak)?.isActive === true;

      if (cloaked) { ctx.save(); ctx.globalAlpha = 0.45; }

      weapons.forEach(([wEntity, weapon], i) => {
        const hp = hardpoints[i];
        if (hp === undefined) return;
        const chargeFrac = weapon.maxCharge > 0 ? Math.min(1, weapon.charge / weapon.maxCharge) : 0;
        const state: WeaponArtState = !weapon.isPowered ? 'off' : chargeFrac >= 1 ? 'ready' : 'lit';
        const rem = this.recoil.get(wEntity) ?? 0;
        const kick = rem > 0 ? Math.sin((rem / RECOIL_DURATION) * Math.PI) * RECOIL_DISTANCE : 0;

        drawWeaponMounted(this.renderer, weapon.templateId, state, hp, MOUNT_SCALE, kick);

        // Subtle continuous charge-up glow on the muzzle tip while charging / ready.
        if (weapon.isPowered && chargeFrac > 0.15) {
          const accent = weaponAccentColor(weapon.templateId);
          const mx = hp.muzzleX - hp.facing * kick;
          const my = hp.muzzleY;
          ctx.save();
          ctx.globalAlpha = (cloaked ? 0.35 : 0.75) * chargeFrac;
          this.renderer.drawCircle(mx, my, 2 + chargeFrac * 3.5, accent, true);
          ctx.restore();
        }

        // Crisp muzzle flash right on discharge.
        if (rem > RECOIL_DURATION * 0.55) {
          const accent = weaponAccentColor(weapon.templateId);
          const flashFrac = (rem - RECOIL_DURATION * 0.55) / (RECOIL_DURATION * 0.45);
          ctx.save();
          ctx.globalAlpha = flashFrac * 0.9;
          this.renderer.drawCircle(hp.muzzleX, hp.muzzleY, 5 + flashFrac * 6, accent, true);
          this.renderer.drawCircle(hp.muzzleX, hp.muzzleY, 2 + flashFrac * 3, WEAPON_ART.muzzleCore, true);
          ctx.restore();
        }
      });

      if (cloaked) ctx.restore();
    }
  }
}
