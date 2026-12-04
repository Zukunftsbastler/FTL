import { AssetLoader } from '../../utils/AssetLoader';
import { findPlayerShip } from '../logic/ShipQueries';
import { findSystemSlot } from '../logic/StorePurchase';
import type { IWorld } from '../../engine/IWorld';
import type { AugmentTemplate } from '../data/AugmentTemplate';
import type { CrewClass } from '../data/CrewClass';
import type { CrewRace } from '../data/CrewRace';
import type { DroneTemplate } from '../data/DroneTemplate';
import type { WeaponTemplate } from '../data/WeaponTemplate';
import type { SystemType } from '../data/SystemType';
import type { StoreInventory, StoreItem } from '../data/StoreInventory';

interface SystemOffer { type: SystemType; label: string; price: number; minSector: number }

const SYSTEM_OFFERS: readonly SystemOffer[] = [
  { type: 'CLOAKING',      label: 'Cloaking Drive',  price: 150, minSector: 1 },
  { type: 'TELEPORTER',    label: 'Teleporter',       price: 150, minSector: 1 },
  { type: 'DRONE_CONTROL', label: 'Drone Control',    price: 120, minSector: 2 },
  { type: 'MEDBAY',        label: 'Medbay',           price:  80, minSector: 1 },
  { type: 'SHIELDS',       label: 'Shield Booster',   price: 120, minSector: 1 },
];

const CREW_HIRE_POOL: ReadonlyArray<{ race: CrewRace; price: number; crewClass: CrewClass }> = [
  { race: 'HUMAN',   price: 45, crewClass: 'PILOT' },
  { race: 'ENGI',    price: 50, crewClass: 'ENGINEER' },
  { race: 'MANTIS',  price: 55, crewClass: 'SECURITY' },
  { race: 'ROCKMAN', price: 55, crewClass: 'SECURITY' },
  { race: 'ZOLTAN',  price: 60, crewClass: 'GUNNER' },
  { race: 'SLUG',    price: 50, crewClass: 'PILOT' },
  { race: 'LANIUS',  price: 55, crewClass: 'ENGINEER' },
];

const HIRE_NAMES = ['Vex', 'Sora', 'Kael', 'Tarn', 'Lyra', 'Oren', 'Nyx', 'Bram', 'Zed', 'Milo'];

/** Every system the store can sell; each player ship has a room for each (P1-23). */
export const STORE_SYSTEM_TYPES: readonly SystemType[] = SYSTEM_OFFERS.map((o) => o.type);

/** Pricing formula for a drone schematic (used for both store offers and 50% sell value). */
export function droneBasePrice(drone: Pick<DroneTemplate, 'powerCost'>): number {
  return drone.powerCost * 25 + 20;
}

/**
 * Generates a persistent store inventory once per store encounter.
 * The result is saved in RunState.currentStore and read each frame by StoreScreen (ui/).
 */
