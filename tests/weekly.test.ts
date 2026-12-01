import Decimal from 'break_infinity.js';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../src/data/weekly';
import { grantSkin, skinFx, takeOffSkin, wearSkin } from '../src/sim/cosmetics';
import { flockDraw } from '../src/sim/economy';
import type { SimEvent } from '../src/sim/events';
import { jobGear } from '../src/sim/jobs';
import { fromPlain, toPlain } from '../src/sim/save';
import { createInitialState } from '../src/sim/state';
import { coinMultiplier } from '../src/sim/upgrades';
import { weekSkins, applyWeekResult, checkWeek, claimWeeklyTier, previousWeek, themeOf, weekEnd, weekKey, weeklyReady, weekStart } from '../src/sim/weekly';
import { opened } from './helpers';

const at = (iso: string) => Date.parse(iso);

describe('week keys', () => {
  it('match ISO weeks in UTC, like the online board', () => {
    expect(weekKey(at('2026-11-30T00:00:00Z'))).toBe('2026-49'); // a Monday
    expect(weekKey(at('2026-11-29T23:59:59Z'))).toBe('2026-48'); // Sunday night
    expect(weekKey(at('2027-01-01T12:00:00Z'))).toBe('2026-53'); // 2026 has 53 weeks
    expect(weekKey(at('2027-01-04T00:00:00Z'))).toBe('2027-01');
    expect(weekKey(at('2025-12-29T00:00:00Z'))).toBe('2026-01'); // a Monday in the old year
    expect(weekKey(at('2024-12-31T00:00:00Z'))).toBe('2025-01');
  });

  it('know where a week starts and ends', () => {
    expect(new Date(weekStart('2026-49')).toISOString()).toBe('2026-11-30T00:00:00.000Z');
    expect(new Date(weekEnd('2026-53')).toISOString()).toBe('2027-01-04T00:00:00.000Z');
    expect(previousWeek('2027-01')).toBe('2026-53');
    expect(previousWeek('2026-49')).toBe('2026-48');
  });

  it('rotate through every theme in turn, even over the new year', () => {
    const keys = ['2026-50', '2026-51', '2026-52', '2026-53', '2027-01', '2027-02', '2027-03', '2027-04'];
    const themes = keys.map(themeOf);
    for (let i = 1; i < themes.length; i++) expect(themes[i]).not.toBe(themes[i - 1]);
    expect(new Set(themes.slice(0, 4)).size).toBe(4);
    expect(themes.slice(4)).toEqual(themes.slice(0, 4));
  });
});

