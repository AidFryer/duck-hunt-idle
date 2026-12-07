/**
 * The weekly challenge: one theme a week (Monday to Monday, UTC, the same
 * week as the online board). Bronze, Silver and Gold are your own targets;
 * the top three on the week's board win that theme's rarest skin.
 */
import type { SkinId } from './skins';

export type ThemeId = 'goose' | 'golden' | 'rare' | 'bag';

export interface ThemeDef {
  id: ThemeId;
  name: string;
  /** What counts, in plain words. */
  counts: string;
  /** The score's unit ("geese"). */
  unit: string;
}

export const THEMES: Record<ThemeId, ThemeDef> = {
  goose: { id: 'goose', name: 'Goose Week', counts: 'Every goose you bring in counts.', unit: 'geese' },
  golden: { id: 'golden', name: 'Golden Week', counts: 'Every golden flock you shoot yourself counts.', unit: 'golden flocks' },
  rare: { id: 'rare', name: 'Rare Bird Week', counts: 'Every rare or legendary bird you bring in counts.', unit: 'rare birds' },
  bag: { id: 'bag', name: 'Big Bag Week', counts: 'Your best single day this week counts.', unit: 'birds in a day' },
};

/**
 * The prizes change every round of four themes, and come back every three
 * rounds (twelve weeks): Gold in a theme's week gives its `gold` skin; the top
 * three on the week's board win its `top` skin.
 */
export const ROUND_SKINS: readonly Record<ThemeId, { gold: SkinId; top: SkinId }>[] = [
  {
    goose: { gold: 'snowDecoys', top: 'ganderBorder' },
    golden: { gold: 'brassCollar', top: 'gildedLodge' },
    rare: { gold: 'clearSpring', top: 'plumeBorder' },
    bag: { gold: 'rustCoats', top: 'duskPond' },
  },
  {
    goose: { gold: 'canadaDecoys', top: 'cattailFrame' },
    golden: { gold: 'leatherCollar', top: 'cedarLodge' },
    rare: { gold: 'moonlitBay', top: 'woodDuckFrame' },
    bag: { gold: 'oliveCoats', top: 'autumnPond' },
  },
  {
    goose: { gold: 'blueGooseDecoys', top: 'honkerFrame' },
    golden: { gold: 'silverCollar', top: 'sunsetLodge' },
    rare: { gold: 'glacierWater', top: 'harlequinFrame' },
    bag: { gold: 'navyCoats', top: 'cranberryBog' },
  },
];
/** The week the first round's prizes were offered (round numbers count from here). */
export const ROUND_ONE_WEEK = '2026-49';

/** The order themes take, week after week. */
export const THEME_ORDER: readonly ThemeId[] = ['goose', 'golden', 'rare', 'bag'];

export const WEEKLY = {
  /** Hours of your pace at the week's start for Bronze, Silver and Gold. */
  tierHours: [3, 10, 25] as const,
  /** Golden Week's smallest targets (golden flocks come at their own pace). */
  goldenTargets: [5, 15, 35] as const,
  /** Golden flocks only count while you play, so Golden Week asks for fewer hours. */
  goldenHours: [2, 6, 14] as const,
  /** Share of daylight in a day (golden flocks come only in daylight). */
  daylight: 0.6,
  /** × your best score in this theme before, for Bronze, Silver and Gold (so each week stretches you). */
  bestMults: [0.4, 0.8, 1.2] as const,
  /** Big Bag Week: × a day's worth of your pace at the week's start. */
  bagMults: [1.2, 1.8, 2.6] as const,
  /** Before the Goose Field opens, this many birds count as one goose. */
  birdsPerGoose: 20,
  /** Smallest share of birds a theme counts (geese or rare birds), for setting targets. */
  minShare: 0.02,
  /** Seconds of income each tier pays, and the floor. */
  rewardSeconds: [2400, 6000, 12000] as const,
  minCoins: [500, 1500, 4000] as const,
  minFeathers: [60, 180, 450] as const,
} as const;

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold'] as const;
