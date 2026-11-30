import Decimal from 'break_infinity.js';
import { describe, expect, it } from 'vitest';
import { claimTask, nextStreakDay, previousDay, refreshBoard, taskProgress } from '../src/sim/dailyBoard';
import { fromPlain, serialize } from '../src/sim/save';
import { createInitialState, type GameState } from '../src/sim/state';

const lodge = () => {
  const s = createInitialState(4);
  s.lodge = 3;
  s.currencies.coins = new Decimal(1e6);
  return s;
};

/** Mark every task on the board as reached. */
function finishAll(s: GameState): void {
  for (const t of s.dailyBoard.tasks) t.base -= t.target;
}

describe('Daily Hunt Board', () => {
  it('makes the same three tasks all day, and a new board the next day', () => {
    const a = lodge();
    const b = lodge();
    expect(refreshBoard(a, '2026-12-01')).toBe(true);
    refreshBoard(b, '2026-12-01');
    expect(a.dailyBoard.tasks.map((t) => t.kind)).toEqual(b.dailyBoard.tasks.map((t) => t.kind));
    expect(a.dailyBoard.tasks).toHaveLength(3);
    expect(new Set(a.dailyBoard.tasks.map((t) => t.kind)).size).toBe(3);
    expect(refreshBoard(a, '2026-12-01')).toBe(false);
    expect(refreshBoard(a, '2026-12-02')).toBe(true);
  });

  it('pays for finished tasks only, and counts progress from the board\'s start', () => {
    const s = lodge();
    refreshBoard(s, '2026-12-01');
    const t = s.dailyBoard.tasks[0]!;
    expect(taskProgress(s, t)).toBe(0);
    expect(claimTask(s, 0)).toBe(false);
    t.base -= t.target;
    const coins = s.currencies.coins;
    expect(claimTask(s, 0)).toBe(true);
    expect(s.currencies.coins.gt(coins)).toBe(true);
    expect(claimTask(s, 0)).toBe(false);
  });

  it('a streak grows day to day, and a missed day starts it over', () => {
    const s = lodge();
    let day = '2026-12-01';
    for (let i = 1; i <= 3; i++) {
      refreshBoard(s, day);
      expect(nextStreakDay(s)).toBe(i);
      finishAll(s);
      for (let k = 0; k < 3; k++) claimTask(s, k);
      expect(s.dailyBoard.streak.count).toBe(i);
      day = `2026-12-0${i + 1}`;
    }
    refreshBoard(s, '2026-12-06'); // skipped the 4th and 5th
    expect(nextStreakDay(s)).toBe(1);
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
  });

  it('old saves start with an empty board (v31 → v32)', () => {
    const plain = JSON.parse(serialize(createInitialState(2))).s;
    plain.version = 31;
    delete plain.dailyBoard;
    expect(fromPlain(plain).dailyBoard.streak.count).toBe(0);
  });
});
