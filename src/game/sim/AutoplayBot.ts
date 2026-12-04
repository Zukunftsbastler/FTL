import { AssetLoader } from '../../utils/AssetLoader';
import { Boarder } from '../components/BoarderComponent';
import { Cloak } from '../components/CloakComponent';
import { Crew } from '../components/CrewComponent';
import { Drone } from '../components/DroneComponent';
import { Hacking } from '../components/HackingComponent';
import { Pathfinding } from '../components/PathfindingComponent';
import { Position } from '../components/PositionComponent';
import { Projectile } from '../components/ProjectileComponent';
import { Reactor } from '../components/ReactorComponent';
import { Room, type RoomComponent } from '../components/RoomComponent';
import { Selectable } from '../components/SelectableComponent';
import { Shield } from '../components/ShieldComponent';
import { System, type SystemComponent } from '../components/SystemComponent';
import { Teleporter } from '../components/TeleporterComponent';
import { Weapon, type WeaponComponent } from '../components/WeaponComponent';
import { isBlueChoice, isChoiceAvailable } from '../logic/EventChoices';
import { isFinalSector } from '../logic/FinalBattle';
import { playerWeapons } from '../logic/PlayerWeapons';
import { allocatePower, deallocatePower } from '../logic/PowerMath';
import { equipFromCargo, MAX_WEAPONS, unequipToCargo } from '../logic/ShipLoadout';
import { findCrewPath, shipOrigin, tileAt } from '../logic/ShipPaths';
import { crewFaction, findEnemyShip, findPlayerShip, ownedBy } from '../logic/ShipQueries';
import { reactorUpgradeCost, systemUpgradeCost, upgradeReactor, upgradeSystem } from '../logic/ShipUpgrades';
import { distanceToExit, jumpableNodeIds } from '../logic/StarMapGraph';
import { fleetAdvanceMultiplier, REBEL_ADVANCE } from '../logic/StarMapNavigation';
import { buyStoreItem, purchaseBlock, sellEquippedWeapon } from '../logic/StorePurchase';
import { isSubsystem, systemPower } from '../logic/SystemPower';
import { Run } from '../resources/RunState';
import { Settings } from '../resources/Settings';
import type { Entity } from '../../engine/Entity';
import type { IWorld } from '../../engine/IWorld';
import type { EventChoice, EventTemplate } from '../data/EventTemplate';
import type { SectorNode } from '../data/SectorNode';
import type { SectorTemplate } from '../data/SectorTemplate';
import type { StoreItem } from '../data/StoreInventory';
import type { SystemType } from '../data/SystemType';
import type { WeaponTemplate } from '../data/WeaponTemplate';

const TARGET_PRIORITY: readonly SystemType[] = [
  'WEAPONS', 'SHIELDS', 'DRONE_CONTROL', 'CLOAKING', 'PILOTING', 'ENGINES', 'MEDBAY', 'OXYGEN',
];

const REPAIR_PRIORITY: readonly SystemType[] = [
  'SHIELDS', 'WEAPONS', 'OXYGEN', 'PILOTING', 'ENGINES', 'MEDBAY', 'CLOAKING', 'DRONE_CONTROL', 'DOORS',
];

const MAN_PRIORITY: readonly SystemType[] = ['PILOTING', 'WEAPONS', 'ENGINES', 'SHIELDS'];

const PREFERRED_AUGMENTS: Readonly<Record<string, number>> = {
  weapon_pre_igniter:    100,
  automated_reloader:    85,
  scrap_recovery_arm:    75,
  long_ranged_scanners:  70,
  engi_medbot_dispersal: 60,
  stealth_weapons:       55,
};

/**
 * Deterministic heuristic FTL player AI for headless balancing runs (zero LLM tokens).
 * Controls combat power/targeting/crew/cloak, upgrades, store purchases, events and routing.
 */
export class AutoplayBot {
  /** Called periodically during combat (e.g. every 0.5 s of simulated time). */
  stepCombat(world: IWorld): { triggerCloak: boolean; triggerHack: boolean; triggerTeleport: boolean; deployDrone: boolean; flee: boolean } {
    const player = findPlayerShip(world);
    const enemy  = findEnemyShip(world);
    if (player === null) return { triggerCloak: false, triggerHack: false, triggerTeleport: false, deployDrone: false, flee: false };

    this.manageCombatPower(world, player.entity, enemy?.entity ?? null);
    this.manageWeapons(world, player.entity, enemy?.entity ?? null);
    const triggerTeleport = this.manageBoarding(world, player.entity, enemy?.entity ?? null);
    this.manageCrew(world, player.entity, enemy?.entity ?? null);

    const triggerCloak = this.shouldCloak(world, player.entity);
    const triggerHack  = this.shouldHack(world, player.entity, enemy?.entity ?? null);
    const deployDrone  = this.shouldDeployDrone(world, player.entity);
    const flee         = this.shouldFlee(world, player.ship.currentHull, player.ship.maxHull, enemy?.entity ?? null);
    return { triggerCloak, triggerHack, triggerTeleport, deployDrone, flee };
  }

