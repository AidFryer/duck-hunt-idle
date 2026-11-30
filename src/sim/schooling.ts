import { wingFx } from './wings';
import Decimal from 'break_infinity.js';
import { SCHOOLING, TRACKS, TRACK_ORDER, type TrackId } from '../data/schooling';
import type { JobId } from '../data/economy';
import type { Price } from './economy';
import type { EventSink } from './events';
import type { GameState } from './state';

export function trackRank(state: GameState, t: TrackId): number {
  return state.schooling.ranks[t] ?? 0;
}

/** Price of the lesson that takes a track to its next rank. */
export function lessonPrice(rank: number): Price {
  const k = Math.pow(SCHOOLING.costGrowth, rank);
  return { coins: new Decimal(SCHOOLING.costCoins * k).floor(), feathers: new Decimal(SCHOOLING.costFeathers * k).floor() };
}

/** Real milliseconds the next lesson for a track takes. */
export function lessonMs(rank: number, state?: GameState): number {
  const base = (SCHOOLING.minutes[Math.min(rank, SCHOOLING.minutes.length - 1)] ?? 480) * 60_000;
  // The Kennel House's schoolroom makes lessons shorter.
  return Math.round(base * (state ? wingFx(state).lessons : 1));
}

export function canStartLesson(state: GameState, t: TrackId): boolean {
  if (state.lodge < 2 || state.schooling.lesson) return false;
  const rank = trackRank(state, t);
  if (rank >= SCHOOLING.maxRank) return false;
  const p = lessonPrice(rank);
  return state.currencies.coins.gte(p.coins) && state.currencies.feathers.gte(p.feathers);
}

/** Start a lesson (one at a time). `now` is wall-clock ms. */
export function startLesson(state: GameState, t: TrackId, now: number, events?: EventSink): boolean {
  if (!canStartLesson(state, t)) return false;
  const rank = trackRank(state, t);
  const p = lessonPrice(rank);
  state.currencies.coins = state.currencies.coins.sub(p.coins);
  state.currencies.feathers = state.currencies.feathers.sub(p.feathers);
  state.schooling.lesson = { track: t, startedAt: now, endsAt: now + lessonMs(rank, state) };
  state.schooling.started += 1;
  events?.push({ type: 'lessonStarted', track: t });
  return true;
}

/** Finish the lesson if its time is up. Returns the track that ranked up, or null. */
export function finishLesson(state: GameState, now: number, events?: EventSink): TrackId | null {
  const l = state.schooling.lesson;
  if (!l || now < l.endsAt) return null;
  const rank = Math.min(SCHOOLING.maxRank, trackRank(state, l.track) + 1);
  state.schooling.ranks[l.track] = rank;
  state.schooling.lesson = null;
  state.schooling.finished += 1;
  events?.push({ type: 'lessonDone', track: l.track, rank });
  return l.track;
}

/** Take time off the lesson in session (a gift). */
export function hurryLesson(state: GameState, ms: number): boolean {
  const l = state.schooling.lesson;
  if (!l) return false;
  l.endsAt = Math.max(l.startedAt, l.endsAt - ms);
  return true;
}

let cacheKey = '';
let cache: Partial<Record<JobId, number>> = {};

/** × speed each job gets from its crew role's Schooling rank. */
export function schoolingSpeed(state: GameState, job: JobId): number {
  const r = state.schooling.ranks;
  const key = TRACK_ORDER.map((t) => r[t] ?? 0).join(',');
  if (key !== cacheKey) {
    cacheKey = key;
    cache = {};
    for (const t of TRACK_ORDER) for (const j of TRACKS[t].jobs) cache[j] = 1 + SCHOOLING.perRank * (r[t] ?? 0);
  }
  return cache[job] ?? 1;
}
