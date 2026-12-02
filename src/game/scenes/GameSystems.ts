import { AssetLoader } from '../../utils/AssetLoader';
import { Pathfinder } from '../../utils/Pathfinder';
import { AugmentSystem } from '../systems/AugmentSystem';
import { CloakingSystem } from '../systems/CloakingSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { CrewSystem } from '../systems/CrewSystem';
import { DoorSystem } from '../systems/DoorSystem';
import { DroneControlSystem } from '../systems/DroneControlSystem';
import { EnemyAISystem } from '../systems/EnemyAISystem';
import { EvasionSystem } from '../systems/EvasionSystem';
import { EventSystem } from '../systems/EventSystem';
import { ExplosionRenderSystem } from '../systems/ExplosionRenderSystem';
import { ExplosionSystem } from '../systems/ExplosionSystem';
import { HangarSystem } from '../systems/HangarSystem';
import { HazardSystem } from '../systems/HazardSystem';
import { JumpSystem } from '../systems/JumpSystem';
import { ManningSystem } from '../systems/ManningSystem';
import { MapSystem } from '../systems/MapSystem';
import { MovementSystem } from '../systems/MovementSystem';
import { OxygenSystem } from '../systems/OxygenSystem';
import { ParticleSystem } from '../systems/ParticleSystem';
import { PowerSystem } from '../systems/PowerSystem';
import { ProjectileRenderSystem } from '../systems/ProjectileRenderSystem';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { RenderSystem } from '../systems/RenderSystem';
import { RepairSystem } from '../systems/RepairSystem';
import { SectorMapSystem } from '../systems/SectorMapSystem';
import { SelectionSystem } from '../systems/SelectionSystem';
import { ShieldSystem } from '../systems/ShieldSystem';
import { ShipLayoutSystem } from '../systems/ShipLayoutSystem';
import { TargetingSystem } from '../systems/TargetingSystem';
import { TeleportSystem } from '../systems/TeleportSystem';
import { TutorialTriggerSystem } from '../systems/TutorialTriggerSystem';
import { UpgradeSystem } from '../systems/UpgradeSystem';
import { VictorySystem } from '../systems/VictorySystem';
import { ZoltanPowerSystem } from '../systems/ZoltanPowerSystem';
import type { IInput } from '../../engine/IInput';
import type { IRenderer } from '../../engine/IRenderer';
import type { IWorld } from '../../engine/IWorld';
import type { ShipTemplate } from '../data/ShipTemplate';
import type { SceneRouter } from './SceneRouter';

/**
 * Every system instance of the game. Created once; scenes pick the ones they run.
 * (TutorialSystem is static and not listed.)
 */
export interface GameSystems {
  // ── Input-driven combat systems ──
  readonly targeting:  TargetingSystem;
  readonly power:      PowerSystem;
  readonly doors:      DoorSystem;
  readonly selection:  SelectionSystem;
  readonly movement:   MovementSystem;
  readonly teleport:   TeleportSystem;
  readonly drones:     DroneControlSystem;
  readonly cloaking:   CloakingSystem;
  // ── Simulation ──
  readonly shipLayout: ShipLayoutSystem;
  readonly zoltan:     ZoltanPowerSystem;
  readonly evasion:    EvasionSystem;
  readonly manning:    ManningSystem;
  readonly augments:   AugmentSystem;
  readonly hazards:    HazardSystem;
  readonly shields:    ShieldSystem;
  readonly enemyAI:    EnemyAISystem;
  readonly combat:     CombatSystem;
  readonly projectiles: ProjectileSystem;
  readonly explosions: ExplosionSystem;
  readonly oxygen:     OxygenSystem;
  readonly crew:       CrewSystem;
  readonly repair:     RepairSystem;
  readonly victory:    VictorySystem;
  readonly tutorialTriggers: TutorialTriggerSystem;
  // ── Rendering ──
  readonly render:            RenderSystem;
  readonly projectileRender:  ProjectileRenderSystem;
  readonly explosionRender:   ExplosionRenderSystem;
  readonly particles:         ParticleSystem;
  // ── Screens (draw + input + logic in one, see REVIEW_TASKS P2-3) ──
  readonly jump:      JumpSystem;
  readonly map:       MapSystem;
  readonly sectorMap: SectorMapSystem;
  readonly events:    EventSystem;
  readonly upgrades:  UpgradeSystem;
  readonly hangar:    HangarSystem;
}

/** Composition root: creates all systems and wires the remaining setter injections. */
export function createGameSystems(
  world: IWorld,
  renderer: IRenderer,
  input: IInput,
  router: SceneRouter,
): GameSystems {
  // Placeholder pathfinder until the first run picks a ship (RunSetup replaces it).
  const kestrel = AssetLoader.getJSON<ShipTemplate[]>('ships')?.find((s) => s.id === 'kestrel_a');
  if (kestrel === undefined) throw new Error('createGameSystems: kestrel_a template not found.');

  const targeting   = new TargetingSystem(input, renderer);
  const projectiles = new ProjectileSystem();
  const combat      = new CombatSystem();
  const power       = new PowerSystem(input, renderer);
  const drones      = new DroneControlSystem(input);
  const map         = new MapSystem();
  const particles   = new ParticleSystem(renderer);
  const explosions  = new ExplosionSystem();
  const render      = new RenderSystem(renderer, targeting, input, projectiles);

  render.setCombatSystem(combat);         // beam displays
  render.setPowerSystem(power);           // system power panel
  projectiles.setParticleSystem(particles);   // shield sparks
  projectiles.setExplosionSystem(explosions); // hit explosions

  return {
    targeting,
    power,
    doors:      new DoorSystem(input),
    selection:  new SelectionSystem(input),
    movement:   new MovementSystem(input, new Pathfinder(kestrel.rooms, kestrel.doors)),
    teleport:   new TeleportSystem(input),
    drones,
    cloaking:   new CloakingSystem(input),
    shipLayout: new ShipLayoutSystem(),
    zoltan:     new ZoltanPowerSystem(),
    evasion:    new EvasionSystem(),
    manning:    new ManningSystem(),
    augments:   new AugmentSystem(),
    hazards:    new HazardSystem(map),
    shields:    new ShieldSystem(),
    enemyAI:    new EnemyAISystem(),
    combat,
    projectiles,
    explosions,
    oxygen:     new OxygenSystem(),
    crew:       new CrewSystem(),
    repair:     new RepairSystem(),
    victory:    new VictorySystem(),
    tutorialTriggers: new TutorialTriggerSystem(projectiles),
    render,
    projectileRender: new ProjectileRenderSystem(renderer),
    explosionRender:  new ExplosionRenderSystem(renderer),
    particles,
    jump: new JumpSystem(input, renderer, () => {
      drones.recallPlayerDrones(world); // FTL escape: drones return to the ship
      router.goTo('STAR_MAP');
    }),
    map,
    sectorMap: new SectorMapSystem(),
    events:    new EventSystem(),
    upgrades:  new UpgradeSystem(),
    hangar:    new HangarSystem(),
  };
}