export class StoreGenerator {
  static generateStore(world: IWorld, sectorLevel: number): StoreInventory {
    const items: StoreItem[] = [];
    let counter = 0;
    const nextId = (): string => `si-${counter++}`;

    // ── Always: basic resources ─────────────────────────────────────────────
    items.push({ id: nextId(), label: 'Fuel  +2',          price:  6, sold: false, category: 'RESOURCE', resourceType: 'fuel',       resourceAmount: 2 });
    items.push({ id: nextId(), label: 'Fuel  +5',          price: 14, sold: false, category: 'RESOURCE', resourceType: 'fuel',       resourceAmount: 5 });
    items.push({ id: nextId(), label: 'Missiles  +4',      price:  8, sold: false, category: 'RESOURCE', resourceType: 'missiles',   resourceAmount: 4 });
    items.push({ id: nextId(), label: 'Hull Repair  +4',   price:  8, sold: false, category: 'RESOURCE', resourceType: 'hull',       resourceAmount: 4 });
    items.push({ id: nextId(), label: 'Hull Repair  +8',   price: 16, sold: false, category: 'RESOURCE', resourceType: 'hull',       resourceAmount: 8 });
    items.push({ id: nextId(), label: 'Drone Parts  +3',   price: 10, sold: false, category: 'RESOURCE', resourceType: 'droneParts', resourceAmount: 3 });

    // ── Weapons (2–3 random, tier-scaled) ───────────────────────────────────
    const allWeapons = AssetLoader.getJSON<WeaponTemplate[]>('weapons') ?? [];
    const maxTier    = sectorLevel <= 2 ? 1 : sectorLevel <= 4 ? 2 : 3;
    const pool       = allWeapons.filter((w) => w.powerCost <= maxTier + 1);
    const shuffled   = [...pool].sort(() => Math.random() - 0.5);
    const wCount     = 2 + Math.floor(Math.random() * 2); // 2 or 3

    for (const w of shuffled.slice(0, wCount)) {
      const base  = w.powerCost * 40 + 25;
      const price = Math.round(base * (1 + (sectorLevel - 1) * 0.08));
      items.push({ id: nextId(), label: w.name, price, sold: false, category: 'WEAPON', weaponId: w.id });
    }

    // ── Drone Schematics (1–2 random from drones.json) ──────────────────────
    const allDrones = AssetLoader.getJSON<DroneTemplate[]>('drones') ?? [];
    if (allDrones.length > 0) {
      const shuffledDrones = [...allDrones].sort(() => Math.random() - 0.5);
      const dCount = 1 + Math.floor(Math.random() * 2);
      for (const d of shuffledDrones.slice(0, dCount)) {
        items.push({ id: nextId(), label: d.name, price: droneBasePrice(d), sold: false, category: 'DRONE', droneId: d.id });
      }
    }

    // ── Recruitable Crew (1–2 random specialists) ───────────────────────────
    const shuffledCrew = [...CREW_HIRE_POOL].sort(() => Math.random() - 0.5);
    const cCount = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < cCount; i++) {
      const pick = shuffledCrew[i];
      const name = HIRE_NAMES[Math.floor(Math.random() * HIRE_NAMES.length)];
      items.push({
        id: nextId(), label: `${name} (${pick.race})`, price: pick.price, sold: false,
        category: 'CREW', crewRace: pick.race, crewName: name, crewClass: pick.crewClass,
      });
    }

    // ── Systems: only those the ship has an empty room for (i.e. not yet installed) ──
    const player = findPlayerShip(world);
    if (player !== null && Math.random() < 0.80) {
      const available = SYSTEM_OFFERS.filter(
        (o) => sectorLevel >= o.minSector && findSystemSlot(world, player.entity, o.type) !== null,
      );
      const shuffledSys = [...available].sort(() => Math.random() - 0.5);
      const sCount      = 1 + Math.floor(Math.random() * 2); // 1 or 2

      for (const offer of shuffledSys.slice(0, sCount)) {
        items.push({ id: nextId(), label: offer.label, price: offer.price, sold: false, category: 'SYSTEM', systemType: offer.type });
      }
    }

    // ── Augments (1–2 random buyable hardware modules from augments.json) ────
    const allAugments = AssetLoader.getJSON<AugmentTemplate[]>('augments') ?? [];
    const ownedAugs   = player?.ship.augments ?? [];
    const augPool     = allAugments.filter((a) =>
      a.cost > 0 && (a.stackable || !ownedAugs.includes(a.id)),
    );
    const shuffledAug = [...augPool].sort(() => Math.random() - 0.5);
    const aCount      = Math.min(shuffledAug.length, 1 + Math.floor(Math.random() * 2));
    for (const aug of shuffledAug.slice(0, aCount)) {
      items.push({ id: nextId(), label: aug.name, price: aug.cost, sold: false, category: 'AUGMENT', augmentId: aug.id });
    }

    return { items };
  }
}
