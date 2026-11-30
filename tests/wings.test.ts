import Decimal from 'break_infinity.js';
import { describe, expect, it } from 'vitest';
import { WING } from '../src/data/wings';
import { flockDraw } from '../src/sim/economy';
import { jobGear } from '../src/sim/jobs';
import { closeSeason } from '../src/sim/prestige';
import { fromPlain, serialize } from '../src/sim/save';
import { lessonMs } from '../src/sim/schooling';
import { createInitialState } from '../src/sim/state';
import { coinMultiplier, offlineCapSeconds } from '../src/sim/upgrades';
import { buildWing, canBuildWing, wingPrice } from '../src/sim/wings';
import { opened } from './helpers';

function grand() {
  const s = opened(createInitialState(5));
  s.lodge = 5;
  s.currencies.coins = new Decimal(1e30);
  s.currencies.feathers = new Decimal(1e30);
  return s;
}

describe('lodge wings', () => {
  it('open with the Grand Lodge, and cost more each level', () => {
    const s = grand();
    s.lodge = 4;
    expect(canBuildWing(s, 'eastWing')).toBe(false);
    s.lodge = 5;
    expect(buildWing(s, 'eastWing')).toBe(true);
    expect(wingPrice(1).coins.gt(wingPrice(0).coins.mul(5))).toBe(true);
    for (let i = 0; i < 20; i++) buildWing(s, 'eastWing');
    expect(s.wings.eastWing).toBe(WING.maxLevel);
  });

  it('each wing does its job', () => {
    const s = grand();
    const coins = coinMultiplier(s);
    const flocks = flockDraw(s, 'bay');
    const fetch = jobGear(s, 'bRetrieve');
    const away = offlineCapSeconds(s);
    const lesson = lessonMs(3, s);
    for (const w of ['eastWing', 'longPorch', 'kennelHouse', 'mapLibrary'] as const) {
      buildWing(s, w);
      buildWing(s, w);
    }
    expect(coinMultiplier(s)).toBeCloseTo(coins * 1.08);
    expect(flockDraw(s, 'bay')).toBeCloseTo(flocks * 1.06);
    expect(jobGear(s, 'bRetrieve')).toBeCloseTo(fetch * 1.08);
    expect(offlineCapSeconds(s)).toBe(away + 2 * 3600);
    expect(lessonMs(3, s)).toBeCloseTo(lesson * 0.94, -2);
  });

  it('stay through a closed season', () => {
    const s = grand();
    buildWing(s, 'longPorch');
    buildWing(s, 'mapLibrary');
    s.season.coins = new Decimal(1e12);
    closeSeason(s, 'central');
    expect(s.wings).toEqual({ longPorch: 1, mapLibrary: 1 });
  });

  it('old saves start with none (v33 → v34)', () => {
    const plain = JSON.parse(serialize(createInitialState(2))).s;
    plain.version = 33;
    delete plain.wings;
    expect(fromPlain(plain).wings).toEqual({});
  });
});
