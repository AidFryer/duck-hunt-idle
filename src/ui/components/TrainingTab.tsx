import Decimal from 'break_infinity.js';
import { BRANCHES, BRANCH_ORDER, TRAINING, type BranchId } from '../../data/training';
import { dogNameOf } from '../../data/goals';
import { LODGE_LEVELS } from '../../data/progression';
import { formatNumber, type Notation } from '../../util/format';
import type { GameControls } from '../controls';
import type { HudSnapshot } from '../hudState';
import { dogPortrait } from '../portraits';
import { BuyButton, JumpChips, Path, PathStep, Pips, Row, RowNote, SectionHead, type Tone } from './Kit';
import { TRACKS } from '../../data/schooling';
import type { IconName } from '../tabs';

/** Crew Training: your retriever, drills for each bot, and skills learned for good. */
export function TrainingTab({ hud, controls, notation }: { hud: HudSnapshot; controls: GameControls; notation: Notation }) {
  const shown = BRANCH_ORDER.filter((b) => showBranch(hud, b));
  return (
    <div class="tab-body training">
      <JumpChips
        prefix="train"
        items={[{ key: 'dog', label: dogNameOf(hud.profile) }, { key: 'school', label: 'Schooling' }, ...shown.map((b) => ({ key: b, label: BRANCHES[b].name }))]}
      />
      <DogCard hud={hud} controls={controls} notation={notation} />
      <Schooling hud={hud} controls={controls} notation={notation} />
      {hud.training.effects.length > 0 && (
        <p class="training__sum">
          <strong>Your crew so far:</strong> {hud.training.effects.join(' · ')}
        </p>
      )}
      {shown.map((b) => <Branch id={b} hud={hud} controls={controls} notation={notation} />)}
    </div>
  );
}

function showBranch(hud: HudSnapshot, id: BranchId): boolean {
  const skills = hud.training.skills.filter((k) => TRAINING[k.id].branch === id);
  return !skills.every((k) => k.status === 'needsLodge' && TRAINING[k.id].lodge > hud.lodge.level + 1);
}

