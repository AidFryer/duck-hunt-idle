/** Prestige: Flyway Stars and the Lodge Legacy perk tree. */
import type { FlywayId } from './flyways';

export const PRESTIGE = {
  /** Season coins needed before a season can close at all. */
  divisor: 1e9,
  /** Stars at that mark; after it, stars = floor(this × sqrt(seasonCoins / divisor)). */
  starsAtClose: 2,
  /** Permanent production bonus per star ever earned. */
  bonusPerStar: 0.1,
  /** Past this many stars, both the bonus and the stars a season gives ease off. */
  softCap: 100,
  /** Past the soft cap the bonus grows as (stars ÷ softCap)^this. */
  softPower: 0.75,
} as const;

/** The shared Lodge trunk, plus one branch per flyway. */
export type BranchId = 'lodge' | FlywayId;

export type PerkId =
  // The Lodge trunk
  | 'earlyRiser' | 'nightShift' | 'keenEyes' | 'sharpEyed'
  | 'birdersLuck' | 'seedBank' | 'seasonedCrew' | 'secondClassroom'
  | 'oldFriends' | 'workflowMastery'
  // Ranked (spend spare stars)
  | 'oldMoney' | 'deepBench' | 'fineFeathers'
  // Mississippi: bayou and timber
  | 'echoCall' | 'woodDuckBoxes' | 'bayouBrokers' | 'homecoming'
  // Central: prairie and geese
  | 'prairieWind' | 'cornfieldDeals' | 'bigSky' | 'homestead'
  // Pacific: rice, fog and rare birds
  | 'fogWalkers' | 'riceCountry' | 'doubleCrop' | 'rareAir'
  // Atlantic: the coast and the bay
  | 'saltSpray' | 'seaDuckRigs' | 'eiderDown' | 'coastalCharter';

export interface PerkDef {
  id: PerkId;
  name: string;
  desc: string;
  /** Stars for the first rank. */
  cost: number;
  /** Row within its branch (0 = first). */
  tier: number;
  requires: PerkId[];
  branch: BranchId;
  /** Ranked perks can be bought again, up to this many times. */
  maxRank?: number;
  /** Extra stars for each rank after the first. */
  costStep?: number;
}

const trunk = (p: Omit<PerkDef, 'branch'>): PerkDef => ({ ...p, branch: 'lodge' });
const fly = (branch: FlywayId, p: Omit<PerkDef, 'branch'>): PerkDef => ({ ...p, branch });

