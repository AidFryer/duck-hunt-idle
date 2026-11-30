import Decimal from 'break_infinity.js';
import { describe, expect, it } from 'vitest';
import { CROPS, PLOT_LEVELS } from '../src/data/crops';
import { cropFlockRate, levelPlot, openPlots, plantCrop, plotLevelPrice, plotsOf } from '../src/sim/crops';
import { flockDraw } from '../src/sim/economy';
import { fromPlain, serialize } from '../src/sim/save';
import { createInitialState } from '../src/sim/state';

const rich = () => {
  const s = createInitialState(5);
  s.lodge = 5;
  s.currencies.coins = new Decimal(1e15);
  s.currencies.feathers = new Decimal(1e14);
  return s;
};

describe('food plots', () => {
  it('work the same on every ground: plant at level 1, level up, keep the level on a new crop', () => {
    const s = rich();
    for (const [g, a, b] of [['marsh', 'millet', 'smartweed'], ['timber', 'acorns', 'wildRice'], ['field', 'winterRye', 'clover'], ['bay', 'seaLettuce', 'eelgrassBeds']] as const) {
      expect(openPlots(s, g)).toBeGreaterThanOrEqual(2);
      expect(plantCrop(s, g, 0, a)).toBe(true);
      expect(plotsOf(s, g)[0]!.level).toBe(1);
      plotsOf(s, g)[0]!.growth = 1;
      const before = cropFlockRate(s, g);
      expect(levelPlot(s, g, 0)).toBe(true);
      expect(cropFlockRate(s, g)).toBeCloseTo(before * PLOT_LEVELS.flockRateGrowth, 6);
      expect(plantCrop(s, g, 0, b)).toBe(true);
      expect(plotsOf(s, g)[0]!.level).toBe(2);
      expect(plotLevelPrice(g, 0, 3).coins.gt(plotLevelPrice(g, 0, 2).coins)).toBe(true);
    }
  });

  it('a crop only grows on its own ground', () => {
    const s = rich();
    expect(plantCrop(s, 'timber', 0, 'millet')).toBe(false);
    expect(plantCrop(s, 'marsh', 0, 'acorns')).toBe(false);
    expect(CROPS.acorns.ground).toBe('timber');
  });

  it('each plot lifts only its own ground', () => {
    const s = rich();
    const marsh = flockDraw(s, 'marsh');
    const timber = flockDraw(s, 'timber');
    plantCrop(s, 'timber', 0, 'acorns');
    plotsOf(s, 'timber')[0]!.growth = 1;
    levelPlot(s, 'timber', 0);
    expect(flockDraw(s, 'timber')).toBeGreaterThan(timber);
    expect(flockDraw(s, 'marsh')).toBeCloseTo(marsh, 9);
    plantCrop(s, 'marsh', 0, 'millet');
    s.plots[0]!.growth = 1;
    const t2 = flockDraw(s, 'timber');
    levelPlot(s, 'marsh', 0);
    expect(flockDraw(s, 'timber')).toBeCloseTo(t2, 9);
  });

  it('old saves: marsh plots kept, far plots become that ground\'s first plot (v29 → v30)', () => {
    const plain = JSON.parse(serialize(createInitialState(2))).s;
    plain.version = 29;
    plain.plots = [{ crop: 'millet', growth: 1, level: 3 }, { crop: null, growth: 0, level: 0 }, { crop: null, growth: 0, level: 0 }, { crop: null, growth: 0, level: 0 }];
    plain.farPlots = { timber: 4, field: 0, bay: 2 };
    delete plain.groundPlots;
    const s = fromPlain(plain);
    expect(s.plots[0]).toEqual({ crop: 'millet', growth: 1, level: 3 });
    expect(s.groundPlots.timber[0]).toEqual({ crop: 'acorns', growth: 1, level: 4 });
    expect(s.groundPlots.field[0]!.level).toBe(0);
    expect(s.groundPlots.bay[0]).toEqual({ crop: 'seaLettuce', growth: 1, level: 2 });
    expect((s as unknown as Record<string, unknown>).farPlots).toBeUndefined();
  });
});