describe('weekly challenge', () => {
  function weekOf(theme: keyof typeof THEMES): number {
    // Find a Monday with this theme.
    for (let w = 0; w < 8; w++) {
      const ms = at('2026-11-30T12:00:00Z') + w * 7 * 86_400_000;
      if (themeOf(weekKey(ms)) === theme) return ms;
    }
    throw new Error('no week');
  }

  it('starts a week with targets that climb, and scores only what comes after', () => {
    const s = opened(createInitialState(4));
    s.stats.goldenShot = 40;
    const now = weekOf('golden');
    const ev: SimEvent[] = [];
    expect(checkWeek(s, now, ev)).toBe(true);
    expect(ev.some((e) => e.type === 'weeklyNew')).toBe(true);
    const [b, si, g] = s.weekly.targets;
    expect(b).toBeGreaterThan(0);
    expect(si).toBeGreaterThan(b);
    expect(g).toBeGreaterThan(si);
    expect(s.weekly.score).toBe(0);
    s.stats.goldenShot += 3;
    checkWeek(s, now + 1000);
    expect(s.weekly.score).toBe(3);
  });

  it('keeps its score when a season close drops the counters', () => {
    const s = opened(createInitialState(4));
    const now = weekOf('goose');
    s.stats.geese = 100;
    s.unlocks.field = 1;
    checkWeek(s, now);
    s.stats.geese = 150;
    checkWeek(s, now + 1000);
    const before = s.weekly.score;
    expect(before).toBeGreaterThan(0);
    s.stats.geese = 10; // as if a counter fell
    checkWeek(s, now + 2000);
    expect(s.weekly.score).toBe(before);
    s.stats.geese = 15;
    checkWeek(s, now + 3000);
    expect(s.weekly.score).toBe(before + 5);
  });

  it('pays Bronze, Silver and Gold in order; Gold gives the theme skin and puts it on', () => {
    const s = opened(createInitialState(4));
    const now = weekOf('golden');
    checkWeek(s, now);
    expect(claimWeeklyTier(s)).toBe(false);
    s.stats.goldenShot += s.weekly.targets[2];
    checkWeek(s, now + 1000);
    expect(weeklyReady(s)).toBe(3);
    const coins = s.currencies.coins;
    const ev: SimEvent[] = [];
    expect(claimWeeklyTier(s, ev)).toBe(true);
    expect(s.currencies.coins.gt(coins)).toBe(true);
    expect(claimWeeklyTier(s, ev)).toBe(true);
    expect(claimWeeklyTier(s, ev)).toBe(true);
    expect(claimWeeklyTier(s, ev)).toBe(false);
    const skin = weekSkins(weekKey(now)).gold;
    expect(s.cosmetics.owned).toContain(skin);
    expect(s.cosmetics.equipped.collar).toBe(skin);
  });

  it('hands over tiers you reached but never claimed when the week turns', () => {
    const s = opened(createInitialState(4));
    const now = weekOf('golden');
    checkWeek(s, now);
    s.stats.goldenShot += s.weekly.targets[0];
    const coins = s.currencies.coins;
    const ev: SimEvent[] = [];
    checkWeek(s, now + 7 * 86_400_000, ev);
    expect(ev.filter((e) => e.type === 'weeklyTier')).toHaveLength(1);
    expect(s.currencies.coins.gt(coins)).toBe(true);
    expect(s.weekly.claimed).toBe(0);
    expect(s.weekly.pendingResult).toBe(weekKey(now));
  });

  it('the top three on last week\'s board win the rare skin, once', () => {
    const s = opened(createInitialState(4));
    const last = weekOf('rare');
    checkWeek(s, last);
    s.weekly.score = s.weekly.targets[1]; // reached Silver
    checkWeek(s, last + 7 * 86_400_000);
    const key = weekKey(last);
    expect(applyWeekResult(s, '2000-01', 1, 9)).toBe(false); // not the week we're waiting on
    const ev: SimEvent[] = [];
    expect(applyWeekResult(s, key, 2, 9, ev)).toBe(true);
    expect(s.cosmetics.owned).toContain(weekSkins(key).top);
    expect(s.weekly.lastResult).toMatchObject({ rank: 2, players: 9 });
    expect(applyWeekResult(s, key, 2, 9)).toBe(false);
  });

  it('big bag week keeps the best day', () => {
    const s = opened(createInitialState(4));
    const now = weekOf('bag');
    checkWeek(s, now);
    s.hunt.bag = 300;
    checkWeek(s, now + 1000);
    s.weekly.bagBest = 300;
    s.hunt.bag = 20;
    checkWeek(s, now + 2000);
    expect(s.weekly.score).toBe(300);
  });
});

describe('skins', () => {
  it('lift things only while worn', () => {
    const s = opened(createInitialState(4));
    s.currencies.coins = new Decimal(0);
    const flocks = flockDraw(s);
    const coins = coinMultiplier(s);
    const fetch = jobGear(s, 'retrieve');
    expect(wearSkin(s, 'snowDecoys')).toBe(false); // not owned
    grantSkin(s, 'snowDecoys');
    grantSkin(s, 'gildedLodge');
    grantSkin(s, 'brassCollar');
    expect(flockDraw(s)).toBeCloseTo(flocks * 1.02);
    expect(coinMultiplier(s)).toBeCloseTo(coins * 1.02);
    expect(jobGear(s, 'retrieve')).toBeCloseTo(fetch * 1.02);
    expect(takeOffSkin(s, 'decoys')).toBe(true);
    expect(flockDraw(s)).toBeCloseTo(flocks);
    expect(skinFx(s).flocks).toBe(0);
  });

  it('one per spot: a second frame replaces the first', () => {
    const s = opened(createInitialState(4));
    grantSkin(s, 'ganderBorder');
    grantSkin(s, 'plumeBorder');
    expect(s.cosmetics.equipped.border).toBe('ganderBorder');
    wearSkin(s, 'plumeBorder');
    expect(s.cosmetics.equipped.border).toBe('plumeBorder');
    expect(skinFx(s).coins).toBeCloseTo(0.01);
  });
});