function DogCard({ hud, controls, notation }: { hud: HudSnapshot; controls: GameControls; notation: Notation }) {
  const d = hud.dog;
  const n = d.next;
  const name = dogNameOf(hud.profile);
  return (
    <section id="train-dog" class="dog-card jump-target" aria-label={`${name}, your retriever`}>
      <div class="dog-card__head">
        <div class="dog-card__portrait"><img src={dogPortrait()} alt="" /></div>
        <div class="dog-card__who">
          <strong>{name}</strong>
          <em>Your retriever · level {d.level} of {d.max}</em>
        </div>
      </div>
      <div class="dog-card__next">
        {n ? (
          <>
            <div class="dog-card__need">
              <small>Fetch birds by hand to train: {formatNumber(Math.min(n.haveFetches, n.fetches), notation)}/{formatNumber(n.fetches, notation)}</small>
              <span class="guest__bar"><span style={{ width: `${Math.round(Math.min(1, n.haveFetches / Math.max(1, n.fetches)) * 100)}%` }} /></span>
            </div>
            <BuyButton price={{ coins: new Decimal(0), feathers: new Decimal(n.feathers) }} notation={notation} affordable={n.affordable} label={`Train to level ${n.level}`} onBuy={() => controls.trainDog()} />
          </>
        ) : (
          <RowNote done>A champion. Nothing left to teach.</RowNote>
        )}
      </div>
      <ul class="dog-skills">
        {d.skills.map((k) => (
          <li class={k.has ? 'has' : ''}>
            <span class="dog-skills__lvl">{k.has ? '✓' : `Lv ${k.level}`}</span>
            <span><strong>{k.name}</strong> {k.desc}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Crew Schooling: real-time lessons that rank up a crew role for good. */
function Schooling({ hud, controls, notation }: { hud: HudSnapshot; controls: GameControls; notation: Notation }) {
  const sc = hud.schooling;
  const now = Date.now();
  const busy = !sc.free;
  return (
    <section id="train-school" class="jump-target" aria-label="Crew Schooling">
      <SectionHead
        icon="book"
        tone="wood"
        title="Crew Schooling"
        note={`${sc.rooms > 1 ? 'Two lessons at once (your Second Classroom)' : 'One lesson at a time'}, on real time, so it finishes while you're away. Every rank is +5% speed for that crew, kept through every season. (Tinker Bots handle the season's bot levels.)`}
      />
      <ul class="up-list">
        {sc.tracks.map((t) => {
          const d = TRACKS[t.id];
          const inSession = sc.lessons.find((l) => l.track === t.id) ?? null;
          const pct = inSession ? Math.min(1, (now - inSession.startedAt) / Math.max(1, inSession.endsAt - inSession.startedAt)) : 0;
          return (
            <Row
              cls={inSession ? 'is-ready' : t.next ? '' : 'is-maxed'}
              title={d.name}
              tag={<Pips level={t.rank} max={t.max} />}
              sub={inSession ? `In class · ${timeLeft(inSession.endsAt - now)} left` : `${d.who}${t.rank > 0 ? ` +${Math.round(t.rank * 5)}%` : ''}${t.next ? ` · lesson ${duration(t.next.minutes)}` : ''}`}
              extra={inSession && <span class="guest__bar"><span style={{ width: `${Math.round(pct * 100)}%` }} /></span>}
              right={
                !t.next ? <RowNote done>Top rank</RowNote>
                : inSession ? <RowNote>In class</RowNote>
                : busy ? <RowNote>{sc.rooms > 1 ? 'Classrooms full' : 'After this lesson'}</RowNote>
                : <BuyButton price={t.next.price} notation={notation} affordable={t.next.affordable} label={`Start a ${d.name} lesson`} onBuy={() => controls.startLesson(t.id)} />
              }
            />
          );
        })}
      </ul>
    </section>
  );
}

function duration(min: number): string {
  return min < 60 ? `${min} min` : `${min % 60 === 0 ? min / 60 : (min / 60).toFixed(1)} h`;
}

function timeLeft(ms: number): string {
  const m = Math.max(0, Math.ceil(ms / 60_000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`;
}

const BRANCH_ICON: Record<BranchId, [IconName, Tone]> = {
  teamwork: ['rope', 'wood'], callers: ['wind', 'marsh'], blinds: ['star', 'rust'], retrievers: ['drop', 'bay'], ledger: ['book', 'gold'], field: ['sun', 'field'],
};

function Branch({ id, hud, controls, notation }: { id: BranchId; hud: HudSnapshot; controls: GameControls; notation: Notation }) {
  const skills = hud.training.skills.filter((k) => TRAINING[k.id].branch === id);
  let nextShown = false;
  return (
    <section id={`train-${id}`} class="jump-target" aria-label={BRANCHES[id].name}>
      <SectionHead icon={BRANCH_ICON[id][0]} tone={BRANCH_ICON[id][1]} title={BRANCHES[id].name} note={BRANCHES[id].blurb} />
      <Path>
        {skills.map((k) => {
          const d = TRAINING[k.id];
          if (k.status === 'learned') return <PathStep state="done" title={d.name} />;
          if (k.status === 'ready') {
            nextShown = true;
            return (
              <PathStep
                state="ready"
                title={d.name}
                sub={d.desc}
                right={<BuyButton price={{ coins: new Decimal(d.coins), feathers: new Decimal(d.feathers) }} notation={notation} affordable={k.affordable} label={`Learn ${d.name}`} onBuy={() => controls.buyTraining(k.id)} />}
              />
            );
          }
          const why = k.status === 'needsLodge' ? LODGE_LEVELS[d.lodge - 1]?.name ?? `Lodge ${d.lodge}` : `After ${TRAINING[d.requires!].name}`;
          const state = nextShown ? 'later' : 'next';
          nextShown = true;
          return <PathStep state={state} title={d.name} sub={d.desc} right={<RowNote>{why}</RowNote>} />;
        })}
      </Path>
    </section>
  );
}
