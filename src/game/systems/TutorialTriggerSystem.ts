import { AssetLoader } from '../../utils/AssetLoader';
import { findPlayerShip } from '../logic/ShipQueries';
import { enqueueTutorial, showTutorial } from '../logic/Tutorials';
import { Faction } from '../components/FactionComponent';
import { Owner } from '../components/OwnerComponent';
import { Room } from '../components/RoomComponent';
import { System } from '../components/SystemComponent';
import { Weapon } from '../components/WeaponComponent';
import { RoomHit } from '../events/RoomHitEvent';
import { ShieldHit } from '../events/ShieldHitEvent';
import { WeaponPowerRequest } from '../intents/WeaponPowerRequest';
import { WeaponTargetRequest } from '../intents/WeaponTargetRequest';
import { Run } from '../resources/RunState';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { WeaponTemplate } from '../data/WeaponTemplate';
import type { WeaponType } from '../data/WeaponType';

/**
 * Decides WHEN a tutorial modal appears; TutorialSystem decides how it is shown.
 * All tutorial texts that react to game situations live here, one method per scene.
 * (TargetingSystem still opens the targeting-mode hint, which is pure UI state.)
 */
export class TutorialTriggerSystem {
  /** Player system entities that were damaged last frame — detects "just repaired". */
  private readonly damagedLastFrame = new Set<Entity>();

  /** Called once when a fight begins. Steps are queued and shown one after another. */
  onCombatStart(world: IWorld): void {
    const run = world.resource(Run);
    this.damagedLastFrame.clear();
    enqueueTutorial(world, 'tut_combat_start',
      'Hostile ship detected! Combat has begun. Press SPACE at any time to pause — use it freely to issue orders without time pressure.',
      'WARNING');
    enqueueTutorial(world, 'tut_weapon_power_1',
      'Your weapons are inactive. You must have sufficient reactor power allocated to the WEAPONS system before you can activate them.',
      'INFO', 'systems');
    enqueueTutorial(world, 'tut_weapon_power_2',
      'To route power: Left-click (LMB) on a weapon to power it on. Right-click (RMB) to remove power. Note that weapons require different amounts of power.',
      'INFO', 'weapons');

    // If the player just equipped a new weapon, spotlight it in this fight.
    const newWeaponId = run.tutorialNewlyEquippedWeaponId;
    if (newWeaponId !== null) {
      run.tutorialNewlyEquippedWeaponId = null;
      enqueueTutorial(world, 'tut_equipped_combat',
        'Your newly equipped weapon is now available in the weapons panel. Power it up (LMB) to use it in this fight!',
        'INFO', `weapon_${newWeaponId}`);
    }
  }

  /** Per-frame combat triggers. Run after the simulation systems. */
  updateCombat(world: IWorld): void {
    this.orderTriggers(world);
    this.weaponTriggers(world);
    this.hazardTriggers(world);
    this.systemTriggers(world);

    const player = findPlayerShip(world);
    if (player !== null && player.ship.ftlCharge >= 1.0) {
      showTutorial(world, 'tut_ftl_ready',
        'FTL drive fully charged! Click the FTL button (top right) to attempt an emergency escape from this fight.',
        'INFO', 'ftl_button');
    }
  }

  /** Star map triggers (shown once per session, Rebel Fleet first). */
  updateStarMap(world: IWorld): void {
    showTutorial(world, 'tut_fleet',
      'The Rebel Fleet is pursuing you. The red zone on the map shows their advance. If they catch you, combat is unavoidable — keep moving!',
      'WARNING', 'fleet');
    showTutorial(world, 'tut_here_1', 'You are here.', 'INFO', 'current_node');
    showTutorial(world, 'tut_here_2',
      'Click on a nearby location to travel there. This will cost 1 fuel.',
      'INFO', 'current_node');
    if (world.resource(Run).tutorialFirstLootWeaponId !== null) {
      showTutorial(world, 'tut_loot_ship_menu',
        'You picked up a new weapon! Open the Ship Menu (⚙ SHIP button) to equip it.',
        'INFO', 'ship_menu');
    }
  }

  /** Ship Overview triggers. */
  updateShipOverview(world: IWorld): void {
    showTutorial(world, 'tut_upgrades',
      'This is your Ship Overview: check your systems and equip or unequip weapons. System upgrades are bought with Scrap at Stores. NOTE: Upgrading a system does NOT provide the reactor power needed to run it — upgrade your reactor as well to avoid unpowered systems.',
      'INFO');
    if (world.resource(Run).tutorialFirstLootWeaponId !== null) {
      showTutorial(world, 'tut_loot_cargo_equip',
        'This is your newly acquired weapon. Click EQUIP to install it in a weapon slot.',
        'INFO', 'cargo_weapon_first');
    }
  }

  // ── Combat helpers ──────────────────────────────────────────────────────────

  /** Reactions to the player's weapon orders (run after WeaponCommandSystem executed them). */
  private orderTriggers(world: IWorld): void {
    const poweredOn = world.read(WeaponPowerRequest)
      .some((req) => req.on && world.get(req.weaponEntity, Weapon)?.userPowered === true);
    if (poweredOn) {
      enqueueTutorial(world, 'tut_weapon_activate',
        'Weapon powered on! Click it again (LMB) to activate its targeting system and select an enemy room to fire at.',
        'INFO', 'weapons');
    }
    if (world.read(WeaponTargetRequest).length > 0) {
      showTutorial(world, 'tut_sensors',
        'Room targeted. Upgrading your Sensors system reveals enemy crew positions so you can target occupied rooms for maximum crew damage.',
        'INFO');
    }
  }

