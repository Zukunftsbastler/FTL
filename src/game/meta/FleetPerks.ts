import type { MetaProfile } from './MetaProfile';

export type FleetPerkId =
  | 'bulkheads'
  | 'reserve'
  | 'logistics'
  | 'reactor'
  | 'scrap_yield'
  | 'academy';

export interface FleetPerkDef {
  readonly id:          FleetPerkId;
  readonly name:        string;
  readonly description: string;
  readonly maxLevel:    number;
  readonly costs:       readonly number[];
  readonly formatBonus: (level: number) => string;
}

/**
 * Six modest, capped, individually toggleable Fleet Command Perks ("Handreichung"):
 * designed to smooth difficult starts/ships without replacing tactical skill.
 * Total cost to max all perks = 367 Commendations (~15–22 typical runs).
 */
export const FLEET_PERKS: readonly FleetPerkDef[] = [
  {
    id:          'bulkheads',
    name:        'Reinforced Bulkheads',
    description: 'Increases starting & maximum hull integrity.',
    maxLevel:    3,
    costs:       [10, 20, 35],
    formatBonus: (lv) => `+${lv * 2} Max Hull`,
  },
  {
    id:          'reserve',
    name:        'Emergency Reserve',
    description: 'Grants extra starting Scrap for early upgrades or stores.',
    maxLevel:    3,
    costs:       [10, 20, 35],
    formatBonus: (lv) => `+${lv * 15} Starting Scrap`,
  },
  {
    id:          'logistics',
    name:        'Logistics Supply',
    description: 'Adds starting Fuel and Missiles to smooth early routes.',
    maxLevel:    3,
    costs:       [8, 16, 28],
    formatBonus: (lv) => `+${lv * 3} Fuel, +${lv * 2} Missiles`,
  },
  {
    id:          'reactor',
    name:        'Reactor Tuning',
    description: 'Adds extra starting Reactor Power bars.',
    maxLevel:    2,
    costs:       [20, 45],
    formatBonus: (lv) => `+${lv} Reactor Power`,
  },
  {
    id:          'scrap_yield',
    name:        'Scrap Recovery Protocol',
    description: 'Increases Scrap gained from combat and events.',
    maxLevel:    3,
    costs:       [12, 24, 40],
    formatBonus: (lv) => `+${lv * 5}% Scrap Rewards`,
  },
  {
    id:          'academy',
    name:        'Academy Training',
    description: 'Improves starting crew Piloting, Gunnery and Repair skills.',
    maxLevel:    2,
    costs:       [14, 30],
    formatBonus: (lv) => `+${lv} Starting Crew Skills`,
  },
];

export const TOTAL_PERK_COST = FLEET_PERKS.reduce(
  (sum, p) => sum + p.costs.reduce((a, b) => a + b, 0), 0,
);

export interface FleetPerkBonuses {
  readonly extraHull:       number;
  readonly extraScrap:      number;
  readonly extraFuel:       number;
  readonly extraMissiles:   number;
  readonly extraReactor:    number;
  readonly scrapMultiplier: number;
  readonly extraCrewSkill:  number;
}

/** Fleet Commendations awarded at the end of every run (even early defeats). */
export function earnCommendations(score: number, sectorReached: number, won: boolean): number {
  return Math.max(4, Math.floor(score / 450) + sectorReached + (won ? 10 : 0));
}

export function purchasedPerkLevel(profile: Readonly<MetaProfile>, id: FleetPerkId): number {
  return profile.perkLevels[id] ?? 0;
}

export function isPerkEnabled(profile: Readonly<MetaProfile>, id: FleetPerkId): boolean {
  return !profile.puristMode && !profile.disabledPerks.includes(id);
}

/** Active level of a perk (0 when Purist Mode is ON or the individual perk is toggled OFF). */
export function activePerkLevel(profile: Readonly<MetaProfile>, id: FleetPerkId): number {
  return isPerkEnabled(profile, id) ? purchasedPerkLevel(profile, id) : 0;
}

/** Cost of the next upgrade level for `id`, or null if already maxed. */
export function nextPerkCost(profile: Readonly<MetaProfile>, id: FleetPerkId): number | null {
  const def = FLEET_PERKS.find((p) => p.id === id);
  if (def === undefined) return null;
  const lv = purchasedPerkLevel(profile, id);
  return lv < def.maxLevel ? def.costs[lv] : null;
}

/** Spends Commendations to upgrade a Fleet Perk by 1 level. Returns false if unaffordable or maxed. */
export function buyFleetPerk(profile: MetaProfile, id: FleetPerkId): boolean {
  const cost = nextPerkCost(profile, id);
  if (cost === null || profile.commendations < cost) return false;
  profile.commendations -= cost;
  profile.perkLevels[id] = purchasedPerkLevel(profile, id) + 1;
  // Automatically re-enable a perk if the player just upgraded it.
  profile.disabledPerks = profile.disabledPerks.filter((x) => x !== id);
  return true;
}

/** Toggles an individual Fleet Perk ON/OFF without losing purchased levels. */
export function toggleFleetPerk(profile: MetaProfile, id: FleetPerkId): boolean {
  const idx = profile.disabledPerks.indexOf(id);
  if (idx >= 0) {
    profile.disabledPerks.splice(idx, 1);
    return true;
  }
  profile.disabledPerks.push(id);
  return false;
}

/** Computes aggregate bonuses applied at run start & on scrap rewards. */
export function computePerkBonuses(profile: Readonly<MetaProfile>): FleetPerkBonuses {
  const bulkheads   = activePerkLevel(profile, 'bulkheads');
  const reserve     = activePerkLevel(profile, 'reserve');
  const logistics   = activePerkLevel(profile, 'logistics');
  const reactor     = activePerkLevel(profile, 'reactor');
  const scrapYield  = activePerkLevel(profile, 'scrap_yield');
  const academy     = activePerkLevel(profile, 'academy');
  return {
    extraHull:       bulkheads * 2,
    extraScrap:      reserve * 15,
    extraFuel:       logistics * 3,
    extraMissiles:   logistics * 2,
    extraReactor:    reactor,
    scrapMultiplier: 1 + scrapYield * 0.05,
    extraCrewSkill:  academy,
  };
}

/** True when every Fleet Perk is purchased to its maximum level. */
export function allPerksMaxed(profile: Readonly<MetaProfile>): boolean {
  return FLEET_PERKS.every((p) => purchasedPerkLevel(profile, p.id) >= p.maxLevel);
}
