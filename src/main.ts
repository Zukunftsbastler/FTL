import { AssetLoader } from './utils/AssetLoader';
import { Input } from './engine/Input';
import { Renderer } from './engine/Renderer';
import { Time } from './engine/Time';
import { World } from './engine/World';
import { RenderSystem } from './game/systems/RenderSystem';
import { SelectionSystem } from './game/systems/SelectionSystem';
import { MovementSystem } from './game/systems/MovementSystem';
import { PowerSystem } from './game/systems/PowerSystem';
import { DoorSystem } from './game/systems/DoorSystem';
import { OxygenSystem } from './game/systems/OxygenSystem';
import { CrewSystem } from './game/systems/CrewSystem';
import { TargetingSystem } from './game/systems/TargetingSystem';
import { CombatSystem } from './game/systems/CombatSystem';
import { ProjectileSystem } from './game/systems/ProjectileSystem';
import { ManningSystem } from './game/systems/ManningSystem';
import { RepairSystem } from './game/systems/RepairSystem';
import { ShieldSystem } from './game/systems/ShieldSystem';
import { EvasionSystem } from './game/systems/EvasionSystem';
import { CloakingSystem } from './game/systems/CloakingSystem';
import { TeleportSystem } from './game/systems/TeleportSystem';
import { EnemyAISystem } from './game/systems/EnemyAISystem';
import { VictorySystem } from './game/systems/VictorySystem';
import { JumpSystem } from './game/systems/JumpSystem';
import { UpgradeSystem } from './game/systems/UpgradeSystem';
import { EventSystem } from './game/systems/EventSystem';
import { MapSystem } from './game/systems/MapSystem';
import { SectorMapSystem } from './game/systems/SectorMapSystem';
import { SectorGenerator }  from './game/world/SectorGenerator';
import type { SectorNode }   from './game/data/SectorNode';
import { ZoltanPowerSystem } from './game/systems/ZoltanPowerSystem';
import { AugmentSystem } from './game/systems/AugmentSystem';
import { HazardSystem } from './game/systems/HazardSystem';
import { DroneControlSystem } from './game/systems/DroneControlSystem';
import { HangarSystem }   from './game/systems/HangarSystem';
import { TutorialSystem } from './game/systems/TutorialSystem';
import { ParticleSystem } from './game/systems/ParticleSystem';
import { ShipFactory } from './game/world/ShipFactory';
import { ShipLayoutSystem } from './game/systems/ShipLayoutSystem';
import { computeGridSize, computeSafeZone, computeShipOrigin } from './game/logic/CombatLayout';
import type { SafeZone } from './game/logic/CombatLayout';
import { StoreGenerator } from './game/world/StoreGenerator';
import { EnemyScaler } from './game/logic/EnemyScaler';
import { pregenerateExplosions } from './game/vfx/ExplosionGenerator';
import { pregenerateShields } from './game/vfx/ShieldGenerator';
import { ExplosionSystem } from './game/systems/ExplosionSystem';
import { ExplosionRenderSystem } from './game/systems/ExplosionRenderSystem';
import { ProjectileRenderSystem } from './game/systems/ProjectileRenderSystem';
import { Pathfinder } from './utils/Pathfinder';
import { PlanetGenerator } from './game/world/PlanetGenerator';
import type { PlanetTheme } from './game/world/PlanetGenerator';
import type { GameState } from './engine/GameState';
import { GameStateData } from './engine/GameState';
import type { ShipTemplate } from './game/data/ShipTemplate';
import type { WeaponTemplate } from './game/data/WeaponTemplate';
import type { WeaponType } from './game/data/WeaponType';
import type { EventTemplate } from './game/data/EventTemplate';
import type { AugmentTemplate } from './game/data/AugmentTemplate';
import type { CrewRaceStats } from './game/data/CrewRaceStats';
import type { DroneTemplate } from './game/data/DroneTemplate';
import type { SectorTemplate } from './game/data/SectorTemplate';
import type { StoryTemplate } from './game/data/StoryTemplate';
import type { EventReward } from './game/data/EventTemplate';
import type { CrewRace } from './game/data/CrewRace';
import type { CrewClass } from './game/data/CrewClass';
import type { CrewComponent } from './game/components/CrewComponent';
import type { FactionComponent } from './game/components/FactionComponent';
import type { OwnerComponent } from './game/components/OwnerComponent';
import type { ShipComponent } from './game/components/ShipComponent';
import type { SystemComponent } from './game/components/SystemComponent';
import type { WeaponComponent } from './game/components/WeaponComponent';
import type { RoomComponent } from './game/components/RoomComponent';

// ── Canvas Setup ─────────────────────────────────────────────────────────────

const canvas = document.getElementById('game-canvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('main: #game-canvas is missing or not a <canvas>.');
}

const ctx = canvas.getContext('2d');
if (ctx === null) {
  throw new Error('main: failed to acquire 2D rendering context.');
}

// ── Engine Singletons ─────────────────────────────────────────────────────────

const renderer = new Renderer(ctx);