  /** Between jumps: equip better cargo weapons and spend spare scrap on ship upgrades. */
  manageShipBetweenJumps(world: IWorld): number {
    const player = findPlayerShip(world);
    if (player === null) return 0;
    const scrapBefore = player.ship.scrap;

    this.optimizeWeaponLoadout(world);
    this.spendScrapOnUpgrades(world, player.entity);

    return Math.max(0, scrapBefore - player.ship.scrap);
  }

  /** Buys repairs, fuel, weapons, systems and augments in priority order at a Store. */
  shopAtStore(world: IWorld): number {
    const player = findPlayerShip(world);
    const store  = world.resource(Run).currentStore;
    if (player === null || store === null) return 0;

    const scrapBefore = player.ship.scrap;
    const sector = world.resource(Run).sectorNumber;
    const buyIf = (pred: (it: StoreItem) => boolean): void => {
      for (const item of store.items) {
        if (!pred(item)) continue;
        if (purchaseBlock(world, item) === null) buyStoreItem(world, item.id);
      }
    };

    // 1. Emergency hull repair & fuel
    if (player.ship.currentHull < player.ship.maxHull * 0.78) {
      buyIf((it) => it.category === 'RESOURCE' && it.resourceType === 'hull' && player.ship.currentHull < player.ship.maxHull - 1);
    }
    if (player.ship.fuel < 9) {
      buyIf((it) => it.category === 'RESOURCE' && it.resourceType === 'fuel' && player.ship.fuel < 14);
    }

    // 1b. Highest priority on Shieldless ships (e.g. Stealth A): buy SHIELDS immediately!
    const hasShieldsNow = (): boolean =>
      ownedBy(world, player.entity, [System]).some((e) => world.get(e, System)?.type === 'SHIELDS');
    if (!hasShieldsNow()) {
      buyIf((it) => it.category === 'SYSTEM' && it.systemType === 'SHIELDS');
    }
    const shieldReserve = hasShieldsNow() ? 0 : 120;

    // 2. Strong weapons: fill open slots OR upgrade weakest slot when strictly better (e.g. Kestrel B)
    const weaponOffers = store.items
      .filter((it) => it.category === 'WEAPON' && it.weaponId !== undefined && purchaseBlock(world, it) === null)
      .sort((a, b) => this.weaponScore(b.weaponId ?? '') - this.weaponScore(a.weaponId ?? ''));
    for (const offer of weaponOffers) {
      const score = this.weaponScore(offer.weaponId ?? '');
      const totalOwned = playerWeapons(world).length + player.ship.cargoWeapons.length;
      if (totalOwned < MAX_WEAPONS) {
        if (score >= 52 && player.ship.scrap >= offer.price + 12 + shieldReserve) {
          buyStoreItem(world, offer.id);
        }
      } else {
        const equipped = playerWeapons(world).sort(
          (a, b) => this.weaponScore(a.weapon.templateId) - this.weaponScore(b.weapon.templateId),
        );
        const weakest = equipped[0];
        if (weakest !== undefined && score >= this.weaponScore(weakest.weapon.templateId) + 14 && player.ship.scrap >= offer.price + 20 + shieldReserve) {
          if (buyStoreItem(world, offer.id)) {
            sellEquippedWeapon(world, weakest.entity);
            this.optimizeWeaponLoadout(world);
          }
        }
      }
    }

    // 3. Key defensive systems (Shields, Cloaking, Medbay, Drone Control)
    const sysPriority: SystemType[] = ['SHIELDS', 'CLOAKING', 'MEDBAY', 'DRONE_CONTROL'];
    for (const sysType of sysPriority) {
      buyIf((it) => it.category === 'SYSTEM' && it.systemType === sysType && player.ship.scrap >= it.price + 15 + (sysType === 'SHIELDS' ? 0 : shieldReserve));
    }

    // 3b. Hire crew when short-handed (< 3 living crew)
    const livingCrew = ownedBy(world, player.entity, [Crew]).filter((e) => crewFaction(world, e) === 'PLAYER').length;
    if (livingCrew < 3) {
      buyIf((it) => it.category === 'CREW' && player.ship.scrap >= it.price + 25 + shieldReserve);
    }

    // 4. High-value augments
    const augOffers = store.items
      .filter((it) => it.category === 'AUGMENT' && it.augmentId !== undefined && purchaseBlock(world, it) === null)
      .sort((a, b) => (PREFERRED_AUGMENTS[b.augmentId ?? ''] ?? 20) - (PREFERRED_AUGMENTS[a.augmentId ?? ''] ?? 20));
    for (const offer of augOffers) {
      const val = PREFERRED_AUGMENTS[offer.augmentId ?? ''] ?? 20;
      if (val >= 60 && sector <= 7 && player.ship.scrap >= offer.price + 20 + shieldReserve) {
        buyStoreItem(world, offer.id);
      }
    }

    // 5. Top up missiles if using missile weapons & top up fuel/hull
    const usesMissiles = playerWeapons(world).some((w) => (this.weaponTpl(w.weapon.templateId)?.missileCost ?? 0) > 0);
    if (usesMissiles && player.ship.missiles < 6) {
      buyIf((it) => it.category === 'RESOURCE' && it.resourceType === 'missiles');
    }
    if (player.ship.fuel < 12) {
      buyIf((it) => it.category === 'RESOURCE' && it.resourceType === 'fuel' && player.ship.fuel < 15);
    }
    if (player.ship.currentHull < player.ship.maxHull - 3) {
      buyIf((it) => it.category === 'RESOURCE' && it.resourceType === 'hull' && player.ship.currentHull < player.ship.maxHull - 1);
    }

    this.optimizeWeaponLoadout(world);
    return Math.max(0, scrapBefore - player.ship.scrap);
  }

