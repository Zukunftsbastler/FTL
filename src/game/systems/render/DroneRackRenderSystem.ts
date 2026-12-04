import { COLOR, PIP, font } from '../../../engine/ui/Theme';
import { chamferedRect, drawPlate } from '../../art/HudArt';
import { drawDrone } from '../../art/ArtSprites';
import { Drone, type DroneComponent } from '../../components/DroneComponent';
import { System } from '../../components/SystemComponent';
import { playerConsole, playerRack } from '../../logic/PlayerHud';
import { findPlayerShip, ownedBy } from '../../logic/ShipQueries';
import { systemPower } from '../../logic/SystemPower';
import type { IRenderer } from '../../../engine/IRenderer';
import type { IWorld } from '../../../engine/IWorld';

const SLOT_W = 112;
const SLOT_H = 56;
const SLOT_GAP = 8;
const BAR_SIZE = 9;
const NAME_FONT = font('xs', 'bold');

const DRONE_SLOTS: ReadonlyArray<{ id: string; label: string; type: DroneComponent['droneType']; powerCost: number }> = [
  { id: 'combat_drone_1',   label: 'COMBAT I', type: 'EXTERNAL_COMBAT',  powerCost: 2 },
  { id: 'sys_repair_drone', label: 'REPAIR',   type: 'INTERNAL_SUPPORT', powerCost: 1 },
];

/**
 * Compact Drone Rack attached to the right of the Weapon Rack whenever the player has
 * DRONE_CONTROL installed. Shows each drone schematic SVG, power pips, and ACTIVE / [D] state.
 */
export class DroneRackRenderSystem {
  private readonly renderer: IRenderer;

  constructor(renderer: IRenderer) {
    this.renderer = renderer;
  }

  update(world: IWorld): void {
    const player = findPlayerShip(world);
    if (player === null) return;
    const hasDroneSys = ownedBy(world, player.entity, [System]).some((e) => world.get(e, System)?.type === 'DRONE_CONTROL');
    if (!hasDroneSys) return;

    const { width, height } = this.renderer.getCanvasSize();
    const console = playerConsole(world, height);
    const { layout: weaponRack, weapons } = playerRack(world, height, console);
    const startX = (weapons.length > 0 ? weaponRack.plate.x + weaponRack.plate.w : console.layout.plate.w) + 8;
    const plateW = 12 + DRONE_SLOTS.length * (SLOT_W + SLOT_GAP) - SLOT_GAP + 20;
    if (startX + plateW > width - 8) return;

    const plateY = height - 96;
    drawPlate(this.renderer, [
      { x: startX, y: plateY }, { x: startX + plateW - 18, y: plateY },
      { x: startX + plateW, y: plateY + 18 }, { x: startX + plateW, y: height + 10 }, { x: startX, y: height + 10 },
    ]);

    const activeIds = new Set<string>();
    for (const e of world.query([Drone])) {
      const d = world.get(e, Drone);
      if (d?.ownerFaction === 'PLAYER') activeIds.add(d.droneId);
    }
    const powerAvail = systemPower(world, player.entity, 'DRONE_CONTROL');

    DRONE_SLOTS.forEach((slot, i) => {
      const sx = startX + 12 + i * (SLOT_W + SLOT_GAP);
      const sy = plateY + 12;
      const active = activeIds.has(slot.id);
      const canDeploy = !active && powerAvail >= slot.powerCost && player.ship.droneParts > 0;

      drawPlate(this.renderer, chamferedRect(sx, sy, SLOT_W, SLOT_H, { tl: 6, br: 6 }), {
        radius: 2,
        border: active ? COLOR.positive : canDeploy ? COLOR.accent : COLOR.divider,
        fillTop: active ? COLOR.insetHover : COLOR.inset,
        fillBottom: COLOR.inset,
      });

      this.renderer.drawText(slot.label, sx + 8, sy + 15, NAME_FONT, active ? COLOR.text : COLOR.textMuted, 'left');
      for (let b = 0; b < slot.powerCost; b++) {
        const bx = sx + SLOT_W - 8 - BAR_SIZE - b * (BAR_SIZE + 2);
        const pip = active ? PIP.powered : PIP.empty;
        this.renderer.drawRect(bx, sy + 6, BAR_SIZE, BAR_SIZE, pip.fill, true);
        this.renderer.drawRect(bx, sy + 6, BAR_SIZE, BAR_SIZE, pip.border, false);
      }

      drawDrone(this.renderer, slot.type, 'PLAYER', sx + 22, sy + 36, 0, 1);
      const status = active ? 'ACTIVE' : canDeploy ? 'DEPLOY [D]' : 'OFFLINE';
      const col    = active ? COLOR.positive : canDeploy ? COLOR.accent : COLOR.textDim;
      this.renderer.drawText(status, sx + SLOT_W - 8, sy + 42, NAME_FONT, col, 'right');
    });
  }
}