  /** Shield/missile lessons. Weapon names and anchors come from what is actually equipped. */
  private weaponTriggers(world: IWorld): void {
    const laserCollapsedEnemyShield = world.read(ShieldHit).some((hit) =>
      hit.fromPlayer && hit.weaponType === 'LASER' && hit.layersLeft === 0 && this.isEnemyShip(world, hit.shipEntity));
    const missileHitEnemy = world.read(RoomHit).some((hit) =>
      hit.fromPlayer && hit.weaponType === 'MISSILE' && this.isEnemyShip(world, hit.shipEntity));

    if (laserCollapsedEnemyShield) {
      const laser   = this.findPlayerWeapon(world, 'LASER');
      const missile = this.findPlayerWeapon(world, 'MISSILE');
      enqueueTutorial(world, 'tut_shield_hit',
        'Lasers do NOT pierce shields — they only deactivate them temporarily. The enemy\'s shields will recharge after a few seconds.',
        'INFO');
      if (laser !== null && missile !== null) {
        enqueueTutorial(world, 'tut_switch_laser_off',
          `Deactivate the ${laser.name} for now. Right-click (RMB) on its weapon box to power it down.`,
          'INFO', laser.anchorId);
        enqueueTutorial(world, 'tut_switch_artemis_on',
          `The shield is down — activate the ${missile.name} instead. Left-click (LMB) on it to power it on.`,
          'INFO', missile.anchorId);
        enqueueTutorial(world, 'tut_missile_target',
          `Now click the ${missile.name} again (LMB) to activate its targeting system.`,
          'INFO', missile.anchorId);
        enqueueTutorial(world, 'tut_missile_aim',
          'Select an enemy room to target. Tip: Aim for the SHIELDS room to prevent them from recharging!',
          'INFO');
      }
    }
    if (missileHitEnemy) {
      const laser   = this.findPlayerWeapon(world, 'LASER');
      const missile = this.findPlayerWeapon(world, 'MISSILE');
      enqueueTutorial(world, 'tut_missile_ammo',
        'Missiles use limited ammo! Check your MSL supply — once it runs out you cannot fire missiles.',
        'WARNING', 'msl_counter');
      if (laser !== null && missile !== null) {
        enqueueTutorial(world, 'tut_switch_back',
          'The enemy shield is down and the path is clear. Consider switching back to your laser to conserve missiles.',
          'INFO');
        enqueueTutorial(world, 'tut_laser_instructions',
          `Deactivate the ${missile.name} (RMB), then activate the ${laser.name} (LMB) and target an enemy room to resume firing.`,
          'INFO', laser.anchorId);
      }
    }
  }

  private hazardTriggers(world: IWorld): void {
    for (const entity of world.query([Room, Owner])) {
      if (!this.isPlayerOwned(world, entity)) continue;
      const room = world.get(entity, Room);
      if (room?.hasFire === true) showTutorial(world, 'tut_fire',
        'Fire detected! It will destroy systems and consume oxygen. Send crew to extinguish it, or open airlocks to vent the oxygen and smother the flames.',
        'CRITICAL');
      if (room?.hasBreach === true) showTutorial(world, 'tut_breach',
        'Hull Breach! Your ship is venting oxygen to space. Send a crew member to the breached room to repair it immediately.',
        'CRITICAL');
    }
  }

  /** "System damaged" and "system repaired" lessons. */
  private systemTriggers(world: IWorld): void {
    for (const entity of world.query([System, Owner])) {
      if (!this.isPlayerOwned(world, entity)) continue;
      const sys = world.get(entity, System);
      if (sys === undefined) continue;

      if (sys.damageAmount > 0) {
        this.damagedLastFrame.add(entity);
        showTutorial(world, 'tut_damage',
          'System damaged! It is operating at reduced capacity. Right-click the system\'s room with a selected crew member to begin repairs.',
          'WARNING', 'systems');
      } else if (this.damagedLastFrame.delete(entity)) {
        showTutorial(world, 'tut_repaired',
          'System repaired! Remember — repaired systems do NOT power themselves back on. Use the power panel to reallocate reactor power to restore them.',
          'INFO', 'systems');
      }
    }
  }

  private isEnemyShip(world: IWorld, shipEntity: Entity): boolean {
    return world.get(shipEntity, Faction)?.id === 'ENEMY';
  }

  private isPlayerOwned(world: IWorld, entity: Entity): boolean {
    const owner = world.get(entity, Owner);
    if (owner === undefined) return false;
    return world.get(owner.shipEntity, Faction)?.id === 'PLAYER';
  }

  /**
   * First equipped player weapon of the given type, with its display name and the UI anchor
   * id RenderSystem registers for its weapon box. Null if the player has none.
   */
  private findPlayerWeapon(world: IWorld, type: WeaponType): { name: string; anchorId: string } | null {
    const templates = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
    for (const entity of world.query([Weapon, Owner])) {
      if (!this.isPlayerOwned(world, entity)) continue;
      const weapon   = world.get(entity, Weapon);
      const template = templates.find((t) => t.id === weapon?.templateId);
      if (weapon === undefined || template?.type !== type) continue;
      return { name: template.name, anchorId: `weapon_${weapon.templateId}` };
    }
    return null;
  }
}