  /** Picks the best available choice for an event. */
  pickEventChoice(world: IWorld, event: EventTemplate): EventChoice | null {
    const choices = event.choices.filter((c) => isChoiceAvailable(world, c));
    if (choices.length === 0) return null;

    const player = findPlayerShip(world);
    const hullRatio = player !== null ? player.ship.currentHull / Math.max(1, player.ship.maxHull) : 1;
    const fuel = player?.ship.fuel ?? 10;

    let best = choices[0];
    let bestScore = -1e9;
    for (const c of choices) {
      let score = 0;
      if (isBlueChoice(c)) score += 35;
      if (c.openStore === true) score += hullRatio < 0.7 || fuel < 5 ? 60 : 25;
      if (c.reward !== undefined) {
        const r = c.reward;
        if (r.scrap !== undefined) score += r.scrap * 0.9;
        if (r.fuel !== undefined) score += r.fuel * (fuel < 5 ? 14 : 4);
        if (r.hullRepair !== undefined) score += r.hullRepair * (hullRatio < 0.75 ? 8 : 2);
        if (r.weaponId !== undefined || r.randomWeapon === true) score += 55;
        if (r.crewMember === true) score += 45;
        if (r.loseCrewMember === true) score -= 120;
        if (r.crewDamage !== undefined) score -= r.crewDamage * 0.6;
        if (r.systemDamage !== undefined) score -= 30;
        if (r.delayRebels !== undefined) score += 18;
        if (r.fleetAdvancement !== undefined) score -= 22;
      }
      if (c.triggerCombatWithShipId !== undefined) {
        score += hullRatio >= 0.45 ? 14 : -40;
      }
      if (c.randomOutcomes !== undefined) score += 8;
      if (c.nextEventId !== undefined) score += 10;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  /** Selects the next jumpable beacon on the star map while racing the rebel fleet safely. */
  pickNextNode(world: IWorld): number | null {
    const run    = world.resource(Run);
    const map    = run.starMap;
    const player = findPlayerShip(world);
    if (map === null || player === null) return null;

    const jumpable = [...jumpableNodeIds(map)];
    if (jumpable.length === 0) return null;

    const exitNode = map.nodes.find((n) => n.isExit);
    const fleetStep = REBEL_ADVANCE * fleetAdvanceMultiplier(world.resource(Settings).difficulty);
    const jumpsBeforeFleetHitsExit = exitNode !== undefined
      ? Math.floor((exitNode.x - map.rebelFleetX) / Math.max(1, fleetStep))
      : 99;

    const curDist = distanceToExit(map, map.currentNodeId);
    const mustHeadToExit = jumpsBeforeFleetHitsExit <= curDist + 1;
    const hullRatio = player.ship.currentHull / Math.max(1, player.ship.maxHull);
    const hasShields = ownedBy(world, player.entity, [System]).some((e) => world.get(e, System)?.type === 'SHIELDS');
    const wantsStore = hullRatio < 0.72 || player.ship.fuel < 7 || player.ship.scrap >= 95 || (!hasShields && player.ship.scrap >= 115);

    let bestId = jumpable[0];
    let bestScore = -1e9;
    for (const id of jumpable) {
      const node = map.nodes[id];
      const dist = distanceToExit(map, id);
      let score = 0;

      if (mustHeadToExit) {
        score += (curDist - dist) * 100;
        if (node.isExit) score += 150;
      } else {
        // Explore unvisited beacons first; avoid exiting too early when safe.
        if (node.isExit) score -= 80;
        if (node.visibility !== 'VISITED') score += 40;
        else score -= 35;

        if (node.nodeType === 'STORE') score += wantsStore ? 65 : 10;
        if (run.activeQuests.some((q) => q.nodeId === id)) score += 55;
        if (node.nodeType === 'COMBAT') score += hullRatio >= 0.5 ? 25 : -15;
        if (node.hazard !== null) score -= hullRatio < 0.5 ? 25 : 5;
        // Slight preference for moving rightward so we don't get trapped behind the fleet.
        if (dist <= curDist) score += 12;
        if (jumpsBeforeFleetHitsExit - 1 < dist) score -= 180;
      }

      if (node.x <= map.rebelFleetX + fleetStep * 0.5 && !node.isExit) score -= 200;
      if (score > bestScore) { bestScore = score; bestId = id; }
    }
    return bestId;
  }

  /** Picks the next connected sector at the end of a sector. */
  pickNextSector(world: IWorld): { node: SectorNode; template: SectorTemplate } | null {
    const run = world.resource(Run);
    const cur = run.sectorTree.find((n) => n.id === run.currentSectorNodeId);
    if (cur === undefined || cur.nextNodeIds.length === 0) return null;

    const templates = AssetLoader.getJSON<SectorTemplate[]>('sectors') ?? [];
    const player = findPlayerShip(world);
    const hullRatio = player !== null ? player.ship.currentHull / Math.max(1, player.ship.maxHull) : 1;

    const candidates = cur.nextNodeIds
      .map((id) => run.sectorTree.find((n) => n.id === id))
      .filter((n): n is SectorNode => n !== undefined)
      .map((node) => ({
        node,
        template: templates.find((t) => t.id === node.sectorTemplateId) ?? templates[0],
      }))
      .filter((c) => c.template !== undefined);

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      const score = (t: SectorTemplate): number => {
        if (t.type === 'BOSS') return 100;
        if (hullRatio < 0.6) return t.type === 'CIVILIAN' ? 30 : t.type === 'NEBULA' ? 15 : 5;
        return t.type === 'HOSTILE' ? 25 : t.type === 'CIVILIAN' ? 20 : 12;
      };
      return score(b.template) - score(a.template);
    });
    return candidates[0];
  }

