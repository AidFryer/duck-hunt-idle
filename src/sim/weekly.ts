import Decimal from 'break_infinity.js';
import { SPECIES_ORDER, SPECIES } from '../data/species';
import { ROUND_ONE_WEEK, ROUND_SKINS, THEME_ORDER, WEEKLY, type ThemeId } from '../data/weekly';
import type { SkinId } from '../data/skins';
import { grantSkin } from './cosmetics';
import { nice } from './dailyBoard';
import { groundOpen } from './economy';
import { GOLDEN } from '../data/economy';
import { goldenPace } from './hunt';
import type { EventSink } from './events';
import { emptyWeekly, type GameState } from './state';

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const pad = (n: number) => String(n).padStart(2, '0');

/** The ISO week (UTC) a moment falls in, as 'IYYY-IW' (the same key as the online board). */
export function weekKey(ms: number): string {
  const d = new Date(ms);
  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const dow = (new Date(day).getUTCDay() + 6) % 7; // Monday = 0
  const thursday = day + (3 - dow) * DAY_MS;
  const year = new Date(thursday).getUTCFullYear();
  const week = 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / WEEK_MS);
  return `${year}-${pad(week)}`;
}

/** Monday 00:00 UTC of a week key. */
export function weekStart(key: string): number {
  const [y, w] = key.split('-').map(Number) as [number, number];
  const jan4 = Date.UTC(y, 0, 4);
  const dow = (new Date(jan4).getUTCDay() + 6) % 7;
  return jan4 - dow * DAY_MS + (w - 1) * WEEK_MS;
}

/** When a week ends (the next Monday, 00:00 UTC). */
export const weekEnd = (key: string): number => weekStart(key) + WEEK_MS;

/** The week before. */
export const previousWeek = (key: string): string => weekKey(weekStart(key) - DAY_MS);

const weeksOf = (key: string): number => Math.round((weekStart(key) - Date.UTC(1970, 0, 5)) / WEEK_MS);
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Each week's theme, in a steady rotation (it never skips at the year's end). */
export function themeOf(key: string): ThemeId {
  return THEME_ORDER[mod(weeksOf(key), THEME_ORDER.length)]!;
}

/** Which round of prizes a week belongs to (rounds change every four weeks and repeat every three). */
export function roundOf(key: string): number {
  const n = THEME_ORDER.length;
  return mod(Math.floor(weeksOf(key) / n) - Math.floor(weeksOf(ROUND_ONE_WEEK) / n), ROUND_SKINS.length);
}

/** The Gold and top-three skins on offer in a week. */
export function weekSkins(key: string): { gold: SkinId; top: SkinId } {
  return ROUND_SKINS[roundOf(key)]![themeOf(key)];
}

/** Weeks until a skin is on offer again from the week `fromKey` (0 = this week). */
export function weeksUntilSkin(skin: SkinId, fromKey: string): { weeks: number; theme: ThemeId; top: boolean } | null {
  const start = weekStart(fromKey);
  const span = THEME_ORDER.length * ROUND_SKINS.length;
  for (let w = 0; w < span; w++) {
    const key = weekKey(start + w * WEEK_MS + DAY_MS);
    const s = weekSkins(key);
    if (s.gold === skin || s.top === skin) return { weeks: w, theme: themeOf(key), top: s.top === skin };
  }
  return null;
}

const RARE = SPECIES_ORDER.filter((id) => SPECIES[id].rarity === 'rare' || SPECIES[id].rarity === 'legendary');

function rareCount(s: GameState): number {
  let n = 0;
  for (const id of RARE) n += s.guide[id]?.count ?? 0;
  return n;
}

/** The running count a theme measures (the week's score grows by its rises). */
export function themeCounter(s: GameState, theme: ThemeId): number {
  switch (theme) {
    case 'goose':
      // Before the Goose Field opens, every 20 birds count as a goose.
      return s.stats.geese + (groundOpen(s, 'field') ? 0 : Math.floor(s.stats.lifetimeBirds / WEEKLY.birdsPerGoose));
    case 'golden': return s.stats.goldenShot;
    case 'rare': return rareCount(s);
    case 'bag': return Math.max(s.weekly.bagBest, s.hunt.bag);
  }
}

