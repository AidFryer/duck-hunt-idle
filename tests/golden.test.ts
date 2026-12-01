import { describe, expect, it } from 'vitest';
import { GOLDEN } from '../src/data/economy';
import { goldenPatience } from '../src/sim/economy';
import type { SimEvent } from '../src/sim/events';
import { createInitialState } from '../src/sim/state';
import { advance } from '../src/sim/tick';
import { opened } from './helpers';

function lodge3(seed = 5) {
  const s = opened(createInitialState(seed));
  s.lodge = 3;
  s.hunt.decoys = 8;
  return s;
}

describe('golden flocks come steadily', () => {
  it('several golden flocks over a day, through the quiet middle of it too', () => {
    const s = lodge3();
    const ev: SimEvent[] = [];
    advance(s, 600 * 3, 0.5, ev);
    const golden = ev.filter((e) => e.type === 'flockArrived' && (e as { golden?: boolean }).golden).length;
    // About two a day (it was nearer one, slowed down at midday).
    expect(golden).toBeGreaterThanOrEqual(5);
  });

  it('a golden flock already circling never wastes the next one', () => {
    const s = lodge3();
    s.hunt.incoming.push({ id: 900, golden: true, species: 'mallard', size: 6, age: 0 });
    s.goldenTimer = 0;
    s.clock.dayTime = 150; // bright morning
    const ev: SimEvent[] = [];
    advance(s, 1, 0.5, ev);
    const arrived = ev.find((e) => e.type === 'flockArrived' && (e as { golden?: boolean }).golden) as { ground?: string } | undefined;
    if (arrived) {
      // It went to another open ground instead.
      expect(arrived.ground).toBeDefined();
    } else {
      // Nowhere free: it waits a moment and tries again rather than being thrown away.
      expect(s.goldenTimer).toBeGreaterThan(0);
      expect(s.goldenTimer).toBeLessThanOrEqual(GOLDEN.retry);
    }
  });

  it('patience bonuses let golden flocks wait longer too', () => {
    const s = lodge3();
    const before = goldenPatience(s).incoming;
    expect(before).toBe(GOLDEN.incomingPatience);
    s.legacy.perks.keenEyes = 1;
    expect(goldenPatience(s).incoming).toBeGreaterThan(before);
  });
});