  // ── Combat sub-routines ────────────────────────────────────────────────────

  private manageCombatPower(world: IWorld, shipEntity: Entity, enemyShip: Entity | null): void {
    const reactor = world.get(shipEntity, Reactor);
    const player  = findPlayerShip(world);
    if (reactor === undefined || player === null) return;

    const sysEntities = ownedBy(world, shipEntity, [System]);
    const systems = sysEntities
      .map((e) => world.get(e, System))
      .filter((s): s is SystemComponent => s !== undefined && !isSubsystem(s.type));

    // Reset allocations cleanly and redistribute by tactical priority.
    for (const sys of systems) {
      while (deallocatePower(reactor, sys)) { /* free all bars */ }
    }

    const byType = (t: SystemType): SystemComponent | undefined => systems.find((s) => s.type === t);
    const powerTo = (sys: SystemComponent | undefined, target: number): void => {
      if (sys === undefined) return;
      const cap = Math.min(target, sys.maxCapacity);
      while (sys.currentPower < cap && allocatePower(reactor, sys)) { /* allocate */ }
    };

    const weapons = ownedBy(world, shipEntity, [Weapon])
      .map((e) => world.get(e, Weapon))
      .filter((w): w is WeaponComponent => w !== undefined);
    const desiredWeaponPower = weapons.reduce((s, w) => s + w.powerRequired, 0);
    const medbayNeeded = this.hasInjuredCrewInMedbay(world, shipEntity);
    const shields = byType('SHIELDS');
    const shieldEvenCap = shields !== undefined ? Math.floor(shields.maxCapacity / 2) * 2 : 0;

    // 1. O2 (1 bar is plenty unless breached/low)
    powerTo(byType('OXYGEN'), 1);
    // 2. First shield bubble (2 bars) — prevents chip damage without starving weapons in Ion Storms
    if (shields !== undefined && shieldEvenCap >= 2) powerTo(shields, 2);
    // 3. Core weapons (up to 4 bars first so Ion Storms never turn off all offense!)
    powerTo(byType('WEAPONS'), Math.min(desiredWeaponPower, 4));
    // 4. Drone Control (power before deploying combat drone if we own schematics & parts)
    const hasDroneToRun = ownedBy(world, shipEntity, [Drone]).length > 0
      || (player.ship.droneParts > 0 && (player.ship.droneSchematics?.length ?? 0) > 0);
    if (hasDroneToRun) powerTo(byType('DRONE_CONTROL'), 2);
    // 5. Remaining Shields (up to full bubbles: 4/6/8)
    if (shields !== undefined) powerTo(shields, shieldEvenCap);
    // 6. Remaining Weapons up to full loadout power
    powerTo(byType('WEAPONS'), desiredWeaponPower);
    // 7. Medbay if actively healing
    if (medbayNeeded) powerTo(byType('MEDBAY'), 1);
    // 8. Cloaking, Hacking & Teleporter (1 bar when useful)
    const cloak = world.get(shipEntity, Cloak);
    if (cloak !== undefined && (cloak.isActive || cloak.cooldownTimer <= 0)) {
      powerTo(byType('CLOAKING'), 1);
    }
    const hack = world.get(shipEntity, Hacking);
    if (hack !== undefined && (hack.isActive || hack.cooldownTimer <= 0)) {
      powerTo(byType('HACKING'), 1);
    }
    if (enemyShip !== null && byType('TELEPORTER') !== undefined) {
      const tele = world.get(shipEntity, Teleporter);
      const hasBoardersOut = ownedBy(world, enemyShip, [Crew, Boarder]).length > 0;
      if (hasBoardersOut || tele === undefined || tele.recharge > 0 || this.canBoardEnemy(world, shipEntity, enemyShip)) {
        powerTo(byType('TELEPORTER'), 1);
      }
    }
    // 9. Engines with remaining power
    const engines = byType('ENGINES');
    if (engines !== undefined) powerTo(engines, engines.maxCapacity);
    // 10. Any leftover power into remaining systems
    for (const sys of systems) powerTo(sys, sys.maxCapacity);
  }

