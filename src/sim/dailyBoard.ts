import Decimal from 'break_infinity.js';
import { DAILY_BOARD, type DailyKind } from '../data/dailyTasks';
import { SPECIES_ORDER, speciesAt } from '../data/species';
import { GROUND_ORDER } from '../data/economy';
import { plotsOf } from './crops';
import { groundOpen } from './economy';
import type { EventSink } from './events';
import { speciesAvailable, speciesFound } from './progression';
import { classroomFree, hurryLesson } from './schooling';
import type { DailyTask, GameState } from './state';

/** The running count a task kind measures (tasks track the change since the day's board was made). */
export function dailyCounter(s: GameState, kind: DailyKind): number {
  const hand = s.stats.manualByJob;
  switch (kind) {
    case 'golden': return s.stats.goldenShot;
    case 'guests': return s.guests.served;
    case 'birds': return s.stats.lifetimeBirds;
    case 'geese': return s.stats.geese;
    case 'timber': return s.stats.timberBirds;
    case 'newKind': return speciesFound(s);
    case 'plotLevels': return GROUND_ORDER.reduce((a, g) => a + plotsOf(s, g).reduce((b, p) => b + p.level, 0), 0);
    case 'lesson': return s.schooling.started;
    case 'handFetch': return (hand.retrieve ?? 0) + (hand.fRetrieve ?? 0) + (hand.tRetrieve ?? 0) + (hand.bRetrieve ?? 0);
    case 'handShots': return (hand.shoot ?? 0) + (hand.fShoot ?? 0) + (hand.tShoot ?? 0) + (hand.bShoot ?? 0);
    case 'volley': return s.volley.fired;
  }
}

/** Progress on a task (0 … target). Plot levels can drop at a season close, so never below 0. */
export function taskProgress(s: GameState, t: DailyTask): number {
  return Math.max(0, Math.min(t.target, dailyCounter(s, t.kind) - t.base));
}

/** Rounds to a friendly number (2, 5, 10, 25, 50, 100 …). */
export function nice(n: number): number {
  if (n <= 10) return Math.max(1, Math.round(n));
  const p = Math.pow(10, Math.floor(Math.log10(n)));
  const m = n / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * p;
}

/** Can this kind of task be done right now? */
function possible(s: GameState, kind: DailyKind): boolean {
  switch (kind) {
    case 'golden': return s.lodge >= 2;
    case 'guests': return s.lodge >= 3;
    case 'geese': return groundOpen(s, 'field');
    case 'timber': return groundOpen(s, 'timber');
    case 'newKind':
      return SPECIES_ORDER.some((id) => !(s.guide[id]?.count) && speciesAvailable(s, id) && GROUND_ORDER.some((g) => groundOpen(s, g) && speciesAt(g, id)));
    case 'plotLevels': return s.lodge >= 2;
    case 'lesson': return s.lodge >= 2 && classroomFree(s);
    case 'volley': return s.volley.unlocked;
    default: return true;
  }
}

function targetFor(s: GameState, kind: DailyKind): number {
  const perMin = Math.max(1, s.volley.birdsRate * 60);
  switch (kind) {
    case 'golden': return 2 + (s.lodge >= 4 ? 1 : 0);
    case 'guests': return 2;
    case 'birds': return nice(Math.max(100, perMin * DAILY_BOARD.paceMinutes));
    case 'geese': return nice(Math.max(50, perMin * DAILY_BOARD.paceMinutes * 0.05));
    case 'timber': return nice(Math.max(80, perMin * DAILY_BOARD.paceMinutes * 0.12));
    case 'plotLevels': return 3;
    case 'handFetch': return 25;
    case 'handShots': return 15;
    default: return 1;
  }
}

/** A little seeded random from the date, so the day's tasks are the same all day. */
function seeded(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const POOL: readonly DailyKind[] = ['golden', 'guests', 'birds', 'geese', 'timber', 'newKind', 'plotLevels', 'lesson', 'handFetch', 'handShots', 'volley'];

/** A new board for a new day (the streak carries on). Returns true if it changed. */
export function refreshBoard(s: GameState, dayKey: string): boolean {
  if (s.dailyBoard.day === dayKey) return false;
  const rnd = seeded(dayKey);
  const kinds = POOL.filter((k) => possible(s, k));
  const picked: DailyKind[] = [];
  // Always one "bring in birds" style task, then two others.
  const main: DailyKind[] = kinds.filter((k) => k === 'birds' || k === 'geese' || k === 'timber');
  picked.push(main[Math.floor(rnd() * main.length)] ?? 'birds');
  const rest = kinds.filter((k) => !picked.includes(k) && !main.includes(k));
  while (picked.length < DAILY_BOARD.tasks && rest.length > 0) picked.push(rest.splice(Math.floor(rnd() * rest.length), 1)[0]!);
  s.dailyBoard.day = dayKey;
  s.dailyBoard.tasks = picked.map((kind) => ({ kind, target: targetFor(s, kind), base: dailyCounter(s, kind), claimed: false }));
  return true;
}

/** Coins and feathers a task pays now (about ten minutes of income). */
export function taskReward(s: GameState): { coins: number; feathers: number } {
  return {
    coins: Math.round(Math.max(DAILY_BOARD.minCoins, s.volley.coinsRate * DAILY_BOARD.rewardSeconds)),
    feathers: Math.round(Math.max(DAILY_BOARD.minFeathers, s.volley.feathersRate * DAILY_BOARD.rewardSeconds)),
  };
}

/** Yesterday's date key for a YYYY-MM-DD key. */
export function previousDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  const t = new Date(y, m - 1, d - 1);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}

/** The streak day you'd be on if you finished today's board. */
export function nextStreakDay(s: GameState): number {
  const st = s.dailyBoard.streak;
  if (st.lastDay === s.dailyBoard.day) return st.count;
  const carries = st.lastDay === previousDay(s.dailyBoard.day) && st.count < DAILY_BOARD.streakDays;
  return carries ? st.count + 1 : 1;
}

/** Claim a finished task. Finishing all three also hands out the streak gift. */
export function claimTask(s: GameState, i: number, events?: EventSink): boolean {
  const t = s.dailyBoard.tasks[i];
  if (!t || t.claimed || taskProgress(s, t) < t.target) return false;
  const r = taskReward(s);
  t.claimed = true;
  pay(s, r.coins, r.feathers);
  events?.push({ type: 'dailyTaskClaimed', coins: r.coins, feathers: r.feathers });
  if (s.dailyBoard.tasks.every((x) => x.claimed)) {
    const day = nextStreakDay(s);
    const k = DAILY_BOARD.streakSeconds * day;
    const coins = Math.round(Math.max(DAILY_BOARD.minCoins * day, s.volley.coinsRate * k));
    const feathers = Math.round(Math.max(DAILY_BOARD.minFeathers * day, s.volley.feathersRate * k));
    pay(s, coins, feathers);
    const hurried = day === DAILY_BOARD.streakDays && hurryLesson(s, DAILY_BOARD.streakHurryMs);
    s.dailyBoard.streak = { count: day, lastDay: s.dailyBoard.day, best: Math.max(s.dailyBoard.streak.best, day) };
    events?.push({ type: 'streakDay', day, coins, feathers, hurried });
  }
  return true;
}

/** A gift, not earnings: it doesn't count toward lifetime stats or Flyway Stars. */
function pay(s: GameState, coins: number, feathers: number): void {
  s.currencies.coins = s.currencies.coins.add(new Decimal(coins));
  s.currencies.feathers = s.currencies.feathers.add(new Decimal(feathers));
}