/** Fits the canvas to the window at the screen's pixel density (sharp on Retina). */
function resizeCanvas(): void {
  renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
const world    = new World();
const input    = new Input(canvas);

// ── Asset Helpers ─────────────────────────────────────────────────────────────

function generatePlaceholderAssets(): Promise<void> {
  const SIZE = 32;
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width  = SIZE;
  tmpCanvas.height = SIZE;

  const tmpCtx = tmpCanvas.getContext('2d');
  if (tmpCtx === null) {
    return Promise.reject(new Error('generatePlaceholderAssets: failed to get 2D context.'));
  }

  tmpCtx.fillStyle   = '#00ccff';
  tmpCtx.fillRect(0, 0, SIZE, SIZE);
  tmpCtx.strokeStyle = '#ffffff';
  tmpCtx.lineWidth   = 2;
  tmpCtx.strokeRect(1, 1, SIZE - 2, SIZE - 2);

  return AssetLoader.loadImage('cursor-sprite', tmpCanvas.toDataURL());
}

// ── Initialisation & Game Loop ────────────────────────────────────────────────

async function init(): Promise<void> {
  // ── Pre-load phase ──────────────────────────────────────────────────────────
  await Promise.all([
    generatePlaceholderAssets(),
    AssetLoader.loadJSON<ShipTemplate[]>('ships',       '/data/ships.json'),
    AssetLoader.loadJSON<WeaponTemplate[]>('weapons',   '/data/weapons.json'),
    AssetLoader.loadJSON<EventTemplate[]>('events',     '/data/events.json'),
    AssetLoader.loadJSON<CrewRaceStats[]>('crew_stats', '/data/crew_stats.json'),
    AssetLoader.loadJSON<AugmentTemplate[]>('augments', '/data/augments.json'),
    AssetLoader.loadJSON<DroneTemplate[]>('drones',     '/data/drones.json'),
    AssetLoader.loadJSON<SectorTemplate[]>('sectors',           '/data/sectors.json'),
    // ── Narrative campaigns (one file per story) ──────────────────────────────
    AssetLoader.loadJSON<StoryTemplate>('story_quarantine',   '/data/stories/story_quarantine.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_baddies',      '/data/stories/story_baddies.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_simulation',   '/data/stories/story_simulation.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_relativity',   '/data/stories/story_relativity.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_trojan',       '/data/stories/story_trojan.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_bait',         '/data/stories/story_bait.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_omelas',       '/data/stories/story_omelas.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_paradox',      '/data/stories/story_paradox.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_zoo',          '/data/stories/story_zoo.json'),
    AssetLoader.loadJSON<StoryTemplate>('story_amnesia',      '/data/stories/story_amnesia.json'),
  ]);

  // ── Planet generation helper ──────────────────────────────────────────────────
  const PLANET_THEMES: PlanetTheme[] = ['TERRA', 'LAVA', 'ICE', 'DESERT', 'GAS'];
  function randomPlanet(): void {
    const theme = PLANET_THEMES[Math.floor(Math.random() * PLANET_THEMES.length)];
    GameStateData.cachedPlanet = PlanetGenerator.generatePlanet(
      theme,
      300,
      Math.floor(Math.random() * 999983),
    );
    GameStateData.planetTheme = theme;
  }

  // ── Explosion spritesheet pre-generation ──────────────────────────────────────
  // Pre-render all explosion types into cached 2D spritesheets once at startup.
  pregenerateExplosions();

  // ── Shield texture pre-generation ─────────────────────────────────────────────
  // Pre-render hex-grid shield sprites for PLAYER and ENEMY factions once at startup.
  pregenerateShields();

  // ── Combat layout ───────────────────────────────────────────────────────────
  // HUD sizes and ship placement live in CombatLayout (shared with RenderSystem).
  function currentSafeZone(): SafeZone {
    const { width, height } = renderer.getCanvasSize();
    return computeSafeZone(width, height);
  }

  /**
   * First equipped player weapon of the given type, with its display name and the UI anchor
   * id RenderSystem registers for its weapon box. Null if the player has none.
   */
  function findPlayerWeapon(type: WeaponType): { name: string; anchorId: string } | null {
    const templates = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
    for (const entity of world.query(['Weapon', 'Owner'])) {
      const owner   = world.getComponent<OwnerComponent>(entity, 'Owner');
      const faction = world.getComponent<FactionComponent>(owner?.shipEntity ?? -1, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      const weapon   = world.getComponent<WeaponComponent>(entity, 'Weapon');
      const template = templates.find((t) => t.id === weapon?.templateId);
      if (weapon === undefined || template?.type !== type) continue;
      return { name: template.name, anchorId: `weapon_${weapon.templateId}` };
    }
    return null;
  }

  // ── Entity setup ────────────────────────────────────────────────────────────

  // Pathfinder — initialized to kestrel_a as placeholder; updated by startNewRun.
  const allShips = AssetLoader.getJSON<ShipTemplate[]>('ships');
  if (allShips === undefined) throw new Error('main: ships JSON missing after load.');
  const kestrelTpl = allShips.find((s) => s.id === 'kestrel_a');
  if (kestrelTpl === undefined) throw new Error('main: kestrel_a template not found.');
  let pathfinder = new Pathfinder(kestrelTpl.rooms, kestrelTpl.doors);

  // ── State machine ────────────────────────────────────────────────────────────
  let currentState: GameState = 'HANGAR';

  function enterCombat(shipTemplateId = 'rebel_a'): void {
    // Clean up any lingering enemy ship from a previous encounter (e.g., after FTL escape).
    victorySystem.destroyEnemyShip(world);
    droneControlSystem.recallPlayerDrones(world); // drones return on every jump
    victorySystem.reset();

    // Reset player FTL charge so each encounter starts fresh.
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      const ship = world.getComponent<ShipComponent>(entity, 'Ship');
      if (ship !== undefined) ship.ftlCharge = 0;
      break;
    }

    // Scale the enemy template based on the current sector.
    const allShipsData   = AssetLoader.getJSON<ShipTemplate[]>('ships');
    const allWeaponsData = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
    const rawEnemy = allShipsData?.find((s) => s.id === shipTemplateId);
    const scaledTemplate = rawEnemy !== undefined
      ? EnemyScaler.scaleEnemy(rawEnemy, GameStateData.sectorNumber, allWeaponsData)
      : undefined;

    // Spawn at the layout position for the real ship size; ShipLayoutSystem keeps it there.
    const enemyRooms  = scaledTemplate?.rooms ?? rawEnemy?.rooms ?? [];
    const enemyOrigin = computeShipOrigin('ENEMY', computeGridSize(enemyRooms), currentSafeZone());
    ShipFactory.spawnShip(world, shipTemplateId, enemyOrigin.x, enemyOrigin.y, 'ENEMY', scaledTemplate);
    // Clear any stale weapon targets left over from a previous combat session.
    for (const entity of world.query(['Weapon'])) {
      const weapon = world.getComponent<WeaponComponent>(entity, 'Weapon');
      if (weapon !== undefined) weapon.targetRoomEntity = undefined;
    }

    // weapon_pre_igniter: player weapons start fully charged.
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      const ship = world.getComponent<ShipComponent>(entity, 'Ship');
      if (ship?.augments.includes('weapon_pre_igniter') !== true) break;
      for (const wEntity of world.query(['Weapon', 'Owner'])) {
        const ownerComp = world.getComponent<OwnerComponent>(wEntity, 'Owner');
        if (ownerComp?.shipEntity !== entity) continue;
        const weapon = world.getComponent<WeaponComponent>(wEntity, 'Weapon');
        if (weapon !== undefined) weapon.charge = weapon.maxCharge;
      }
      break;
    }

    // ── Chained combat tutorial sequence ─────────────────────────────────────
    // Each step is enqueued so the player sees them one at a time in order,
    // even though enterCombat runs only once per encounter.
    TutorialSystem.enqueueTutorial('tut_combat_start',
      'Hostile ship detected! Combat has begun. Press SPACE at any time to pause — use it freely to issue orders without time pressure.',
      'WARNING');
    TutorialSystem.enqueueTutorial('tut_weapon_power_1',
      'Your weapons are inactive. You must have sufficient reactor power allocated to the WEAPONS system before you can activate them.',
      'INFO', 'systems');
    TutorialSystem.enqueueTutorial('tut_weapon_power_2',
      'To route power: Left-click (LMB) on a weapon to power it on. Right-click (RMB) to remove power. Note that weapons require different amounts of power.',
      'INFO', 'weapons');

    // If the player just equipped a new weapon, spotlight it in this combat.
    if (GameStateData.tutorialNewlyEquippedWeaponId !== null) {
      const newWepId = GameStateData.tutorialNewlyEquippedWeaponId;
      GameStateData.tutorialNewlyEquippedWeaponId = null;
      TutorialSystem.enqueueTutorial('tut_equipped_combat',
        'Your newly equipped weapon is now available in the weapons panel. Power it up (LMB) to use it in this fight!',
        'INFO', `weapon_${newWepId}`);
    }

    currentState = 'COMBAT';
  }

  /**
   * Applies all side-effects of an EventReward WITHOUT transitioning state.
   * Used both by applyEventReward (→ STAR_MAP) and as onInstantReward before combat.
   */
  function applyRewardEffects(reward: EventReward): void {
    // ── Find player ship root ──────────────────────────────────────────────
    let playerShipEntity: number | undefined;
    let ship: ShipComponent | undefined;
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      playerShipEntity = entity;
      ship = world.getComponent<ShipComponent>(entity, 'Ship');
      break;
    }
    if (ship === undefined || playerShipEntity === undefined) return;

    // ── Ship resources ─────────────────────────────────────────────────────
    if (reward.scrap !== undefined) {
      // scrap_recovery_arm: 10% more scrap per stack.
      const armCount = ship.augments.filter((a) => a === 'scrap_recovery_arm').length;
      const scrapMult = 1.0 + armCount * 0.1;
      ship.scrap = Math.max(0, ship.scrap + Math.round(reward.scrap * scrapMult));
    }
    if (reward.fuel       !== undefined) ship.fuel       += reward.fuel;
    if (reward.missiles   !== undefined) ship.missiles   += reward.missiles;
    if (reward.hullRepair !== undefined) {
      ship.currentHull = Math.min(ship.maxHull, Math.max(0, ship.currentHull + reward.hullRepair));
    }
    if (reward.weaponId !== undefined) {
      ship.cargoWeapons.push(reward.weaponId);
      // Track first loot for the equip tutorial.
      if (GameStateData.tutorialFirstLootWeaponId === null) {
        GameStateData.tutorialFirstLootWeaponId = reward.weaponId;
      }
    }

    // ── Crew gain ──────────────────────────────────────────────────────────
    if (reward.crewMember === true) {
      const races:   CrewRace[]  = ['HUMAN', 'ENGI', 'MANTIS'];
      const classes: CrewClass[] = ['ENGINEER', 'GUNNER', 'PILOT', 'SECURITY'];
      const names    = ['Ally', 'Crest', 'Dorn', 'Exa', 'Fyra'];
      ShipFactory.spawnCrewMember(world, {
        name:      names[Math.floor(Math.random() * names.length)],
        race:      races[Math.floor(Math.random() * races.length)],
        crewClass: classes[Math.floor(Math.random() * classes.length)],
        skills:    { piloting: 0, engineering: 0, gunnery: 0, repair: 0, combat: 0 },
        roomId:    0,
      }, playerShipEntity);
    }

    // ── Crew loss ──────────────────────────────────────────────────────────
    if (reward.loseCrewMember === true) {
      const pool: number[] = [];
      for (const e of world.query(['Crew', 'Owner'])) {
        const o = world.getComponent<OwnerComponent>(e, 'Owner');
        if (o?.shipEntity === playerShipEntity) pool.push(e);
      }
      if (pool.length > 0) {
        world.destroyEntity(pool[Math.floor(Math.random() * pool.length)]);
      }
    }

    // ── Crew damage ────────────────────────────────────────────────────────
    if (reward.crewDamage !== undefined) {
      const pool: number[] = [];
      for (const e of world.query(['Crew', 'Owner'])) {
        const o = world.getComponent<OwnerComponent>(e, 'Owner');
        if (o?.shipEntity === playerShipEntity) pool.push(e);
      }
      if (pool.length > 0) {
        const target = pool[Math.floor(Math.random() * pool.length)];
        const crew = world.getComponent<CrewComponent>(target, 'Crew');
        if (crew !== undefined) {
          crew.health -= reward.crewDamage;
          if (crew.health <= 0) world.destroyEntity(target);
        }
      }
    }

    // ── System damage ──────────────────────────────────────────────────────
    if (reward.systemDamage !== undefined) {
      for (const [sysType, amount] of Object.entries(reward.systemDamage)) {
        for (const e of world.query(['System', 'Owner'])) {
          const o = world.getComponent<OwnerComponent>(e, 'Owner');
          if (o?.shipEntity !== playerShipEntity) continue;
          const sys = world.getComponent<SystemComponent>(e, 'System');
          if (sys?.type === sysType) { sys.damageAmount += amount; break; }
        }
      }
    }

    // ── Map / rebel fleet effects ──────────────────────────────────────────
    if (reward.revealMap        === true)      mapSystem.revealAllNodes();
    if (reward.delayRebels      !== undefined) mapSystem.delayRebels(reward.delayRebels);
    if (reward.fleetAdvancement !== undefined) mapSystem.advanceRebels(reward.fleetAdvancement);
  }

  /**
   * Applies an EventReward and transitions to STAR_MAP (or GAME_OVER if hull reaches 0).
   * Called by the onReward callback from EventSystem.
   */
  function applyEventReward(reward: EventReward): void {
    applyRewardEffects(reward);
    // Check if hull damage caused by the event is lethal.
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      const ship = world.getComponent<ShipComponent>(entity, 'Ship');
      if (ship !== undefined && ship.currentHull <= 0) {
        currentState = 'GAME_OVER';
        return;
      }
      break;
    }
    currentState = 'STAR_MAP';
  }

  /**
   * Applies the combat reward to the player ship, optionally spawns a new crew member,
   * destroys the enemy ship, and transitions to the Star Map.
   */
  function applyRewardAndJump(): void {
    const reward = victorySystem.getReward();
    if (reward === null) return;

    // Apply resources to player ship.
    const playerShipEntities = world.query(['Ship', 'Faction']);
    for (const entity of playerShipEntities) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      const ship = world.getComponent<ShipComponent>(entity, 'Ship');
      if (ship === undefined) break;
      ship.scrap      += reward.scrap;
      ship.fuel       += reward.fuel;
      ship.missiles   += reward.missiles;
      ship.droneParts += reward.droneParts;
      if (reward.weaponId !== undefined) {
        ship.cargoWeapons.push(reward.weaponId);
        // Track first loot for the equip tutorial.
        if (GameStateData.tutorialFirstLootWeaponId === null) {
          GameStateData.tutorialFirstLootWeaponId = reward.weaponId;
        }
      }
      // Spawn new crew if the reward includes one.
      if (reward.newCrew !== undefined) {
        ShipFactory.spawnCrewMember(world, reward.newCrew, entity);
      }
      break;
    }

    victorySystem.destroyEnemyShip(world);
    droneControlSystem.recallPlayerDrones(world); // drones return on every jump
    currentState = 'STAR_MAP';
  }

  /**
   * Initializes a fresh run with the given player ship.
   * Called when the player clicks LAUNCH in the Hangar.
   */
  function startNewRun(shipId: string): void {
    // Clear what a previous run left behind (after Game Over the enemy ship is still there).
    victorySystem.reset();
    victorySystem.destroyEnemyShip(world);
    droneControlSystem.recallPlayerDrones(world);
    mapSystem.resetForNewRun();
    GameStateData.currentStore                  = null;
    GameStateData.tutorialFirstLootWeaponId     = null;
    GameStateData.tutorialNewlyEquippedWeaponId = null;

    // Destroy any existing player ship and owned entities.
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      for (const owned of world.query(['Owner'])) {
        const owner = world.getComponent<OwnerComponent>(owned, 'Owner');
        if (owner?.shipEntity === entity) world.destroyEntity(owned);
      }
      world.destroyEntity(entity);
      break;
    }

    // Reset narrative state.
    GameStateData.narrativeFlags         = [];
    GameStateData.activeQuests           = [];
    GameStateData.jumpsInCurrentSector   = 0;
    GameStateData.sectorNumber           = 1;
    GameStateData.distanceToExit         = 99;
    GameStateData.currentSectorNodeId    = 0;

    // Random story selection.
    const storyPool = [
      'story_quarantine', 'story_baddies', 'story_simulation', 'story_relativity',
      'story_trojan',     'story_bait',    'story_omelas',     'story_paradox',
      'story_zoo',        'story_amnesia',
    ];
    GameStateData.currentStoryId =
      storyPool[Math.floor(Math.random() * storyPool.length)];

    // Sector tree.
    const sectorsForRun = AssetLoader.getJSON<SectorTemplate[]>('sectors') ?? [];
    GameStateData.sectorTree = SectorGenerator.generate(sectorsForRun);

    // Planet.
    randomPlanet();

    // Rebuild pathfinder for the chosen ship and update MovementSystem.
    const allShipsForRun = AssetLoader.getJSON<ShipTemplate[]>('ships') ?? [];
    const shipTpl = allShipsForRun.find((s) => s.id === shipId);
    if (shipTpl !== undefined) {
      pathfinder = new Pathfinder(shipTpl.rooms, shipTpl.doors);
      movementSystem.setPathfinder(pathfinder);
    }

    // Compute player ship spawn position (ShipLayoutSystem keeps it centred afterwards).
    const playerOrigin = computeShipOrigin('PLAYER', computeGridSize(shipTpl?.rooms ?? []), currentSafeZone());

    // Spawn the player ship.
    ShipFactory.spawnShip(world, shipId, playerOrigin.x, playerOrigin.y, 'PLAYER');
    GameStateData.playerShipTemplateId = shipId;

    // Apply difficulty-based starting resource bonuses.
    for (const entity of world.query(['Ship', 'Faction'])) {
      const faction = world.getComponent<FactionComponent>(entity, 'Faction');
      if (faction?.id !== 'PLAYER') continue;
      const ship = world.getComponent<ShipComponent>(entity, 'Ship');
      if (ship !== undefined) {
        const diff = GameStateData.difficulty;
        ship.scrap      += diff === 'EASY' ? 30 : diff === 'NORMAL' ? 10 : 0;
        ship.fuel       += diff === 'EASY' ? 15 : diff === 'NORMAL' ? 10 : 10;
        ship.missiles   += diff === 'EASY' ? 15 : diff === 'NORMAL' ? 10 : 5;
        ship.droneParts += diff === 'EASY' ? 10 : diff === 'NORMAL' ? 5  : 0;
      }
      break;
    }

    // Reset combat state.
    victorySystem.reset();
    isPaused = false;

    // Fire intro event immediately if the active story has one;
    // otherwise transition straight to the star map.
    const launchStoryId = GameStateData.currentStoryId;
    const launchStory   = launchStoryId !== null
      ? AssetLoader.getJSON<StoryTemplate>(launchStoryId)
      : undefined;

    if (launchStory?.introEvent !== undefined &&
        eventSystem.loadEvent(launchStory.introEvent)) {
      // Mark as seen so NarrativeSystem.intercept() won't re-fire it on the first jump.
      const introFlag = `__intro_${launchStoryId}`;
      if (!GameStateData.narrativeFlags.includes(introFlag)) {
        GameStateData.narrativeFlags.push(introFlag);
      }
      currentState = 'EVENT';
    } else {
      currentState = 'STAR_MAP';
    }
  }

  // ── Systems ─────────────────────────────────────────────────────────────────

  const targetingSystem      = new TargetingSystem(input, renderer);
  const combatSystem         = new CombatSystem();
  const projectileSystem     = new ProjectileSystem();
  const particleSystem          = new ParticleSystem(renderer);
  const explosionSystem         = new ExplosionSystem();
  const explosionRenderSystem   = new ExplosionRenderSystem(renderer);
  const projectileRenderSystem  = new ProjectileRenderSystem(renderer);
  const victorySystem      = new VictorySystem();
  const shipLayoutSystem   = new ShipLayoutSystem();
  const jumpSystem         = new JumpSystem(input, renderer, () => {
    droneControlSystem.recallPlayerDrones(world); // FTL escape: drones return to the ship
    currentState = 'STAR_MAP';
  });
  const upgradeSystem      = new UpgradeSystem();
  const eventSystem        = new EventSystem();
  const mapSystem          = new MapSystem();
  const sectorMapSystem    = new SectorMapSystem();
  const renderSystem       = new RenderSystem(renderer, targetingSystem, input, projectileSystem);
  const selectionSystem    = new SelectionSystem(input);
  const movementSystem     = new MovementSystem(input, pathfinder);
  const powerSystem        = new PowerSystem(input, renderer);
  const doorSystem         = new DoorSystem(input);
  const oxygenSystem       = new OxygenSystem();
  const crewSystem         = new CrewSystem();
  const manningSystem      = new ManningSystem();
  const repairSystem       = new RepairSystem();
  const shieldSystem       = new ShieldSystem();
  const evasionSystem      = new EvasionSystem();
  const cloakingSystem     = new CloakingSystem(input);
  const teleportSystem     = new TeleportSystem(input);
  const enemyAISystem      = new EnemyAISystem();
  const zoltanPowerSystem  = new ZoltanPowerSystem();
  const augmentSystem      = new AugmentSystem();
  const hazardSystem       = new HazardSystem(mapSystem);
  const droneControlSystem = new DroneControlSystem(input);
  const hangarSystem       = new HangarSystem();
  // TutorialSystem is all-static — no instantiation needed.

  /** Tracks player system entities that had damageAmount > 0 last frame. */
  const damagedSystemsLastFrame = new Set<number>();

  // Inject CombatSystem into RenderSystem so beam displays can be drawn.
  renderSystem.setCombatSystem(combatSystem);
  // Inject PowerSystem into RenderSystem so the system power panel can be drawn.
  renderSystem.setPowerSystem(powerSystem);
  // Inject ParticleSystem into ProjectileSystem so impacts spawn spark bursts.
  projectileSystem.setParticleSystem(particleSystem);
  // Inject ExplosionSystem into ProjectileSystem so direct hits spawn explosions.
  projectileSystem.setExplosionSystem(explosionSystem);

  // ── Game Loop ───────────────────────────────────────────────────────────────

  let lastTimestamp: number = performance.now();
  let isPaused = false;

  function gameLoop(timestamp: number): void {
    // An open tutorial modal is blocking: it handles its button and swallows every click
    // before any other system can read the mouse this frame.
    TutorialSystem.handleInput(renderer, input);

    // Moving the window to a screen with a different pixel density fires no resize event.
    if ((window.devicePixelRatio || 1) !== renderer.getPixelRatio()) resizeCanvas();

    // Re-centre ships after a window resize (no-op while the canvas size is unchanged).
    const canvasSize = renderer.getCanvasSize();
    shipLayoutSystem.update(world, canvasSize.width, canvasSize.height);

    // Space toggles tactical pause — only meaningful during combat.
    if (currentState === 'COMBAT' && input.isKeyJustPressed('Space')) {
      isPaused = !isPaused;
    }
    // Produce dt=0 while paused so all timer-driven logic naturally freezes.
    // Always advance lastTimestamp to prevent a large spike when unpausing.
    if (isPaused || GameStateData.tutorialActive) {
      Time.tick(lastTimestamp, lastTimestamp);
    } else {
      Time.tick(timestamp, lastTimestamp);
    }
    lastTimestamp = timestamp;

    if (currentState === 'HANGAR') {
      // ── Hangar (main menu / ship selection) ──────────────────────────────
      renderer.clear('#000814');
      hangarSystem.draw(renderer, input, (shipId) => {
        startNewRun(shipId);
      });

    } else if (currentState === 'STAR_MAP') {
      // ── Star Map ─────────────────────────────────────────────────────────────
      // Oxygen equalization and crew suffocation still apply on the map
      // so that open airlocks or fire-damaged rooms continue to affect crew.
      oxygenSystem.update(world);
      crewSystem.update(world);

      const { width } = renderer.getCanvasSize();
      renderer.clear('#00000f');

      renderer.drawText('STAR MAP', width / 2, 55, '28px monospace', '#aaccff', 'center');
      renderer.drawText('Click a connected node to jump (costs 1 Fuel)', width / 2, 80, '12px monospace', '#445566', 'center');

      // ── Tutorial triggers (fire once per run, Rebel Fleet first) ───────────
      TutorialSystem.showTutorial('tut_fleet',
        'The Rebel Fleet is pursuing you. The red zone on the map shows their advance. If they catch you, combat is unavoidable — keep moving!',
        'WARNING', 'fleet');
      TutorialSystem.showTutorial('tut_here_1',
        'You are here.',
        'INFO', 'current_node');
      TutorialSystem.showTutorial('tut_here_2',
        'Click on a nearby location to travel there. This will cost 1 fuel.',
        'INFO', 'current_node');
      // First-loot tutorial: point player to the Ship Menu.
      if (GameStateData.tutorialFirstLootWeaponId !== null) {
        TutorialSystem.showTutorial('tut_loot_ship_menu',
          'You picked up a new weapon! Open the Ship Menu (⚙ SHIP button) to equip it.',
          'INFO', 'ship_menu');
      }

      // Upgrades are only available from the Store — no map-level shortcut button.

      // Map graph — handles node click detection internally.
      mapSystem.drawStarMap(renderer, input, world, {
        onCombat: (shipId) => { enterCombat(shipId); },
        onEvent:  (eventId) => {
          if (eventId !== undefined) {
            eventSystem.loadEvent(eventId);
          } else {
            eventSystem.loadRandomEvent();
          }
          currentState = 'EVENT';
        },
        onStore: () => {
          GameStateData.currentStore = StoreGenerator.generateStore(world, GameStateData.sectorNumber);
          currentState = 'STORE';
        },
        onShip:  () => { currentState = 'UPGRADE'; },
        onExit: () => {
          // Transition to sector selection instead of jumping directly.
          currentState = 'SECTOR_MAP_SELECTION';
        },
      });

    } else if (currentState === 'SECTOR_MAP_SELECTION') {
      // ── Sector Selection ──────────────────────────────────────────────────
      sectorMapSystem.draw(renderer, input, (node: SectorNode, template: SectorTemplate) => {
        // Player chose a sector — advance the game state.
        GameStateData.currentSectorNodeId = node.id;
        GameStateData.sectorNumber        = node.level;
        const { width: sw, height: sh } = renderer.getCanvasSize();
        mapSystem.nextSectorWithTemplate(template, sw, sh);
        randomPlanet();
        currentState = 'STAR_MAP';
      });

    } else if (currentState === 'COMBAT') {
      // ── Combat ───────────────────────────────────────────────────────────────
      // Reset cursor to default; systems will override it based on hover context.
      input.setCursor('default');
      renderer.clear('#000000');

      // Logic systems.
      // Click order matters: every system consumes the clicks it handles, so HUD and
      // targeting come first and the "click into the ship" systems (doors, selection,
      // movement) only see clicks nobody else claimed.
      targetingSystem.update(world);    // weapon boxes + targeting mode (left/right-click)
      powerSystem.update(world);        // power panel (left/right-click)
      doorSystem.update(world);         // toggle own doors (left-click)
      selectionSystem.update(world);    // crew selection (left-click)
      movementSystem.update(world);     // crew movement (right-click + A*)
      teleportSystem.update(world);     // crew teleportation 'T' key
      droneControlSystem.update(world); // drone activation ('D') + drone AI
      zoltanPowerSystem.update(world);  // Zoltan +1 free power to occupied room system
      evasionSystem.update(world);      // reset evasion + ENGINES power baseline (incl. Zoltan)
      manningSystem.update(world);      // manning buffs (charge rate, crew evasion bonus)
      augmentSystem.update(world);      // passive augment effects (automated_reloader, medbots)
      cloakingSystem.update(world);     // cloak activation + evasion bonus + freeze enemy charges
      hazardSystem.update(world);       // environmental hazards (asteroids, flares, ion, nebula)
      shieldSystem.update(world);       // shield recharge + max-layer updates (incl. Zoltan)
      if (!isPaused) enemyAISystem.update(world); // assign targets to charged enemy weapons
      combatSystem.update(world);       // weapon charging + projectile spawning + beam fire
      projectileSystem.update(world);   // advance projectiles, shield check, damage
      explosionSystem.update(world);    // tick explosion ages, destroy expired entities
      oxygenSystem.update(world);       // O2 regen / decay / equalization + Lanius drain
      crewSystem.update(world);         // suffocation damage (racial multipliers)
      repairSystem.update(world);       // system repair + medbay healing (racial repair speed)

      // ── Reactive weapon/shield tutorial triggers ─────────────────────────
      // Weapon names and anchors come from what the player actually has equipped.
      if (projectileSystem.getAndClearLaserCollapsedEnemyShield()) {
        const laser   = findPlayerWeapon('LASER');
        const missile = findPlayerWeapon('MISSILE');
        TutorialSystem.enqueueTutorial('tut_shield_hit',
          'Lasers do NOT pierce shields — they only deactivate them temporarily. The enemy\'s shields will recharge after a few seconds.',
          'INFO');
        if (laser !== null && missile !== null) {
          TutorialSystem.enqueueTutorial('tut_switch_laser_off',
            `Deactivate the ${laser.name} for now. Right-click (RMB) on its weapon box to power it down.`,
            'INFO', laser.anchorId);
          TutorialSystem.enqueueTutorial('tut_switch_artemis_on',
            `The shield is down — activate the ${missile.name} instead. Left-click (LMB) on it to power it on.`,
            'INFO', missile.anchorId);
          TutorialSystem.enqueueTutorial('tut_missile_target',
            `Now click the ${missile.name} again (LMB) to activate its targeting system.`,
            'INFO', missile.anchorId);
          TutorialSystem.enqueueTutorial('tut_missile_aim',
            'Select an enemy room to target. Tip: Aim for the SHIELDS room to prevent them from recharging!',
            'INFO');
        }
      }
      if (projectileSystem.getAndClearPlayerMissileHitEnemy()) {
        const laser   = findPlayerWeapon('LASER');
        const missile = findPlayerWeapon('MISSILE');
        TutorialSystem.enqueueTutorial('tut_missile_ammo',
          'Missiles use limited ammo! Check your MSL supply — once it runs out you cannot fire missiles.',
          'WARNING', 'msl_counter');
        if (laser !== null && missile !== null) {
          TutorialSystem.enqueueTutorial('tut_switch_back',
            'The enemy shield is down and the path is clear. Consider switching back to your laser to conserve missiles.',
            'INFO');
          TutorialSystem.enqueueTutorial('tut_laser_instructions',
            `Deactivate the ${missile.name} (RMB), then activate the ${laser.name} (LMB) and target an enemy room to resume firing.`,
            'INFO', laser.anchorId);
        }
      }

      // ── Hazard tutorial triggers ──────────────────────────────────────────
      for (const entity of world.query(['Room', 'Owner'])) {
        const ownerComp = world.getComponent<OwnerComponent>(entity, 'Owner');
        const faction   = world.getComponent<FactionComponent>(ownerComp?.shipEntity ?? -1, 'Faction');
        if (faction?.id !== 'PLAYER') continue;
        const room = world.getComponent<RoomComponent>(entity, 'Room');
        if (room?.hasFire)   TutorialSystem.showTutorial('tut_fire',
          'Fire detected! It will destroy systems and consume oxygen. Send crew to extinguish it, or open airlocks to vent the oxygen and smother the flames.',
          'CRITICAL');
        if (room?.hasBreach) TutorialSystem.showTutorial('tut_breach',
          'Hull Breach! Your ship is venting oxygen to space. Send a crew member to the breached room to repair it immediately.',
          'CRITICAL');
      }
      for (const entity of world.query(['System', 'Owner'])) {
        const ownerComp = world.getComponent<OwnerComponent>(entity, 'Owner');
        const faction   = world.getComponent<FactionComponent>(ownerComp?.shipEntity ?? -1, 'Faction');
        if (faction?.id !== 'PLAYER') continue;
        const sys = world.getComponent<SystemComponent>(entity, 'System');
        if (sys !== undefined && sys.damageAmount > 0) TutorialSystem.showTutorial('tut_damage',
          'System damaged! It is operating at reduced capacity. Right-click the system\'s room with a selected crew member to begin repairs.',
          'WARNING', 'systems');
      }

      // FTL charged tutorial.
      for (const entity of world.query(['Ship', 'Faction'])) {
        const faction = world.getComponent<FactionComponent>(entity, 'Faction');
        if (faction?.id !== 'PLAYER') continue;
        const ship = world.getComponent<ShipComponent>(entity, 'Ship');
        if (ship !== undefined && ship.ftlCharge >= 1.0) {
          TutorialSystem.showTutorial('tut_ftl_ready',
            'FTL drive fully charged! Click the FTL button (top right) to attempt an emergency escape from this fight.',
            'INFO', 'ftl_button');
        }
        break;
      }

      // Repaired system tutorial.
      for (const entity of world.query(['System', 'Owner'])) {
        const ownerComp2 = world.getComponent<OwnerComponent>(entity, 'Owner');
        const fac2 = world.getComponent<FactionComponent>(ownerComp2?.shipEntity ?? -1, 'Faction');
        if (fac2?.id !== 'PLAYER') continue;
        const sys2 = world.getComponent<SystemComponent>(entity, 'System');
        if (sys2 === undefined) continue;
        if (sys2.damageAmount > 0) {
          damagedSystemsLastFrame.add(entity);
        } else if (damagedSystemsLastFrame.has(entity)) {
          damagedSystemsLastFrame.delete(entity);
          TutorialSystem.showTutorial('tut_repaired',
            'System repaired! Remember — repaired systems do NOT power themselves back on. Use the power panel to reallocate reactor power to restore them.',
            'INFO', 'systems');
        }
      }

      // Render all layers.
      renderSystem.update(world);
      // Render in-flight projectiles with neon/trail VFX.
      projectileRenderSystem.update(world);
      // Render noise-dissolve explosions on top of the world scene.
      explosionRenderSystem.update(world);
      // Render particle bursts on top of the world scene.
      particleSystem.update();
      // FTL drive charging + escape button overlay (always visible during combat).
      jumpSystem.update(world);

      // Draw pause overlay on top of the scene when paused.
      if (isPaused) {
        const { width: cw, height: ch } = renderer.getCanvasSize();
        renderer.drawRect(0, 0, cw, ch, 'rgba(0,0,0,0.45)', true);
        renderer.drawText('PAUSED', cw / 2, ch / 2, '48px monospace', '#ffffff', 'center');
        renderer.drawText('SPACE to resume', cw / 2, ch / 2 + 44, '16px monospace', '#aaaaaa', 'center');
      }

      // Check for end-of-combat conditions (runs after render so the last frame is shown).
      const combatResult = victorySystem.checkCombatEnd(world);
      if (combatResult === 'VICTORY') {
        currentState = 'VICTORY';
      } else if (combatResult === 'GAME_OVER') {
        currentState = 'GAME_OVER';
      }

    } else if (currentState === 'VICTORY') {
      // ── Victory overlay on top of frozen combat scene ─────────────────────
      renderer.clear('#000000');
      renderSystem.update(world);
      victorySystem.drawVictory(renderer, input, applyRewardAndJump);

    } else if (currentState === 'GAME_OVER') {
      // ── Game Over screen ──────────────────────────────────────────────────
      const restart = victorySystem.drawGameOver(renderer, input);
      if (restart) {
        // Back to ship selection; startNewRun resets world and run state on launch.
        isPaused     = false;
        currentState = 'HANGAR';
      }

    } else if (currentState === 'EVENT') {
      // ── Narrative Event screen ─────────────────────────────────────────────
      renderer.clear('#020810');
      eventSystem.drawEventScreen(renderer, input, world, {
        onCombat:        (shipId) => { enterCombat(shipId); },
        onReward:        (reward) => { applyEventReward(reward); },
        onInstantReward: (reward) => { applyRewardEffects(reward); },
        onNextEvent:     (id)     => { eventSystem.loadEvent(id); },
        onStore:         ()       => {
          GameStateData.currentStore = StoreGenerator.generateStore(world, GameStateData.sectorNumber);
          currentState = 'STORE';
        },
        onContinue:      ()       => { currentState = 'STAR_MAP'; },
      });

    } else if (currentState === 'UPGRADE') {
      // ── Ship overview — star map visible behind translucent overlay ───────
      const { width: uw, height: uh } = renderer.getCanvasSize();
      renderer.clear('#00000f');
      mapSystem.drawStarMap(renderer, input, world, {
        onCombat: () => {}, onEvent: () => {}, onStore: () => {}, onExit: () => {},
      }, { interactive: false });
      renderer.drawRect(0, 0, uw, uh, 'rgba(0,0,0,0.65)', true);
      TutorialSystem.showTutorial('tut_upgrades',
        'This is your Ship Overview: check your systems and equip or unequip weapons. System upgrades are bought with Scrap at Stores. NOTE: Upgrading a system does NOT provide the reactor power needed to run it — upgrade your reactor as well to avoid unpowered systems.',
        'INFO');
      // First-loot tutorial: point player to the cargo weapon row.
      if (GameStateData.tutorialFirstLootWeaponId !== null) {
        TutorialSystem.showTutorial('tut_loot_cargo_equip',
          'This is your newly acquired weapon. Click EQUIP to install it in a weapon slot.',
          'INFO', 'cargo_weapon_first');
      }
      upgradeSystem.drawUpgradeScreen(world, renderer, input, () => {
        currentState = 'STAR_MAP';
      });

    } else if (currentState === 'STORE') {
      // ── Store — star map visible behind translucent overlay ───────────────
      const { width: sw, height: sh } = renderer.getCanvasSize();
      renderer.clear('#00000f');
      mapSystem.drawStarMap(renderer, input, world, {
        onCombat: () => {}, onEvent: () => {}, onStore: () => {}, onExit: () => {},
      }, { interactive: false });
      renderer.drawRect(0, 0, sw, sh, 'rgba(0,0,0,0.65)', true);
      upgradeSystem.drawStoreScreen(
        world, renderer, input,
        () => { GameStateData.currentStore = null; currentState = 'STAR_MAP'; },
        () => { currentState = 'UPGRADE'; },
      );
    }

    // Tutorial Director — overlays everything; must render before input.update().
    TutorialSystem.draw(renderer, input);

    // Flush "just pressed" — last, so every system above can read this frame's events.
    input.update();

    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
}

init().catch((err: unknown) => console.error('[main] Initialisation failed:', err));