  private manageWeapons(world: IWorld, shipEntity: Entity, enemyShip: Entity | null): void {
    const player = findPlayerShip(world);
    const weapons = ownedBy(world, shipEntity, [Weapon])
      .map((entity) => ({ entity, weapon: world.get(entity, Weapon) }))
      .filter((x): x is { entity: Entity; weapon: WeaponComponent } => x.weapon !== undefined);

    const missiles = player?.ship.missiles ?? 0;
    const weaponCap = systemPower(world, shipEntity, 'WEAPONS');

    // Sort weapons: non-missile high-DPS first when missiles are scarce
    const ordered = [...weapons].sort((a, b) => {
      const aMiss = (this.weaponTpl(a.weapon.templateId)?.missileCost ?? 0) > 0 && missiles <= 1 ? -100 : 0;
      const bMiss = (this.weaponTpl(b.weapon.templateId)?.missileCost ?? 0) > 0 && missiles <= 1 ? -100 : 0;
      return (this.weaponScore(b.weapon.templateId) + bMiss) - (this.weaponScore(a.weapon.templateId) + aMiss);
    });

    // Power on as many weapons as fit in current WEAPONS power
    let used = 0;
    for (const { weapon } of ordered) {
      const mCost = this.weaponTpl(weapon.templateId)?.missileCost ?? 0;
      const canUseAmmo = mCost === 0 || missiles >= mCost;
      if (canUseAmmo && used + weapon.powerRequired <= weaponCap) {
        weapon.userPowered = true;
        used += weapon.powerRequired;
      } else {
        weapon.userPowered = false;
      }
    }

    if (enemyShip === null) return;
    const targetRoom = this.pickEnemyTargetRoom(world, enemyShip);
    if (targetRoom === undefined) return;

    // Volley coordination: if enemy has active shields and we have a laser/flak/ion shield-breaker
    // that is almost charged (>= 65%), hold beams/single shots briefly until the breaker fires.
    const enemyShields = world.get(enemyShip, Shield)?.currentLayers ?? 0;
    const breakerCharging = enemyShields > 0 && ordered.some(({ weapon }) => {
      const wType = this.weaponTpl(weapon.templateId)?.type;
      return weapon.userPowered && wType !== 'BEAM' && wType !== 'MISSILE'
        && weapon.charge < weapon.maxCharge && weapon.charge / Math.max(0.1, weapon.maxCharge) >= 0.62;
    });

    for (const { weapon } of ordered) {
      if (!weapon.userPowered) { weapon.targetRoomEntity = undefined; continue; }
      const wType = this.weaponTpl(weapon.templateId)?.type;
      const shouldHold = breakerCharging && (wType === 'BEAM' || weapon.charge >= weapon.maxCharge);
      weapon.targetRoomEntity = shouldHold ? undefined : targetRoom;
    }
  }

  private pickEnemyTargetRoom(world: IWorld, enemyShip: Entity): Entity | undefined {
    const rooms = ownedBy(world, enemyShip, [Room]);
    if (rooms.length === 0) return undefined;

    // Against heavy 3+ shield ships (e.g. Rebel Flagship), collapse SHIELDS first so volleys land!
    const enemyShieldLayers = Math.floor(world.get(enemyShip, Shield)?.currentLayers ?? 0);
    const prioList: readonly SystemType[] = enemyShieldLayers >= 3
      ? ['SHIELDS', 'WEAPONS', 'DRONE_CONTROL', 'CLOAKING', 'PILOTING', 'ENGINES', 'MEDBAY', 'OXYGEN']
      : TARGET_PRIORITY;

    for (const prio of prioList) {
      const hit = rooms.find((e) => {
        const sys = world.get(e, System);
        return sys?.type === prio && sys.maxCapacity > 0;
      });
      if (hit !== undefined) return hit;
    }
    // Fallback: any room with an undamaged system, or first room
    return rooms.find((e) => (world.get(e, System)?.maxCapacity ?? 0) > 0) ?? rooms[0];
  }

  private canBoardEnemy(world: IWorld, shipEntity: Entity, enemyShip: Entity): boolean {
    const enemyCrew = ownedBy(world, enemyShip, [Crew]).filter((e) => crewFaction(world, e) === 'ENEMY');
    if (enemyCrew.length === 0) return false; // Never board automated ships (0% O2)
    const myCrew = ownedBy(world, shipEntity, [Crew]).filter((e) => crewFaction(world, e) === 'PLAYER');
    return myCrew.length >= 3;
  }

