import Decimal from 'break_infinity.js';
import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../src/sim/events';
import { guestSlots } from '../src/sim/guests';
import { botCanDo, doAction } from '../src/sim/hunt';
import { closeSeason } from '../src/sim/prestige';
import { fromPlain, serialize } from '../src/sim/save';
import { classroomFree, finishLesson, lessonsInClass, startLesson } from '../src/sim/schooling';
import { createInitialState } from '../src/sim/state';
import { advance } from '../src/sim/tick';
import { opened } from './helpers';

function rich(seed = 3) {
  const s = opened(createInitialState(seed));
  s.lodge = 4;
  s.currencies.coins = new Decimal(1e15);
  s.currencies.feathers = new Decimal(1e15);
  return s;
}

describe('Legacy perks that change play', () => {
  it('Night Shift keeps birds coming after dark', () => {
    const count = (perk: boolean) => {
      const s = rich(9);
      s.hunt.decoys = 12;
      if (perk) s.legacy.perks.nightShift = 1;
      s.clock.dayTime = 520; // the middle of the night
      const ev: SimEvent[] = [];
      for (let i = 0; i < 6; i++) {
        s.clock.dayTime = 520;
        advance(s, 60, 0.5, ev);
      }
      return ev.filter((e) => e.type === 'flockArrived').length;
    };
    expect(count(true)).toBeGreaterThan(count(false) * 1.5);
  });

  it('Sharp-Eyed Crew takes a golden flock you leave, for half the bonus', () => {
    const s = rich();
    s.hunt.incoming = [{ id: 99, golden: true, species: 'mallard', size: 6, age: 2 }];
    expect(botCanDo(s, 'call')).toBe(false);
    s.legacy.perks.sharpEyed = 1;
    expect(botCanDo(s, 'call')).toBe(false); // you get the first few seconds
    s.hunt.incoming[0]!.age = 9;
    expect(botCanDo(s, 'call')).toBe(true);
    const ev: SimEvent[] = [];
    doAction(s, 'call', 'caller', ev);
    s.hunt.committed[0]!.age = 9;
    const golden = s.stats.goldenShot;
    const coins = s.currencies.coins;
    doAction(s, 'shoot', 'blind', ev);
    const shot = ev.find((e) => e.type === 'goldenShot') as { byCrew?: boolean } | undefined;
    expect(shot?.byCrew).toBe(true);
    expect(s.stats.goldenShot).toBe(golden); // not one of yours
    expect(s.currencies.coins.gt(coins)).toBe(true);
  });

  it('Seed Bank keeps crops and half their levels through a season close', () => {
    const s = rich();
    s.plots[0] = { crop: 'millet', growth: 1, level: 9 };
    s.groundPlots.timber[0] = { crop: 'acorns', growth: 1, level: 4 };
    s.season.coins = new Decimal(1e12);
    const t = s.flyway;
    closeSeason(s, t);
    expect(s.plots[0]!.crop).toBeNull();
    s.plots[0] = { crop: 'millet', growth: 1, level: 9 };
    s.legacy.perks.seedBank = 1;
    s.season.coins = new Decimal(1e12);
    closeSeason(s, t);
    expect(s.plots[0]).toEqual({ crop: 'millet', crop2: null, growth: 0, level: 4 });
  });

  it('Second Classroom runs two lessons at once', () => {
    const s = rich();
    expect(startLesson(s, 'calling', 0)).toBe(true);
    expect(classroomFree(s)).toBe(false);
    s.legacy.perks.secondClassroom = 1;
    expect(startLesson(s, 'calling', 0)).toBe(false); // not the same one twice
    expect(startLesson(s, 'shooting', 0)).toBe(true);
    expect(lessonsInClass(s)).toHaveLength(2);
    finishLesson(s, 1e12);
    expect(s.schooling.ranks).toEqual({ calling: 1, shooting: 1 });
    expect(lessonsInClass(s)).toHaveLength(0);
  });

  it('Old Friends adds a booking to the board', () => {
    const s = rich();
    const base = guestSlots(s);
    s.legacy.perks.oldFriends = 1;
    expect(guestSlots(s)).toBe(base + 1);
  });

  it('perks that left the tree give their stars back (v34 → v35)', () => {
    const plain = JSON.parse(serialize(createInitialState(2))).s;
    plain.version = 34;
    plain.legacy.stars = 2;
    plain.legacy.perks = { headStart: 1, nestEgg: 1, keenEyes: 1, oldMoney: 2 };
    delete plain.schooling.lesson2;
    const s = fromPlain(plain);
    expect(s.legacy.perks).toEqual({ keenEyes: 1, oldMoney: 2 });
    expect(s.legacy.stars).toBe(2 + 1 + 4);
    expect(s.legacy.refunded).toBe(5);
    expect(s.schooling.lesson2).toBeNull();
  });
});
