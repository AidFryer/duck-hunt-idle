import Decimal from 'break_infinity.js';
import { describe, expect, it } from 'vitest';
import { SCHOOLING } from '../src/data/schooling';
import { jobGear } from '../src/sim/jobs';
import { closeSeason } from '../src/sim/prestige';
import { canStartLesson, finishLesson, lessonMs, startLesson, trackRank } from '../src/sim/schooling';
import { fromPlain, serialize } from '../src/sim/save';
import { createInitialState } from '../src/sim/state';

const rich = () => {
  const s = createInitialState(8);
  s.lodge = 5;
  s.currencies.coins = new Decimal(1e15);
  s.currencies.feathers = new Decimal(1e14);
  return s;
};

describe('Crew Schooling', () => {
  it('one lesson at a time, finishing on real time (even while away)', () => {
    const s = rich();
    const t0 = 1_000_000;
    expect(startLesson(s, 'calling', t0)).toBe(true);
    expect(canStartLesson(s, 'shooting')).toBe(false);
    expect(finishLesson(s, t0 + lessonMs(0) - 1)).toBeNull();
    const before = jobGear(s, 'call');
    // Hours later (the app was closed): the lesson is done the moment we look.
    expect(finishLesson(s, t0 + 6 * 3600_000)).toBe('calling');
    expect(trackRank(s, 'calling')).toBe(1);
    expect(jobGear(s, 'call')).toBeCloseTo(before * (1 + SCHOOLING.perRank), 6);
    expect(jobGear(s, 'tCall')).toBeGreaterThan(jobGear(s, 'shoot'));
  });

  it('ranks are kept when a season closes', () => {
    const s = rich();
    s.schooling.ranks.retrieving = 4;
    s.season.coins = new Decimal(1e10);
    closeSeason(s, 'central');
    expect(trackRank(s, 'retrieving')).toBe(4);
  });

  it('old saves start with no ranks (v30 → v31)', () => {
    const plain = JSON.parse(serialize(createInitialState(2))).s;
    plain.version = 30;
    delete plain.schooling;
    const s = fromPlain(plain);
    expect(s.schooling).toEqual({ ranks: {}, lesson: null, lesson2: null, started: 0, finished: 0 });
  });
});