  /** Selects boarders & triggers KeyT to launch a boarding party or recall wounded boarders. */
  private manageBoarding(world: IWorld, shipEntity: Entity, enemyShip: Entity | null): boolean {
    if (enemyShip === null) return false;
    if (systemPower(world, shipEntity, 'TELEPORTER') <= 0) return false;
    const tele = world.get(shipEntity, Teleporter);
    if (tele !== undefined && tele.recharge > 0) return false;

    const clearSelection = (): void => {
      for (const e of world.query([Crew, Selectable])) {
        const sel = world.get(e, Selectable);
        if (sel !== undefined) sel.isSelected = false;
      }
    };

    // 1. Recall boarders when any boarder is injured (< 45% HP) or enemy ship is nearly destroyed
    const boarders = ownedBy(world, enemyShip, [Crew, Boarder, Selectable])
      .filter((e) => crewFaction(world, e) === 'PLAYER');
    if (boarders.length > 0) {
      const enemyHull = findEnemyShip(world)?.ship.currentHull ?? 10;
      const needRecall = enemyHull <= 3 || boarders.some((e) => {
        const c = world.get(e, Crew);
        return c !== undefined && c.health < c.maxHealth * 0.45;
      });
      if (needRecall) {
        clearSelection();
        for (const e of boarders) {
          const sel = world.get(e, Selectable);
          if (sel !== undefined) sel.isSelected = true;
        }
        return true;
      }
      return false;
    }

    // 2. Launch 2 healthy fighters standing in the TELEPORTER room
    if (!this.canBoardEnemy(world, shipEntity, enemyShip)) return false;
    const origin = shipOrigin(world, shipEntity);
    if (origin === null) return false;
    const teleRoom = ownedBy(world, shipEntity, [Room, System])
      .map((e) => ({ room: world.get(e, Room)!, sys: world.get(e, System)! }))
      .find((r) => r.sys.type === 'TELEPORTER')?.room;
    if (teleRoom === undefined) return false;

    const readyInPad = ownedBy(world, shipEntity, [Crew, Position, Selectable])
      .filter((e) => {
        if (crewFaction(world, e) !== 'PLAYER') return false;
        const c = world.get(e, Crew)!;
        if (c.health < c.maxHealth * 0.72) return false;
        const t = tileAt(origin, world.get(e, Position)!.x, world.get(e, Position)!.y);
        return t.x >= teleRoom.x && t.x < teleRoom.x + teleRoom.width
          && t.y >= teleRoom.y && t.y < teleRoom.y + teleRoom.height;
      });

    if (readyInPad.length >= 2) {
      clearSelection();
      for (const e of readyInPad.slice(0, 2)) {
        const sel = world.get(e, Selectable);
        if (sel !== undefined) sel.isSelected = true;
      }
      return true;
    }
    return false;
  }

  private manageCrew(world: IWorld, shipEntity: Entity, enemyShip: Entity | null): void {
    const origin = shipOrigin(world, shipEntity);
    if (origin === null) return;

    const crewList = ownedBy(world, shipEntity, [Crew, Position, Pathfinding])
      .filter((e) => crewFaction(world, e) === 'PLAYER');
    if (crewList.length === 0) return;

    const rooms = ownedBy(world, shipEntity, [Room])
      .map((entity) => ({ entity, room: world.get(entity, Room)!, sys: world.get(entity, System) }));
    const medbayRoom = rooms.find((r) => r.sys?.type === 'MEDBAY' && r.sys.maxCapacity > 0);
    const teleRoom   = rooms.find((r) => r.sys?.type === 'TELEPORTER' && r.sys.maxCapacity > 0);

    // Designate up to 2 top fighters as boarders when TELEPORTER is installed & enemy is boardable
    const boarderIds = new Set<Entity>();
    if (teleRoom !== undefined && enemyShip !== null && this.canBoardEnemy(world, shipEntity, enemyShip)
      && ownedBy(world, enemyShip, [Crew, Boarder]).length === 0) {
      const fighters = [...crewList]
        .filter((e) => {
          const c = world.get(e, Crew)!;
          return c.health >= c.maxHealth * 0.72 && (c.race === 'MANTIS' || c.skills.combat >= 2);
        })
        .sort((a, b) => (world.get(b, Crew)!.skills.combat) - (world.get(a, Crew)!.skills.combat));
      for (const f of fighters.slice(0, Math.min(2, Math.max(0, crewList.length - 2)))) {
        boarderIds.add(f);
      }
    }

    // Urgent rooms: fires, breaches, boarders, damaged critical systems
    const boarderTiles = ownedBy(world, shipEntity, [Crew, Boarder, Position])
      .map((e) => tileAt(origin, world.get(e, Position)!.x, world.get(e, Position)!.y));

    const urgentRooms = rooms
      .filter((r) => {
        const hasBoarder = boarderTiles.some((bt) =>
          bt.x >= r.room.x && bt.x < r.room.x + r.room.width && bt.y >= r.room.y && bt.y < r.room.y + r.room.height);
        return r.room.hasFire || r.room.hasBreach || hasBoarder || (r.sys !== undefined && r.sys.damageAmount > 0);
      })
      .sort((a, b) => this.roomRepairRank(a.sys?.type) - this.roomRepairRank(b.sys?.type));

    const assignedRooms = new Set<number>();

    for (const cEntity of crewList) {
      const crew = world.get(cEntity, Crew)!;
      const pos  = world.get(cEntity, Position)!;
      const pf   = world.get(cEntity, Pathfinding)!;
      if (pf.path.length > 0) continue; // already moving

      // Low HP -> Medbay
      if (crew.health < crew.maxHealth * 0.48 && medbayRoom !== undefined) {
        this.sendCrewToRoom(world, shipEntity, pos, pf, medbayRoom.room);
        continue;
      }

      const curTile = tileAt(origin, pos.x, pos.y);
      const curRoom = rooms.find((r) =>
        curTile.x >= r.room.x && curTile.x < r.room.x + r.room.width &&
        curTile.y >= r.room.y && curTile.y < r.room.y + r.room.height);

      // Designated boarders stage in the TELEPORTER room
      if (boarderIds.has(cEntity) && teleRoom !== undefined) {
        if (curRoom?.room.roomId !== teleRoom.room.roomId) {
          this.sendCrewToRoom(world, shipEntity, pos, pf, teleRoom.room);
        }
        continue;
      }

      // Send available crew to urgent repairs/fires (keep pilot on piloting unless piloting itself is damaged)
      const urgent = urgentRooms.find((r) => !assignedRooms.has(r.room.roomId));
      if (urgent !== undefined && (curRoom?.sys?.type !== 'PILOTING' || crewList.length === 1 || urgent.sys?.type === 'PILOTING')) {
        assignedRooms.add(urgent.room.roomId);
        if (curRoom?.room.roomId !== urgent.room.roomId) {
          this.sendCrewToRoom(world, shipEntity, pos, pf, urgent.room);
        }
        continue;
      }

      // Otherwise man priority stations
      if (curRoom?.sys !== undefined && MAN_PRIORITY.includes(curRoom.sys.type) && !assignedRooms.has(curRoom.room.roomId)) {
        assignedRooms.add(curRoom.room.roomId);
        continue;
      }
      for (const station of MAN_PRIORITY) {
        const target = rooms.find((r) => r.sys?.type === station && !assignedRooms.has(r.room.roomId));
        if (target !== undefined) {
          assignedRooms.add(target.room.roomId);
          this.sendCrewToRoom(world, shipEntity, pos, pf, target.room);
          break;
        }
      }
    }
  }

