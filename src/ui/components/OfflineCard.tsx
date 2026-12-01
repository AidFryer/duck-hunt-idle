import { KEEPER_NAME } from '../../data/goals';
import { SPECIES } from '../../data/species';
import { ACHIEVEMENTS } from '../../data/achievements';
import { formatDuration, formatNumber, type Notation } from '../../util/format';
import { offlineView } from '../moments';
import { useStore } from '../store';
import { useEffect, useState } from 'preact/hooks';
import type Decimal from 'break_infinity.js';
import { Counter } from './Counter';
import { Icon } from './Icon';

/** Counts up from nothing to the haul when the card opens (snaps with Reduce animations). */
function CountUp({ value, notation }: { value: Decimal | number; notation: Notation }) {
  const reduce = document.querySelector('.reduce-motion') !== null;
  const [v, setV] = useState<Decimal | number>(reduce ? value : 0);
  useEffect(() => {
    const t = setTimeout(() => setV(value), 250);
    return () => clearTimeout(t);
  }, [value]);
  return <Counter value={v} notation={notation} steady />;
}

/** "Catching up…" progress, then the cozy "While you were away…" summary. */
export function OfflineCard({ notation }: { notation: Notation }) {
  const v = useStore(offlineView);
  if (v.phase === 'idle') return null;
  if (v.phase === 'catching') {
    return (
      <div class="away-backdrop">
        <div class="away-card away-card--catching" role="status">
          <h3>Catching up on the marsh…</h3>
          <p>You were away {formatDuration(v.away)}.</p>
          <div class="milestone__bar"><span style={{ width: `${Math.round(v.progress * 100)}%` }} /></div>
        </div>
      </div>
    );
  }
  const s = v.summary;
  const close = () => offlineView.set({ phase: 'idle' });
  return (
    <div class="away-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="away-card" role="dialog" aria-label="While you were away">
        <div class="away-card__head">
          <div class="keeper__portrait" aria-hidden="true">
            <span class="keeper__hat" />
            <span class="keeper__face" />
            <span class="keeper__beard" />
          </div>
          <div>
            <h3>While you were away…</h3>
            <p class="card__hint">
              {formatDuration(s.away)} away{s.capped ? ` (the crew worked the first ${s.capHours} hours)` : ''}
              {s.days > 0 ? ` · ${s.days} day${s.days > 1 ? 's' : ''} passed` : ''}
            </p>
          </div>
        </div>
        <p class="away-card__gus">
          {s.birds > 0
            ? `"Welcome back! The crew kept at it the whole time. Look at this haul."`
            : `"Quiet out there. Without a crew, the marsh just rests. Carve some bots and they'll work while you're away."`}
          <span> — {KEEPER_NAME}</span>
        </p>
        {s.birds > 0 && (
          <div class="away-haul" aria-label={`Coins earned ${formatNumber(s.coins, notation)}, feathers ${formatNumber(s.feathers, notation)}`}>
            <div class="away-haul__item"><Icon name="coin" size={22} /><strong>+<CountUp value={s.coins} notation={notation} /></strong></div>
            <div class="away-haul__item"><Icon name="feather" size={22} /><strong>+<CountUp value={s.feathers} notation={notation} /></strong></div>
          </div>
        )}
        <dl class="away-stats">
          <div><dt>Birds brought in</dt><dd>{formatNumber(s.birds, notation)}</dd></div>
          {s.needYou > 0 && <div class="is-hot"><dt>Bots waiting for you</dt><dd>{s.needYou}</dd></div>}
        </dl>
        {s.newSpecies.length > 0 && (
          <p class="away-card__new">New in the Field Guide: {shortList(s.newSpecies.map((id) => SPECIES[id].name))}</p>
        )}
        {s.achievements.length > 0 && (
          <p class="away-card__new">
            Patches earned: {shortList(s.achievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id))}
          </p>
        )}
        <button class="btn btn--primary away-card__ok" onClick={close}>
          Back to the marsh
        </button>
      </div>
    </div>
  );
}

/** "A, B, C, D and 5 more" (keeps the card short). */
function shortList(names: string[], show = 4): string {
  if (names.length <= show) return names.join(', ');
  return `${names.slice(0, show).join(', ')} and ${names.length - show} more`;
}
