import Decimal from 'break_infinity.js';
import { WING, WINGS, type WingId } from '../data/wings';
import { canAfford, type Price } from './economy';
import type { EventSink } from './events';
import type { GameState } from './state';

export const wingLevel = (s: GameState, id: WingId): number => s.wings[id] ?? 0;

/** Wings open once the Grand Lodge stands. */
export const wingsOpen = (s: GameState): boolean => s.lodge >= WING.fromLodge;

/** Price of the next level of a wing (from its current level). */
export function wingPrice(level: number): Price {
  const k = Math.pow(WING.costGrowth, level);
  return { coins: new Decimal(WING.costCoins).mul(k).floor(), feathers: new Decimal(WING.costFeathers).mul(k).floor() };
}

export function canBuildWing(s: GameState, id: WingId): boolean {
  const lv = wingLevel(s, id);
  return wingsOpen(s) && lv < WING.maxLevel && canAfford(s, wingPrice(lv));
}

/** Build a wing up a level. It stays through every season. */
export function buildWing(s: GameState, id: WingId, events?: EventSink): boolean {
  if (!canBuildWing(s, id)) return false;
  const lv = wingLevel(s, id);
  const p = wingPrice(lv);
  s.currencies.coins = s.currencies.coins.sub(p.coins);
  s.currencies.feathers = s.currencies.feathers.sub(p.feathers);
  s.wings[id] = lv + 1;
  events?.push({ type: 'wingBuilt', wing: id, level: lv + 1 });
  return true;
}

/** What the wings add, all together. */
export function wingFx(s: GameState): { coins: number; fetch: number; lessons: number; offlineHours: number; flocks: number } {
  const w = s.wings;
  return {
    coins: 1 + WING.coinsPerLevel * (w.eastWing ?? 0),
    fetch: 1 + WING.fetchPerLevel * (w.kennelHouse ?? 0),
    lessons: 1 - WING.lessonPerLevel * (w.kennelHouse ?? 0),
    offlineHours: WING.offlineHoursPerLevel * (w.mapLibrary ?? 0),
    flocks: 1 + WING.flocksPerLevel * (w.longPorch ?? 0),
  };
}

export const wingName = (id: WingId): string => WINGS[id].name;