  private sendCrewToRoom(
    world: IWorld, shipEntity: Entity, pos: { x: number; y: number }, pf: { path: { x: number; y: number }[]; targetX: number; targetY: number }, room: RoomComponent,
  ): void {
    const path = findCrewPath(world, shipEntity, pos, { x: room.x, y: room.y });
    if (path !== null && path.length > 0) {
      pf.path = path;
      pf.targetX = room.x;
      pf.targetY = room.y;
    }
  }

  private hasInjuredCrewInMedbay(world: IWorld, shipEntity: Entity): boolean {
    const origin = shipOrigin(world, shipEntity);
    if (origin === null) return false;
    const medbay = ownedBy(world, shipEntity, [Room, System])
      .map((e) => ({ room: world.get(e, Room)!, sys: world.get(e, System)! }))
      .find((r) => r.sys.type === 'MEDBAY');
    if (medbay === undefined) return false;
    for (const c of ownedBy(world, shipEntity, [Crew, Position])) {
      if (crewFaction(world, c) !== 'PLAYER') continue;
      const crew = world.get(c, Crew)!;
      if (crew.health >= crew.maxHealth) continue;
      const t = tileAt(origin, world.get(c, Position)!.x, world.get(c, Position)!.y);
      if (t.x >= medbay.room.x && t.x < medbay.room.x + medbay.room.width &&
          t.y >= medbay.room.y && t.y < medbay.room.y + medbay.room.height) {
        return true;
      }
    }
    return false;
  }

  private shouldCloak(world: IWorld, shipEntity: Entity): boolean {
    const cloak = world.get(shipEntity, Cloak);
    if (cloak === undefined || cloak.isActive || cloak.cooldownTimer > 0) return false;
    if (systemPower(world, shipEntity, 'CLOAKING') <= 0) return false;
    // Cloak when enemy projectiles are in flight toward our ship
    for (const pEntity of world.query([Projectile])) {
      const p = world.get(pEntity, Projectile);
      if (p !== undefined && p.isEnemyOrigin) return true;
    }
    return false;
  }

  private shouldHack(world: IWorld, shipEntity: Entity, enemyShip: Entity | null): boolean {
    if (enemyShip === null) return false;
    const player = findPlayerShip(world);
    const hack = world.get(shipEntity, Hacking);
    if (player === null || hack === undefined || hack.isActive || hack.cooldownTimer > 0) return false;
    return player.ship.droneParts > 0 && systemPower(world, shipEntity, 'HACKING') > 0;
  }

  private shouldDeployDrone(world: IWorld, shipEntity: Entity): boolean {
    const player = findPlayerShip(world);
    if (player === null || player.ship.droneParts <= 0) return false;
    if (systemPower(world, shipEntity, 'DRONE_CONTROL') <= 0) return false;
    return ownedBy(world, shipEntity, [Drone]).length === 0;
  }

  private shouldFlee(world: IWorld, hull: number, maxHull: number, enemyShip: Entity | null): boolean {
    if (enemyShip === null) return false;
    if (isFinalSector(world.resource(Run).starMap)) return false;
    const player = findPlayerShip(world);
    if (player === null || player.ship.ftlCharge < 1) return false;
    return hull <= Math.max(4, Math.floor(maxHull * 0.18));
  }

  // ── Ship upgrades & weapon loadout ─────────────────────────────────────────

  private optimizeWeaponLoadout(world: IWorld): void {
    const player = findPlayerShip(world);
    if (player === null) return;

    // 1. Fill empty slots from cargo (best weapons first)
    while (playerWeapons(world).length < MAX_WEAPONS && player.ship.cargoWeapons.length > 0) {
      const sorted = [...player.ship.cargoWeapons].sort((a, b) => this.weaponScore(b) - this.weaponScore(a));
      if (!equipFromCargo(world, sorted[0])) break;
    }

    // 2. Swap cargo weapon in if strictly stronger than weakest equipped weapon
    if (player.ship.cargoWeapons.length > 0 && playerWeapons(world).length >= MAX_WEAPONS) {
      const bestCargo = [...player.ship.cargoWeapons].sort((a, b) => this.weaponScore(b) - this.weaponScore(a))[0];
      const equipped  = playerWeapons(world).sort((a, b) => this.weaponScore(a.weapon.templateId) - this.weaponScore(b.weapon.templateId));
      const weakest   = equipped[0];
      if (weakest !== undefined && this.weaponScore(bestCargo) > this.weaponScore(weakest.weapon.templateId) + 12) {
        if (unequipToCargo(world, weakest.entity)) equipFromCargo(world, bestCargo);
      }
    }
  }