/** Bronze, Silver and Gold for a theme, from the pace right now. */
export function targetsFor(s: GameState, theme: ThemeId): [number, number, number] {
  const rate = Math.max(0, s.volley.birdsRate);
  const birds = Math.max(1, s.stats.lifetimeBirds);
  const [b, si, g] = WEEKLY.tierHours;
  const fromShare = (share: number, floors: readonly [number, number, number]): [number, number, number] =>
    [b, si, g].map((h, i) => nice(Math.max(floors[i]!, rate * share * h * 3600))) as [number, number, number];
  let base: [number, number, number];
  switch (theme) {
    case 'golden': {
      // Golden flocks an hour of daylight play brings, at your lodge's pace.
      const perHour = s.lodge < GOLDEN.fromLodge ? 0 : (3600 / ((GOLDEN.minGap + GOLDEN.maxGap) / 2)) * goldenPace(s) * WEEKLY.daylight;
      base = WEEKLY.goldenHours.map((h, i) => nice(Math.max(WEEKLY.goldenTargets[i]!, perHour * h))) as [number, number, number];
      break;
    }
    case 'bag': {
      const day = rate * 600;
      base = WEEKLY.bagMults.map((m, i) => nice(Math.max([60, 100, 150][i]!, day * m))) as [number, number, number];
      break;
    }
    case 'goose': {
      const share = groundOpen(s, 'field') ? Math.max(WEEKLY.minShare, s.stats.geese / birds) : 1 / WEEKLY.birdsPerGoose;
      base = fromShare(share, [10, 30, 80]);
      break;
    }
    case 'rare':
      base = fromShare(Math.max(WEEKLY.minShare, rareCount(s) / birds), [3, 10, 25]);
      break;
  }
  // Each week of a theme stretches you a little past your best one before.
  const best = s.weekly.best[theme] ?? 0;
  return base.map((t, i) => Math.max(t, nice(best * WEEKLY.bestMults[i]!))) as [number, number, number];
}

/** Fold the latest counts into the week's score. */
function tally(s: GameState): void {
  const w = s.weekly;
  const now = themeCounter(s, w.theme);
  if (w.theme === 'bag') {
    w.score = Math.max(w.score, now);
  } else {
    if (now > w.last) w.score += now - w.last;
    w.last = now;
  }
}

/** How many tiers are reached but not yet claimed. */
export function weeklyReady(s: GameState): number {
  const w = s.weekly;
  let n = 0;
  for (let t = w.claimed; t < 3; t++) if (w.targets[t]! > 0 && w.score >= w.targets[t]!) n++;
  return n;
}

/** What a tier pays now. */
export function tierReward(s: GameState, tier: number): { coins: number; feathers: number } {
  return {
    coins: Math.round(Math.max(WEEKLY.minCoins[tier]!, s.volley.coinsRate * WEEKLY.rewardSeconds[tier]!)),
    feathers: Math.round(Math.max(WEEKLY.minFeathers[tier]!, s.volley.feathersRate * WEEKLY.rewardSeconds[tier]!)),
  };
}

/** Claim the next tier, if it's reached. Gold also hands over the theme's skin. */
export function claimWeeklyTier(s: GameState, events?: EventSink): boolean {
  const w = s.weekly;
  const tier = w.claimed;
  if (tier >= 3 || w.targets[tier]! <= 0 || w.score < w.targets[tier]!) return false;
  const r = tierReward(s, tier);
  s.currencies.coins = s.currencies.coins.add(new Decimal(r.coins));
  s.currencies.feathers = s.currencies.feathers.add(new Decimal(r.feathers));
  w.claimed = tier + 1;
  const skin = tier === 2 ? weekSkins(w.key).gold : null;
  const fresh = skin ? grantSkin(s, skin) : false;
  events?.push({ type: 'weeklyTier', tier, coins: r.coins, feathers: r.feathers, skin: fresh ? skin : null });
  return true;
}

/**
 * Keep the week up to date: a new week (Monday, UTC) brings a new theme and
 * targets; tiers reached but never claimed are handed over as it turns.
 * Returns true if the week changed.
 */
export function checkWeek(s: GameState, nowMs: number, events?: EventSink): boolean {
  const key = weekKey(nowMs);
  const w = s.weekly;
  if (w.key === key) {
    tally(s);
    return false;
  }
  if (w.key) {
    tally(s);
    while (claimWeeklyTier(s, events));
  }
  const old = s.weekly;
  const theme = themeOf(key);
  const best = { ...old.best };
  if (old.key) best[old.theme] = Math.max(best[old.theme] ?? 0, Math.floor(old.score));
  s.weekly = {
    ...emptyWeekly(),
    key,
    theme,
    pendingResult: old.key && old.score > 0 ? old.key : '',
    pendingSilver: !!old.key && old.targets[1] > 0 && old.score >= old.targets[1],
    lastResult: old.lastResult,
    best,
  };
  s.weekly.targets = targetsFor(s, theme);
  s.weekly.last = themeCounter(s, theme);
  events?.push({ type: 'weeklyNew', theme });
  return true;
}

/** Last week's place on the online board came back: the top three win the theme's rarest skin. */
export function applyWeekResult(s: GameState, key: string, rank: number, players: number, events?: EventSink): boolean {
  if (!key || s.weekly.pendingResult !== key) return false;
  const theme = themeOf(key);
  s.weekly.pendingResult = '';
  if (rank < 1 || players < 1) return true;
  s.weekly.lastResult = { key, theme, rank, players };
  const skin = weekSkins(key).top;
  // The top three win the rare skin, as long as they reached Silver that week.
  const silver = s.weekly.pendingSilver;
  const won = rank <= 3 && silver && grantSkin(s, skin);
  events?.push({ type: 'weeklyPrize', theme, rank, players, skin: won ? skin : null, missedSilver: rank <= 3 && !silver });
  return true;
}