describe('v32 → v33 migration', () => {
  it('adds the weekly challenge and an empty skin box', () => {
    const plain = toPlain(createInitialState(2)) as Record<string, unknown>;
    delete plain.weekly;
    delete plain.cosmetics;
    plain.version = 32;
    const s = fromPlain(plain);
    expect(s.weekly.key).toBe('');
    expect(s.cosmetics).toEqual({ owned: [], equipped: {} });
  });
});

describe('skin rounds', () => {
  it('rounds change every four weeks and come back every twelve', async () => {
    const { roundOf, weekSkins, weekStart } = await import('../src/sim/weekly');
    const at = (w: number) => weekKey(weekStart('2026-49') + w * 7 * 86_400_000 + 3_600_000);
    expect(roundOf('2026-49')).toBe(0);
    const rounds = Array.from({ length: 24 }, (_, w) => roundOf(at(w)));
    // Each round lasts a block of four weeks (aligned to the theme rotation).
    for (let w = 0; w < 24; w++) expect(rounds[w]).toBe(rounds[(w + 12) % 24]);
    expect(new Set(rounds).size).toBe(3);
    // Twelve weeks offer 24 different prizes.
    const prizes = new Set<string>();
    for (let w = 0; w < 12; w++) {
      const k = weekSkins(at(w));
      prizes.add(k.gold);
      prizes.add(k.top);
    }
    expect(prizes.size).toBe(24);
  });

  it('every skin is on offer at some point, and each slot matches its prize', async () => {
    const { weeksUntilSkin } = await import('../src/sim/weekly');
    const { SKIN_ORDER } = await import('../src/data/skins');
    for (const id of SKIN_ORDER) {
      const n = weeksUntilSkin(id, '2026-49');
      expect(n, id).not.toBeNull();
      expect(n!.weeks).toBeLessThan(12);
    }
  });
});

describe('weekly challenge keeps stretching you', () => {
  const mondays = (n: number) => Date.parse('2026-11-30T12:00:00Z') + n * 7 * 86_400_000;

  it('a top-three place without Silver wins no skin', async () => {
    const { applyWeekResult, checkWeek, weekKey } = await import('../src/sim/weekly');
    const s = opened(createInitialState(4));
    checkWeek(s, mondays(0));
    s.weekly.score = 1;
    checkWeek(s, mondays(1));
    const ev: SimEvent[] = [];
    expect(applyWeekResult(s, weekKey(mondays(0)), 1, 5, ev)).toBe(true);
    expect(s.cosmetics.owned).toHaveLength(0);
    expect((ev[0] as { missedSilver?: boolean }).missedSilver).toBe(true);
  });

  it('next time the theme comes round, the targets grow from your best', async () => {
    const { checkWeek } = await import('../src/sim/weekly');
    const s = opened(createInitialState(4));
    s.lodge = 3;
    checkWeek(s, mondays(0));
    const theme = s.weekly.theme;
    const gold = s.weekly.targets[2];
    s.weekly.score = gold * 4;
    for (let w = 1; w <= 4; w++) checkWeek(s, mondays(w));
    expect(s.weekly.theme).toBe(theme);
    expect(s.weekly.best[theme]).toBe(gold * 4);
    expect(s.weekly.targets[2]).toBeGreaterThan(gold * 4);
  });

  it('golden week targets follow how often golden flocks come', async () => {
    const { targetsFor } = await import('../src/sim/weekly');
    const s = opened(createInitialState(4));
    s.lodge = 3;
    const plain = targetsFor(s, 'golden');
    s.upgrades.mapRoom = 5;
    expect(targetsFor(s, 'golden')[2]).toBeGreaterThan(plain[2]);
  });
});
