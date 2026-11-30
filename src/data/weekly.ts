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
  /** Skin for reaching Gold. */
  goldSkin: SkinId;
  /** Skin for the top three on the week's board. */
  topSkin: SkinId;
}

export const THEMES: Record<ThemeId, ThemeDef> = {
  goose: { id: 'goose', name: 'Goose Week', counts: 'Every goose you bring in counts.', unit: 'geese', goldSkin: 'snowDecoys', topSkin: 'ganderBorder' },
  golden: { id: 'golden', name: 'Golden Week', counts: 'Every golden flock you shoot yourself counts.', unit: 'golden flocks', goldSkin: 'brassCollar', topSkin: 'gildedLodge' },
  rare: { id: 'rare', name: 'Rare Bird Week', counts: 'Every rare or legendary bird you bring in counts.', unit: 'rare birds', goldSkin: 'clearSpring', topSkin: 'plumeBorder' },
  bag: { id: 'bag', name: 'Big Bag Week', counts: 'Your best single day this week counts.', unit: 'birds in a day', goldSkin: 'rustCoats', topSkin: 'duskPond' },
};

/** The order themes take, week after week. */
export const THEME_ORDER: readonly ThemeId[] = ['goose', 'golden', 'rare', 'bag'];

export const WEEKLY = {
  /** Hours of your pace at the week's start for Bronze, Silver and Gold. */
  tierHours: [1.5, 5, 12] as const,
  /** Golden Week's targets (golden flocks come at their own pace). */
  goldenTargets: [5, 15, 35] as const,
  /** Big Bag Week: × a day's worth of your pace at the week's start. */
  bagMults: [1, 1.5, 2.2] as const,
  /** Before the Goose Field opens, this many birds count as one goose. */
  birdsPerGoose: 20,
  /** Smallest share of birds a theme counts (geese or rare birds), for setting targets. */
  minShare: 0.02,
  /** Seconds of income each tier pays, and the floor. */
  rewardSeconds: [1200, 2700, 5400] as const,
  minCoins: [500, 1500, 4000] as const,
  minFeathers: [60, 180, 450] as const,
} as const;

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold'] as const;
