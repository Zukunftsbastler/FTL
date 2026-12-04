import { BackgroundRenderSystem } from './render/BackgroundRenderSystem';
import { CombatFxRenderSystem } from './render/CombatFxRenderSystem';
import { CrewRenderSystem } from './render/CrewRenderSystem';
import { CrewRosterRenderSystem } from './render/CrewRosterRenderSystem';
import { CrewSkillSheetRenderSystem } from './render/CrewSkillSheetRenderSystem';
import { DoorRenderSystem } from './render/DoorRenderSystem';
import { DroneRenderSystem } from './render/DroneRenderSystem';
import { HullRenderSystem } from './render/HullRenderSystem';
import { PowerPanelRenderSystem } from './render/PowerPanelRenderSystem';
import { RoomRenderSystem } from './render/RoomRenderSystem';
import { ShieldRenderSystem } from './render/ShieldRenderSystem';
import { TooltipRenderSystem } from './render/TooltipRenderSystem';
import { TopBarRenderSystem } from './render/TopBarRenderSystem';
import { WeaponBarRenderSystem } from './render/WeaponBarRenderSystem';
import { DroneRackRenderSystem } from './render/DroneRackRenderSystem';
import { WeaponMountRenderSystem } from './render/WeaponMountRenderSystem';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';

/**
 * Draws the combat scene by running the render layers in a fixed order (back to front).
 * Each layer is its own system in ./render/ — change a layer there, change the order here.
 * Read-only: no layer mutates game state (they only register tutorial UI anchors).
 */
export class RenderSystem {
  // ── World layers ──
  private readonly background:   BackgroundRenderSystem;
  private readonly hulls:        HullRenderSystem;
  private readonly weaponMounts: WeaponMountRenderSystem;
  private readonly rooms:        RoomRenderSystem;
  private readonly doors:      DoorRenderSystem;
  private readonly crew:       CrewRenderSystem;
  private readonly drones:     DroneRenderSystem;
  private readonly combatFx:   CombatFxRenderSystem;
  private readonly shields:    ShieldRenderSystem;
  // ── HUD layers ──
  private readonly topBar:     TopBarRenderSystem;
  private readonly roster:     CrewRosterRenderSystem;
  private readonly powerPanel: PowerPanelRenderSystem;
  private readonly skillSheet: CrewSkillSheetRenderSystem;
  private readonly weaponBar:  WeaponBarRenderSystem;
  private readonly droneRack:  DroneRackRenderSystem;
  private readonly tooltips:   TooltipRenderSystem;

  constructor(
    renderer: IRenderer,
    input: IInput,
  ) {
    this.background   = new BackgroundRenderSystem(renderer);
    this.hulls        = new HullRenderSystem(renderer);
    this.weaponMounts = new WeaponMountRenderSystem(renderer);
    this.rooms        = new RoomRenderSystem(renderer);
    this.doors      = new DoorRenderSystem(renderer);
    this.crew       = new CrewRenderSystem(renderer);
    this.drones     = new DroneRenderSystem(renderer);
    this.combatFx   = new CombatFxRenderSystem(renderer);
    this.shields    = new ShieldRenderSystem(renderer);
    this.topBar     = new TopBarRenderSystem(renderer);
    this.roster     = new CrewRosterRenderSystem(renderer);
    this.powerPanel = new PowerPanelRenderSystem(renderer, input);
    this.skillSheet = new CrewSkillSheetRenderSystem(renderer);
    this.weaponBar  = new WeaponBarRenderSystem(renderer);
    this.droneRack  = new DroneRackRenderSystem(renderer);
    this.tooltips   = new TooltipRenderSystem(renderer, input);
  }

  update(world: IWorld): void {
    // ── World, back to front ──
    this.background.update(world);
    this.hulls.update(world);
    this.weaponMounts.update(world);
    this.rooms.update(world);
    this.doors.update(world);
    this.crew.update(world);
    this.drones.update(world);
    this.combatFx.update(world);
    this.shields.update(world);

    // ── HUD: plates that grow out of the screen edges (logic/CombatHud) ──
    this.topBar.update(world);
    this.roster.update(world);
    this.powerPanel.update(world);
    this.skillSheet.update(world);
    this.weaponBar.update(world);
    this.droneRack.update(world);
    this.tooltips.update(world);
  }
}
