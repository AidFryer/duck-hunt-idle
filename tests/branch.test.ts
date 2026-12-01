import Decimal from 'break_infinity.js';
import { describe, expect, it } from 'vitest';
import { cropFlockRate, cropSpeciesMult, plantCrop, plantSecondCrop } from '../src/sim/crops';
import type { SimEvent } from '../src/sim/events';
import { doAction } from '../src/sim/hunt';
import { closeSeason } from '../src/sim/prestige';
import { fromPlain, serialize } from '../src/sim/save';
import { createInitialState } from '../src/sim/state';
import { opened } from './helpers';

function rich(seed = 3) {
  const s = opened(createInitialState(seed));
  s.lodge = 4;
  s.currencies.coins = new Decimal(1e15);
  s.currencies.feathers = new Decimal(1e15);
  return s;
}

describe('flyway branch perks that change play', () => {
  it('Echo Call: a flock you call in by hand brings another with it', () => {
    const s = rich();
    const fill = () => {
      s.hunt.incoming = [1, 2, 3].map((id) => ({ id, species: 'mallard' as const, size: 4, age: 0 }));
      s.hunt.committed = [];
    };
    fill();
    doAction(s, 'call', 'manual', []);
    expect(s.hunt.committed).toHaveLength(1);
    s.legacy.perks.echoCall = 1;
    fill();
    const ev: SimEvent[] = [];
    doAction(s, 'call', 'manual', ev);
    expect(s.hunt.committed).toHaveLength(2);
    expect(ev.filter((e) => e.type === 'flockCalled')).toHaveLength(2);
    // The crew's own calls don't echo.
    fill();
    doAction(s, 'call', 'caller', []);
    expect(s.hunt.committed).toHaveLength(1);
  });

  it('Homestead keeps a quarter of the land you bought', () => {
    const s = rich();
    const start = createInitialState(1).acres;
    s.acres = start + 40;
    s.legacy.perks.homestead = 1;
    s.season.coins = new Decimal(1e12);
    closeSeason(s, s.flyway);
    expect(s.acres).toBe(start + 10);
  });

  it('Double Crop: a second crop works at half strength', () => {
    const s = rich();
    expect(plantCrop(s, 'marsh', 0, 'millet')).toBe(true);
    s.plots[0]!.growth = 1;
    expect(plantSecondCrop(s, 'marsh', 0, 'smartweed')).toBe(false); // needs the perk
    const one = cropFlockRate(s);
    s.legacy.perks.doubleCrop = 1;
    expect(plantSecondCrop(s, 'marsh', 0, 'millet')).toBe(false); // not the same crop twice
    expect(plantSecondCrop(s, 'marsh', 0, 'smartweed')).toBe(true);
    expect(cropFlockRate(s)).toBeCloseTo(one * 1.03);
    expect(cropSpeciesMult(s, 'woodDuck')).toBeCloseTo(1.25);
  });

  it('the old branch perks give their stars back (v35 → v36)', () => {
    const plain = JSON.parse(serialize(createInitialState(2))).s;
    plain.version = 35;
    plain.legacy.stars = 1;
    plain.legacy.perks = { cypressCalls: 1, woodDuckBoxes: 1, honkerKings: 1 };
    const s = fromPlain(plain);
    expect(s.legacy.perks).toEqual({ woodDuckBoxes: 1 });
    expect(s.legacy.stars).toBe(1 + 2 + 8);
    expect(s.legacy.refunded).toBe(10);
  });
});
