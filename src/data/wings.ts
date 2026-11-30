/**
 * Lodge wings: big additions to the Grand Lodge. They're built for good, like
 * the lodge itself, so a closed season never takes them away.
 */
import type { IconName } from '../ui/tabs';

export type WingId = 'eastWing' | 'kennelHouse' | 'mapLibrary' | 'longPorch';

export interface WingDef {
  id: WingId;
  name: string;
  /** Ray's words for it. */
  blurb: string;
  /** What each level does, for the card. */
  effect: string;
  icon: IconName;
}

export const WINGS: Record<WingId, WingDef> = {
  eastWing: {
    id: 'eastWing', name: 'East Wing', icon: 'bed',
    blurb: 'More rooms, more guests, more fees. The east side gets the morning light.',
    effect: '+4% coins a level',
  },
  kennelHouse: {
    id: 'kennelHouse', name: 'Kennel House', icon: 'duck',
    blurb: 'Warm runs for the dogs and a schoolroom for the crew out back.',
    effect: '+4% fetch, lessons 3% shorter a level',
  },
  mapLibrary: {
    id: 'mapLibrary', name: 'Map Library', icon: 'map',
    blurb: 'Charts of every flyway. The crew can run things longer on their own.',
    effect: '+1 hour away a level',
  },
  longPorch: {
    id: 'longPorch', name: 'Long Porch', icon: 'lodge',
    blurb: 'A long covered porch over the water. Birds settle in sight of it on every ground.',
    effect: '+3% flocks everywhere a level',
  },
};

export const WING_ORDER: readonly WingId[] = ['eastWing', 'longPorch', 'kennelHouse', 'mapLibrary'];

export const WING = {
  /** Wings open with this lodge level. */
  fromLodge: 5,
  maxLevel: 10,
  /** Price of the first level, and × per level after. */
  costCoins: 250_000_000,
  costFeathers: 10_000_000,
  costGrowth: 6,
  coinsPerLevel: 0.04,
  fetchPerLevel: 0.04,
  lessonPerLevel: 0.03,
  offlineHoursPerLevel: 1,
  flocksPerLevel: 0.03,
} as const;
