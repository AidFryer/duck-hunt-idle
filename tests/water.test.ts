import Decimal from 'break_infinity.js';
import { describe, expect, it } from 'vitest';
import { buyBot } from '../src/sim/economy';
import type { SimEvent } from '../src/sim/events';
import { botCanDo, doAction } from '../src/sim/hunt';
import { GROUND_PARAMS } from '../src/sim/economy';
import { createInitialState } from '../src/sim/state';
import { advance } from '../src/sim/tick';
import { opened } from './helpers';

describe('birds on the water never just vanish', () => {
  it('every bird shot down is fetched or still waiting', () => {
    const s = opened(createInitialState(21));
    s.currencies.coins = new Decimal(1e9);
    s.currencies.feathers = new Decimal(1e9);
    s.hunt.decoys = 12;
    // Lots of shooters, few retrievers: the pile fills up.
    buyBot(s, 'caller', 6);
    buyBot(s, 'blind', 8);
    buyBot(s, 'retriever', 1);
    const ev: SimEvent[] = [];
    const before = s.stats.lifetimeBirds;
    advance(s, 1200, 0.25, ev);
    const shot = ev.filter((e) => e.type === 'shot' && !('ground' in e && e.ground)).reduce((a, e) => a + (e as { downed: number }).downed, 0);
    const zero = ev.filter((e) => e.type === 'shot' && (e as { downed: number }).downed === 0).length;
    expect(zero).toBe(0);
    expect(shot).toBe(s.stats.lifetimeBirds - before + s.hunt.downed.length);
  });

  it('the crew holds fire while the water is full; your own shot still counts', () => {
    const s = opened(createInitialState(4));
    s.hunt.committed = [{ id: 1, species: 'mallard', size: 5, age: 0 }, { id: 2, species: 'mallard', size: 5, age: 0 }];
    s.hunt.downed = Array.from({ length: GROUND_PARAMS.marsh.maxDowned }, () => 'mallard' as const);
    expect(botCanDo(s, 'shoot')).toBe(false);
    const ev: SimEvent[] = [];
    expect(doAction(s, 'shoot', 'manual', ev)).toBe(true);
    const e = ev.find((x) => x.type === 'shot') as { downed: number };
    expect(e.downed).toBeGreaterThan(0);
    expect(s.hunt.downed.length).toBe(GROUND_PARAMS.marsh.maxDowned + e.downed);
  });
});