  private spendScrapOnUpgrades(world: IWorld, shipEntity: Entity): void {
    const player  = findPlayerShip(world);
    const reactor = world.get(shipEntity, Reactor);
    if (player === null || reactor === undefined) return;
    const sector = world.resource(Run).sectorNumber;

    const findSys = (t: SystemType): { entity: Entity; sys: SystemComponent } | undefined => {
      for (const e of ownedBy(world, shipEntity, [System])) {
        const sys = world.get(e, System);
        if (sys?.type === t) return { entity: e, sys };
      }
      return undefined;
    };

    const totalWeaponPower = playerWeapons(world).reduce((s, w) => s + w.weapon.powerRequired, 0);
    const hasShields       = findSys('SHIELDS') !== undefined;
    const targetShields    = sector <= 2 ? 4 : sector <= 5 ? 6 : 8;
    const targetEngines    = sector <= 2 ? 3 : sector <= 5 ? 4 : 5;
    const targetWeapons    = Math.min(8, Math.max(2, totalWeaponPower));
    // Hold 125 scrap reserve on shieldless ships (Stealth A) so the first Store offering Shields can be bought!
    const reserve          = !hasShields ? 125
      : player.ship.currentHull < player.ship.maxHull * 0.65 ? 35 : 15;

    const tryUpgradeSys = (t: SystemType, goal: number): boolean => {
      const entry = findSys(t);
      if (entry === undefined || entry.sys.level >= goal) return false;
      const cost = systemUpgradeCost(entry.sys);
      if (cost === null || player.ship.scrap < cost + reserve) return false;
      return upgradeSystem(world, entry.entity);
    };

    const tryUpgradeReactor = (): boolean => {
      const desiredReactor =
        1 /* O2 */ +
        Math.min(targetShields, findSys('SHIELDS')?.sys.level ?? 0) +
        Math.min(targetWeapons, findSys('WEAPONS')?.sys.level ?? 0) +
        Math.min(targetEngines, findSys('ENGINES')?.sys.level ?? 0) +
        (findSys('CLOAKING') !== undefined ? 1 : 0) +
        (findSys('HACKING') !== undefined ? 1 : 0) +
        (findSys('DRONE_CONTROL') !== undefined ? 2 : 0);
      if (reactor.totalPower >= desiredReactor) return false;
      const cost = reactorUpgradeCost(reactor);
      if (cost === null || player.ship.scrap < cost + reserve) return false;
      return upgradeReactor(world);
    };

    // Up to 6 upgrade steps per jump
    for (let i = 0; i < 6; i++) {
      if (tryUpgradeSys('SHIELDS', Math.min(4, targetShields))) continue;
      if (tryUpgradeSys('WEAPONS', targetWeapons)) continue;
      if (tryUpgradeReactor()) continue;
      if (tryUpgradeSys('ENGINES', targetEngines)) continue;
      if (tryUpgradeSys('SHIELDS', targetShields)) continue;
      if (sector >= 3 && tryUpgradeSys('DOORS', 2)) continue;
      if (sector >= 4 && tryUpgradeSys('PILOTING', 2)) continue;
      break;
    }
  }

  private weaponTpl(weaponId: string): WeaponTemplate | undefined {
    return AssetLoader.getJSON<WeaponTemplate[]>('weapons')?.find((w) => w.id === weaponId);
  }

  private weaponScore(weaponId: string): number {
    const tpl = this.weaponTpl(weaponId);
    if (tpl === undefined) return 20;
    const dmg = tpl.damage.hull + tpl.damage.system * 0.35 + tpl.damage.ion * 1.1;
    const dps = (dmg * Math.max(1, tpl.projectiles)) / Math.max(1, tpl.cooldown);
    const efficiency = (dps * 100) / Math.max(1, tpl.powerCost);
    const ammoPenalty = tpl.missileCost > 0 ? 18 : 0;
    // Multi-projectile weapons break late-game 3-shield enemies far better than 1-shot lasers.
    const multiBonus  = tpl.projectiles >= 5 ? 46 : tpl.projectiles >= 3 ? 52 : tpl.projectiles === 2 ? 32 : 8;
    const beamBonus   = tpl.type === 'BEAM' ? (tpl.damage.hull >= 2 ? 42 : 24) : 0;
    const ionBonus    = tpl.type === 'ION' ? (tpl.cooldown <= 5 ? 36 : 20) : 0;
    return efficiency + multiBonus + beamBonus + ionBonus - ammoPenalty;
  }

  private roomRepairRank(type: SystemType | undefined): number {
    if (type === undefined) return 99;
    const idx = REPAIR_PRIORITY.indexOf(type);
    return idx === -1 ? 50 : idx;
  }
}
