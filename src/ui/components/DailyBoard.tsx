import { formatNumber, type Notation } from '../../util/format';
import { DAILY_BOARD } from '../../data/dailyTasks';
import type { GameControls } from '../controls';
import type { HudSnapshot } from '../hudState';
import { pulse } from './BotsTab';
import { Icon } from './Icon';
import { Row, RowNote } from './Kit';

/** The Daily Hunt Board: three small tasks a day, and the streak for finishing them all. */
export function DailyBoard({ hud, controls, notation }: { hud: HudSnapshot; controls: GameControls; notation: Notation }) {
  const d = hud.daily;
  const n = (v: number) => formatNumber(v, notation);
  return (
    <div class="tab-body daily-board">
      <p class="sec-note">
        Three small jobs a day, new every morning. Finish all three for today's streak gift
        {d.doneToday ? '.' : ` (day ${d.nextDay} of ${DAILY_BOARD.streakDays}).`} Day {DAILY_BOARD.streakDays} brings the big one, plus an hour off your Schooling lesson.
      </p>
      <ol class="streak" aria-label={`Streak: ${d.streak} of ${DAILY_BOARD.streakDays} days`}>
        {Array.from({ length: DAILY_BOARD.streakDays }, (_, i) => {
          const day = i + 1;
          const done = d.doneToday ? day <= d.streak : day < d.nextDay;
          const today = !d.doneToday && day === d.nextDay;
          return (
            <li class={`streak__day ${done ? 'is-done' : ''} ${today ? 'is-today' : ''} ${day === DAILY_BOARD.streakDays ? 'is-big' : ''}`}>
              {done ? '✓' : day === DAILY_BOARD.streakDays ? <Icon name="star" size={12} /> : day}
            </li>
          );
        })}
      </ol>
      <ul class="up-list">
        {d.tasks.map((t, i) => (
          <Row
            cls={t.claimed ? 'is-maxed' : t.done ? 'is-ready' : ''}
            title={t.text}
            sub={t.claimed ? 'Done' : `${n(Math.min(t.progress, t.target))} / ${n(t.target)}`}
            extra={!t.claimed && <span class="guest__bar"><span style={{ width: `${Math.round((t.progress / Math.max(1, t.target)) * 100)}%` }} /></span>}
            right={
              t.claimed ? (
                <RowNote done>✓</RowNote>
              ) : (
                <button class="btn btn--primary btn--buy buy-btn" aria-disabled={!t.done} aria-label="Claim" onClick={(e) => pulse(e.currentTarget as HTMLElement, controls.claimTask(i))}>
                  <span class="cost">
                    <span class="cost__item">+<Icon name="coin" size={13} /> {n(d.reward.coins)}</span>
                    <span class="cost__item">+<Icon name="feather" size={13} /> {n(d.reward.feathers)}</span>
                  </span>
                </button>
              )
            }
          />
        ))}
      </ul>
    </div>
  );
}