export const PERKS: Record<PerkId, PerkDef> = {
  earlyRiser: trunk({ id: 'earlyRiser', name: 'Early Riser', desc: 'Begin each season with 2 Callers, 2 Blind Bots and 2 Robo-Retrievers.', cost: 1, tier: 0, requires: [] }),
  nightShift: trunk({ id: 'nightShift', name: 'Night Shift', desc: 'Lanterns on every ground: birds keep coming after dark.', cost: 1, tier: 0, requires: [] }),
  keenEyes: trunk({ id: 'keenEyes', name: 'Keen Eyes', desc: 'One more flock can circle at once, and circling flocks wait 5s longer.', cost: 2, tier: 1, requires: ['earlyRiser'] }),
  sharpEyed: trunk({ id: 'sharpEyed', name: 'Sharp-Eyed Crew', desc: 'The crew shoots golden flocks you miss, for half the bonus.', cost: 2, tier: 1, requires: ['earlyRiser'] }),
  birdersLuck: trunk({ id: 'birdersLuck', name: "Birder's Luck", desc: 'Rare and legendary birds turn up 50% more often.', cost: 2, tier: 1, requires: ['nightShift'] }),
  seedBank: trunk({ id: 'seedBank', name: 'Seed Bank', desc: 'Food plots keep their crops and half their levels each new season.', cost: 3, tier: 2, requires: ['birdersLuck'] }),
  seasonedCrew: trunk({ id: 'seasonedCrew', name: 'Seasoned Crew', desc: 'Every bot type starts the season at level 2.', cost: 3, tier: 2, requires: ['keenEyes'] }),
  secondClassroom: trunk({ id: 'secondClassroom', name: 'Second Classroom', desc: 'Two Crew Schooling lessons at once.', cost: 3, tier: 2, requires: ['nightShift'] }),
  oldFriends: trunk({ id: 'oldFriends', name: 'Old Friends', desc: 'One more guest booking, and parties pay 50% more.', cost: 4, tier: 3, requires: ['birdersLuck'] }),
  workflowMastery: trunk({ id: 'workflowMastery', name: 'Master Trainer', desc: 'Crew Training speed skills are 50% stronger.', cost: 3, tier: 3, requires: ['seasonedCrew'] }),

  oldMoney: trunk({ id: 'oldMoney', name: 'Old Money', desc: '+10% coins from every bird, per rank.', cost: 3, costStep: 2, maxRank: 10, tier: 4, requires: ['seedBank'] }),
  deepBench: trunk({ id: 'deepBench', name: 'Deep Bench', desc: 'The whole crew works 5% faster, per rank.', cost: 3, costStep: 2, maxRank: 10, tier: 4, requires: ['seasonedCrew'] }),
  fineFeathers: trunk({ id: 'fineFeathers', name: 'Fine Feathers', desc: '+10% feathers from every bird, per rank.', cost: 3, costStep: 2, maxRank: 10, tier: 4, requires: ['birdersLuck'] }),

  echoCall: fly('mississippi', { id: 'echoCall', name: 'Echo Call', desc: 'Call a flock in by hand and another circling flock follows it.', cost: 2, tier: 0, requires: [] }),
  woodDuckBoxes: fly('mississippi', { id: 'woodDuckBoxes', name: 'Wood Duck Boxes', desc: 'Flocks come to the Flooded Timber 30% more often.', cost: 3, tier: 1, requires: ['echoCall'] }),
  bayouBrokers: fly('mississippi', { id: 'bayouBrokers', name: 'Bayou Brokers', desc: 'Birds from the marsh and the timber pay 25% more coins.', cost: 5, tier: 2, requires: ['woodDuckBoxes'] }),
  homecoming: fly('mississippi', { id: 'homecoming', name: 'Homecoming', desc: 'Begin each season with 5 Callers, Blind Bots, Robo-Retrievers and Ledger Bots.', cost: 8, tier: 3, requires: ['bayouBrokers'] }),

  prairieWind: fly('central', { id: 'prairieWind', name: 'Prairie Wind', desc: 'Geese come to the Goose Field 30% more often.', cost: 2, tier: 0, requires: [] }),
  cornfieldDeals: fly('central', { id: 'cornfieldDeals', name: 'Cornfield Deals', desc: 'Goose decoys cost half as much.', cost: 3, tier: 1, requires: ['prairieWind'] }),
  bigSky: fly('central', { id: 'bigSky', name: 'Big Sky', desc: 'One more flock can circle the marsh, and one more the Goose Field.', cost: 5, tier: 2, requires: ['cornfieldDeals'] }),
  homestead: fly('central', { id: 'homestead', name: 'Homestead', desc: 'Keep a quarter of your Wetland Acres and Flooded Stands each new season.', cost: 8, tier: 3, requires: ['bigSky'] }),

  fogWalkers: fly('pacific', { id: 'fogWalkers', name: 'Fog Walkers', desc: 'Foggy mornings bring 25% more flocks.', cost: 2, tier: 0, requires: [] }),
  riceCountry: fly('pacific', { id: 'riceCountry', name: 'Rice Country', desc: 'Rare birds turn up 25% more often.', cost: 3, tier: 1, requires: ['fogWalkers'] }),
  doubleCrop: fly('pacific', { id: 'doubleCrop', name: 'Double Crop', desc: 'Each food plot grows a second crop (at half strength) for more kinds of birds.', cost: 5, tier: 2, requires: ['riceCountry'] }),
  rareAir: fly('pacific', { id: 'rareAir', name: 'Rare Air', desc: 'Legendary birds are twice as likely.', cost: 8, tier: 3, requires: ['doubleCrop'] }),

  saltSpray: fly('atlantic', { id: 'saltSpray', name: 'Salt Spray', desc: 'The whole bay crew works 25% faster.', cost: 2, tier: 0, requires: [] }),
  seaDuckRigs: fly('atlantic', { id: 'seaDuckRigs', name: 'Sea Duck Rigs', desc: 'Flocks come to the Coastal Bay 30% more often.', cost: 3, tier: 1, requires: ['saltSpray'] }),
  eiderDown: fly('atlantic', { id: 'eiderDown', name: 'Eider Down', desc: 'Birds from the Coastal Bay give 50% more feathers.', cost: 5, tier: 2, requires: ['seaDuckRigs'] }),
  coastalCharter: fly('atlantic', { id: 'coastalCharter', name: 'Coastal Charter', desc: 'Birds from the Coastal Bay pay 50% more coins.', cost: 8, tier: 3, requires: ['eiderDown'] }),
};

export const PERK_ORDER: readonly PerkId[] = [
  'earlyRiser', 'nightShift',
  'keenEyes', 'sharpEyed', 'birdersLuck',
  'seasonedCrew', 'secondClassroom', 'seedBank',
  'workflowMastery', 'oldFriends',
  'oldMoney', 'deepBench', 'fineFeathers',
  'echoCall', 'woodDuckBoxes', 'bayouBrokers', 'homecoming',
  'prairieWind', 'cornfieldDeals', 'bigSky', 'homestead',
  'fogWalkers', 'riceCountry', 'doubleCrop', 'rareAir',
  'saltSpray', 'seaDuckRigs', 'eiderDown', 'coastalCharter',
];

export const BRANCH_ORDER: readonly BranchId[] = ['lodge', 'mississippi', 'central', 'pacific', 'atlantic'];

export const BRANCH_INFO: Record<BranchId, { name: string; blurb: string }> = {
  lodge: { name: 'The Lodge', blurb: 'What the lodge learns stays with it, wherever you hunt.' },
  mississippi: { name: 'Bayou branch', blurb: 'Cypress, timber and the old dabbler ways.' },
  central: { name: 'Prairie branch', blurb: 'Big skies, cornfields and geese by the thousand.' },
  pacific: { name: 'Rice Country branch', blurb: 'Fog off the coast, flooded rice and rare visitors.' },
  atlantic: { name: 'Coastal branch', blurb: 'Salt water, sea ducks and the open bay.' },
};

/** Perks taken out of the tree (their stars go back to whoever owned them). */
export const RETIRED_PERKS: Record<string, number> = { headStart: 1, longNights: 1, unionRates: 2, nestEgg: 4, longerNights: 3, legendHunter: 5 };
/** Branch perks that made way for ones that change play (save v36). */
export const RETIRED_BRANCH_PERKS: Record<string, number> = { cypressCalls: 2, honkerKings: 8, valleyHarvest: 5 };
