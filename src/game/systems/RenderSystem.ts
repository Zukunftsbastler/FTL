import { UIRenderer } from '../../engine/ui/UIRenderer';
import { BackgroundRenderSystem } from './render/BackgroundRenderSystem';
import { CombatFxRenderSystem } from './render/CombatFxRenderSystem';
import { CombatHudLayout } from './render/CombatHudLayout';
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
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { CombatSystem } from './CombatSystem';
import type { PowerSystem } from './PowerSystem';
import type { ProjectileSystem } from './ProjectileSystem';
import type { TargetingSystem } from './TargetingSystem';

/**
 * Draws the combat scene by running the render layers in a fixed order (back to front).
 * Each layer is its own system in ./render/ — change a layer there, change the order here.
 * Read-only: no layer mutates game state (they only register tutorial UI anchors).
 */
export class RenderSystem {
  private readonly renderer: IRenderer;
  private readonly hudLayout = new CombatHudLayout();

  // ── World layers ──
  private readonly background: BackgroundRenderSystem;
  private readonly hulls:      HullRenderSystem;
  private readonly rooms:      RoomRenderSystem;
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
  private readonly tooltips:   TooltipRenderSystem;

  constructor(
    renderer: IRenderer,
    input: IInput,
    targeting: TargetingSystem,
    projectiles: ProjectileSystem,
    combat: CombatSystem,
    power: PowerSystem,
  ) {
    this.renderer   = renderer;
    this.background = new BackgroundRenderSystem(renderer);
    this.hulls      = new HullRenderSystem(renderer);
    this.rooms      = new RoomRenderSystem(renderer, projectiles);
    this.doors      = new DoorRenderSystem(renderer);
    this.crew       = new CrewRenderSystem(renderer);
    this.drones     = new DroneRenderSystem(renderer);
    this.combatFx   = new CombatFxRenderSystem(renderer, combat, projectiles);
    this.shields    = new ShieldRenderSystem(renderer, projectiles);
    this.topBar     = new TopBarRenderSystem(renderer, this.hudLayout);
    this.roster     = new CrewRosterRenderSystem(renderer);
    this.powerPanel = new PowerPanelRenderSystem(renderer, input, power);
    this.skillSheet = new CrewSkillSheetRenderSystem(renderer);
    this.weaponBar  = new WeaponBarRenderSystem(renderer, targeting, power);
    this.tooltips   = new TooltipRenderSystem(renderer, input, targeting, power);
  }

  update(world: IWorld): void {
    const { width, height } = this.renderer.getCanvasSize();
    const hud = this.hudLayout.solve(width, height);

    // ── World, back to front ──
    this.background.update();
    this.hulls.update(world);
    this.rooms.update(world);
    this.doors.update(world);
    this.crew.update(world);
    this.drones.update(world);
    this.combatFx.update(world);
    this.shields.update(world);

    // ── HUD: panel frames first, then their content ──
    UIRenderer.renderTree(this.renderer.getContext(), hud);
    this.topBar.update(world);
    this.roster.update(world);
    this.powerPanel.update(world);
    this.skillSheet.update(world);
    this.weaponBar.update(world);
    this.tooltips.update(world);
  }
}
