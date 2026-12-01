import { formatNumber, type Notation } from '../../util/format';
import { DAILY_BOARD } from '../../data/dailyTasks';
import type { GameControls } from '../controls';
import type { HudSnapshot } from '../hudState';
import { pulse } from './BotsTab';
import { Icon } from './Icon';
import { Row, RowNote, SectionHead } from './Kit';
import { THEMES, TIER_NAMES } from '../../data/weekly';
import { SKINS } from '../../data/skins';

/** The Daily Hunt Board: three small tasks a day, and the streak for finishing them all. */
export function DailyBoard({ hud, controls, notation, onBoard }: { hud: HudSnapshot; controls: GameControls; notation: Notation; onBoard?: () => void }) {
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
      <SectionHead icon="sun" tone="gold" title="Today" />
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
                <button class="btn btn--primary btn--buy buy-btn claim-btn" aria-disabled={!t.done} aria-label="Claim" onClick={(e) => pulse(e.currentTarget as HTMLElement, controls.claimTask(i))}>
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
      {hud.weekly.key && <WeeklyCard hud={hud} controls={controls} notation={notation} onBoard={onBoard} />}
    </div>
  );
}

/** "3 days" / "5 hours" / "under an hour" until a moment. */
function timeLeft(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  if (h >= 1) return `${h} hour${h > 1 ? 's' : ''}`;
  return 'under an hour';
}

/** The weekly challenge: one theme a week, Bronze/Silver/Gold of your own, and a prize for the top three online. */
function WeeklyCard({ hud, controls, notation, onBoard }: { hud: HudSnapshot; controls: GameControls; notation: Notation; onBoard?: () => void }) {
  const w = hud.weekly;
  const th = THEMES[w.theme];
  const n = (v: number) => formatNumber(v, notation);
  const gold = w.targets[2];
  const pct = (v: number) => `${Math.min(100, Math.round((v / Math.max(1, gold)) * 100))}%`;
  const last = w.lastResult;
  return (
    <section class="weekly" aria-label={`This week: ${th.name}`}>
      <SectionHead
        icon="trophy"
        tone="gold"
        title={<>This week · {th.name}</>}
        note={<>{th.counts} New theme in {timeLeft(w.endsAt - Date.now())}.</>}
      />
      <div class="week-meter" role="img" aria-label={`${n(w.score)} ${th.unit} of ${n(gold)} for Gold`}>
        <span class="week-meter__fill" style={{ width: pct(w.score) }} />
        {w.targets.slice(0, 2).map((t, i) => <i class={`week-meter__mark ${w.score >= t ? 'is-on' : ''}`} style={{ left: pct(t) }} aria-hidden="true" title={TIER_NAMES[i]} />)}
      </div>
      <p class="week-score"><strong>{n(w.score)}</strong> {th.unit} so far</p>
      <ul class="up-list">
        {w.targets.map((t, i) => {
          const claimed = i < w.claimed;
          const next = i === w.claimed;
          const ready = next && w.score >= t;
          const r = w.rewards[i]!;
          const skin = i === 2 ? SKINS[w.goldSkin] : null;
          return (
            <Row
              cls={`week-tier tier-${i} ${claimed ? 'is-maxed' : ready ? 'is-ready' : ''}`}
              title={<><span class="medal" aria-hidden="true" />{TIER_NAMES[i]}</>}
              tag={`${n(t)} ${th.unit}`}
              sub={claimed ? 'Claimed' : `${w.score >= t ? 'Reached' : `${n(t - w.score)} to go`}${skin ? ` · plus the ${skin.name} (${skin.effect})` : ''}`}
              right={
                claimed ? (
                  <RowNote done>✓</RowNote>
                ) : (
                  <button class="btn btn--primary btn--buy buy-btn claim-btn" aria-disabled={!ready} aria-label={`Claim ${TIER_NAMES[i]}`} onClick={(e) => pulse(e.currentTarget as HTMLElement, controls.claimWeekly())}>
                    <span class="cost">
                      <span class="cost__item">+<Icon name="coin" size={13} /> {n(r.coins)}</span>
                      <span class="cost__item">+<Icon name="feather" size={13} /> {n(r.feathers)}</span>
                    </span>
                  </button>
                )
              }
            />
          );
        })}
      </ul>
      <p class="sec-note">
        Reach Silver, then finish in the top three on the online board, to win the <strong>{SKINS[w.topSkin].name}</strong> ({SKINS[w.topSkin].effect} while worn).
        {last && <> Last week ({THEMES[last.theme].name}) you placed #{last.rank} of {last.players}.</>}
      </p>
      {onBoard && (
        <button class="btn btn--small week-board-btn" onClick={onBoard}>
          <Icon name="podium" size={15} /> See the leaderboard
        </button>
      )}
    </section>
  );
}
