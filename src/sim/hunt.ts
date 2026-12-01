import { masteryBird } from './mastery';
import { rhythmMiss, rhythmTap, stepRhythm } from './rhythm';
import { markPace, stepVolley } from './volley';
import { guestBirds, guestGolden, refreshGuests } from './guests';
import { dogHas, dogSwim } from './training';
import { DOG_FX } from '../data/training';
import { GUESTS } from '../data/guests';
import { carvingFx } from './carvings';
import { ACRES, BOTS, FIELD_JOBS, GOLDEN, HAND, STANDS, GROUND_ORDER, LEDGER, OUTPOST_JOBS, OUTPOSTS, PIPELINE_JOBS, PROBLEM_RATE, SCOUT, TINKER, BOT_ORDER, type FieldJob, type GroundId, type HuntStage, type JobId, type OutpostJob, type Step } from '../data/economy';
import { DISCOVERY, SPECIES, type SpeciesId } from '../data/species';
import { WEATHER } from '../data/weather';
import { checkAchievements, checkUnlocks } from './achievements';
import { clockAt } from './clock';
import { GROUND_PARAMS, birdValue, botReliability, committedPatience, extraFlockSize, flockDraw, goldenPatience, groundOpen, incomingPatience, maxCommitted, maxIncoming, shotFraction, spreadSize } from './economy';
import { checkPlans } from './progression';
import { stepCrops } from './crops';
import { UPGRADE_EFFECTS } from '../data/upgrades';
import { FLYWAYS } from '../data/flyways';
import { workflowEval } from './workflow';
import { pickSpecies } from './species';
import type { ActionSource, EventSink } from './events';
import { pickFrom, rateTable, type RateTable } from './jobs';
import { advanceMetrics, recordJob, throughput } from './metrics';
import { raiseProblem, stepForemen } from './problems';
import { rand, type FlockState, type GameState, type GroundState } from './state';

/**
 * The hunt pipeline: Scout → Set Decoys → Call → Shoot → Retrieve → Log.
 * Each action is a pure state transition used by taps, Ray, and bots.
 */

export type ActionJob = HuntStage | 'scout' | FieldJob | OutpostJob;

/** Which ground and which of the four steps a pipeline job is. */
const JOB_STEP: Partial<Record<JobId, { g: GroundId; step: Step }>> = {
  decoys: { g: 'marsh', step: 'decoys' },
  call: { g: 'marsh', step: 'call' },
  shoot: { g: 'marsh', step: 'shoot' },
  retrieve: { g: 'marsh', step: 'retrieve' },
  fDecoys: { g: 'field', step: 'decoys' },
  flag: { g: 'field', step: 'call' },
  fShoot: { g: 'field', step: 'shoot' },
  fRetrieve: { g: 'field', step: 'retrieve' },
  tCall: { g: 'timber', step: 'call' },
  tShoot: { g: 'timber', step: 'shoot' },
  tRetrieve: { g: 'timber', step: 'retrieve' },
  bCall: { g: 'bay', step: 'call' },
  bShoot: { g: 'bay', step: 'shoot' },
  bRetrieve: { g: 'bay', step: 'retrieve' },
};

export function ground(state: GameState, g: GroundId): GroundState {
  return g === 'marsh' ? state.hunt : state[g];
}

/** Is the goose field open? */
export function fieldOpen(state: GameState): boolean {
  return state.unlocks.field !== undefined || state.lodge >= 4;
}

/** Night Shift keeps flocks coming at this share of the morning rush after dark. */
const NIGHT_SHIFT_FLOOR = 0.3;
/** Sharp-Eyed Crew: the crew leaves a golden flock to you for this many seconds first. */
const SHARP_EYED_WAIT = 8;

/** May the crew take this flock? Golden ones are yours, unless the Sharp-Eyed Crew steps in. */
function crewMayTake(state: GameState, f: FlockState): boolean {
  return !f.golden || (!!state.legacy.perks.sharpEyed && f.age >= SHARP_EYED_WAIT);
}

/** Can a bot do this job? Bots never touch golden flocks. */
export function botCanDo(state: GameState, job: ActionJob): boolean {
  if (!canDo(state, job)) return false;
  const js = JOB_STEP[job as JobId];
  if (!js || (js.step !== 'call' && js.step !== 'shoot')) return true;
  const h = ground(state, js.g);
  // With the water full of birds, the crew holds fire until some are fetched (no shot is wasted).
  if (js.step === 'shoot' && h.downed.length >= GROUND_PARAMS[js.g].maxDowned) return false;
  return (js.step === 'call' ? h.incoming : h.committed).some((f) => crewMayTake(state, f));
}

/** Coins a golden flock pays when you shoot it yourself. */
export function goldenBonus(state: GameState): number {
  const perSecond = throughput(state, 'log') * birdValue(state, 'mallard').coins;
  const nose = dogHas(state, DOG_FX.goldLevel) ? DOG_FX.goldMult : 1;
  return Math.round(Math.max(GOLDEN.minBonus, perSecond * GOLDEN.bonusSeconds) * nose);
}

/** Which flock an action takes: the tapped one, else the oldest (bots skip golden ones). */
function pickIndex(state: GameState, list: FlockState[], targetId: number | undefined, source: ActionSource | 'keeper'): number {
  if (targetId !== undefined) return Math.max(0, list.findIndex((f) => f.id === targetId));
  if (source === 'manual') return 0;
  return Math.max(0, list.findIndex((f) => crewMayTake(state, f)));
}

/** Tag events from the field so the right scene animates them. */
const tag = (g: GroundId) => (g === 'marsh' ? {} : { ground: g as Exclude<GroundId, 'marsh'> });

export function canDo(state: GameState, job: ActionJob, targetId?: number): boolean {
  if (job === 'scout') return state.hunt.incoming.length < maxIncoming(state);
  if (job === 'log') return state.hunt.ledger.length > 0;
  const js = JOB_STEP[job]!;
  if (js.g !== 'marsh' && !groundOpen(state, js.g)) return false;
  const h = ground(state, js.g);
  switch (js.step) {
    case 'decoys':
      return false; // decoys stay out; the spread grows by buying decoys
    case 'call':
      if (h.incoming.length === 0) return false;
      // A golden flock you tap always comes in, even over a full spread.
      if (targetId !== undefined && h.incoming.some((f) => f.id === targetId && f.golden)) return true;
      return h.committed.length < maxCommitted(state, js.g);
    case 'shoot':
      return h.committed.length > 0;
    case 'retrieve':
      return h.downed.length > 0;
  }
}

/**
 * Do one hunt action. `targetId` picks a specific flock for call/shoot
 * (the one the player tapped); otherwise the one that's waited longest.
 */
export function doAction(state: GameState, job: ActionJob, source: ActionSource | 'keeper', events: EventSink, targetId?: number): boolean {
  const ok = doActionInner(state, job, source, events, targetId);
  if (ok && source === 'manual') payHand(state, job, events);
  return ok;
}

/** Your own call, shot or fetch earns a slice of the crew's income. */
function payHand(state: GameState, job: ActionJob, events: EventSink): void {
  const step = job === 'log' ? null : JOB_STEP[job]?.step;
  if (step !== 'call' && step !== 'shoot' && step !== 'retrieve') return;
  // Based on the birds coming in (not on coins, which would count these bonuses too and snowball).
  const crewIncome = state.volley.birdsRate * birdValue(state, 'mallard').coins;
  const coins = Math.round(Math.max(HAND.minCoins, crewIncome * HAND[step]) * 100) / 100;
  state.currencies.coins = state.currencies.coins.add(coins);
  state.stats.lifetimeCoins = state.stats.lifetimeCoins.add(coins);
  state.season.coins = state.season.coins.add(coins);
  events.push({ type: 'handBonus', coins });
}

function doActionInner(state: GameState, job: ActionJob, source: ActionSource | 'keeper', events: EventSink, targetId?: number): boolean {
  if (!canDo(state, job, source === 'manual' ? targetId : undefined)) return false;
  if (source !== 'manual' && !botCanDo(state, job)) return false;
  if (source === 'manual') {
    state.stats.manualActions += 1;
    state.stats.manualByJob[job] = (state.stats.manualByJob[job] ?? 0) + 1;
    state.hunt.lastManualAt = state.elapsed;
    rhythmTap(state);
  }
  const hunt = state.hunt;
  const src = source === 'keeper' ? 'manual' : source;
  if (job === 'scout') {
    hunt.flockCountdown = Math.max(-maxIncoming(state), hunt.flockCountdown - SCOUT.spotPower * FLYWAYS[state.flyway].scoutPower);
    events.push({ type: 'scouted', source: src });
    recordJob(state, job, true);
    return true;
  }
  const js = job === 'log' ? null : JOB_STEP[job]!;
  const g: GroundId = js?.g ?? 'marsh';
  const h = ground(state, g);
  switch (js?.step ?? 'log') {
    case 'decoys': {
      h.decoys += 1;
      events.push({ type: 'decoySet', decoys: h.decoys, source: src, ...tag(g) });
      break;
    }
    case 'call': {
      const idx = pickIndex(state, h.incoming, targetId, source);
      const flock = h.incoming.splice(idx, 1)[0]!;
      flock.age = 0;
      h.committed.push(flock);
      if (g === 'marsh') state.stats.flocksCalled += 1;
      events.push({ type: 'flockCalled', flockId: flock.id, source: src, ...tag(g) });
      // Echo Call: your own call brings a second circling flock in with it.
      if (source === 'manual' && state.legacy.perks.echoCall && h.committed.length < maxCommitted(state, g)) {
        const i = h.incoming.findIndex((f) => !f.golden);
        if (i >= 0) {
          const echo = h.incoming.splice(i, 1)[0]!;
          echo.age = 0;
          h.committed.push(echo);
          if (g === 'marsh') state.stats.flocksCalled += 1;
          events.push({ type: 'flockCalled', flockId: echo.id, source: src, ...tag(g) });
        }
      }
      break;
    }
    case 'shoot': {
      const idx = pickIndex(state, h.committed, targetId, source);
      const flock = h.committed.splice(idx, 1)[0]!;
      if (flock.golden && source === 'manual') {
        const coins = goldenBonus(state);
        state.currencies.coins = state.currencies.coins.add(coins);
        state.currencies.feathers = state.currencies.feathers.add(GOLDEN.feathers);
        state.stats.lifetimeCoins = state.stats.lifetimeCoins.add(coins);
        state.season.coins = state.season.coins.add(coins);
        state.stats.goldenShot += 1;
        guestGolden(state);
        events.push({ type: 'goldenShot', coins, feathers: GOLDEN.feathers, ...tag(g) });
      } else if (flock.golden && state.legacy.perks.sharpEyed) {
        // The Sharp-Eyed Crew took it: half the bonus, and it isn't one of yours.
        const coins = Math.round(goldenBonus(state) / 2);
        const feathers = Math.round(GOLDEN.feathers / 2);
        state.currencies.coins = state.currencies.coins.add(coins);
        state.currencies.feathers = state.currencies.feathers.add(feathers);
        state.stats.lifetimeCoins = state.stats.lifetimeCoins.add(coins);
        state.season.coins = state.season.coins.add(coins);
        events.push({ type: 'goldenShot', coins, feathers, byCrew: true, ...tag(g) });
      }
      // Every bird hit lands on the water (the crew only shoots when there's room; your own shots always count).
      const downed = Math.max(1, Math.ceil(flock.size * shotFraction(state, g)));
      for (let i = 0; i < downed; i++) h.downed.push(flock.species);
      if (g === 'marsh') state.stats.shots += 1;
      events.push({ type: 'shot', flockId: flock.id, downed, source: src, ...tag(g) });
      break;
    }
    case 'retrieve':
    case 'log': {
      // Your retriever brings two at a time once she's learned Fetch Two.
      const fetch = job !== 'log' && source === 'manual' && dogHas(state, DOG_FX.fetchTwoLevel) ? 2 : 1;
      doMany(state, job as ManyJob, fetch, source, events);
      return true;
    }
  }
  recordJob(state, job, true);
  return true;
}

/**
 * A first-of-its-kind bird pays a finder's bonus (the starter mallard
 * doesn't). It's a reward, so it doesn't count toward unlocks or stars.
 */
function discoveryReward(state: GameState, species: SpeciesId): { coins: number; feathers: number } {
  if (species === 'mallard') return { coins: 0, feathers: 0 };
  const d = SPECIES[species];
  const k = DISCOVERY.birds * DISCOVERY.rarity[d.rarity];
  const coins = Math.round(d.coins * k);
  const feathers = Math.round(d.feathers * k * 0.5);
  state.currencies.coins = state.currencies.coins.add(coins);
  state.currencies.feathers = state.currencies.feathers.add(feathers);
  return { coins, feathers };
}


/** Most per-action events emitted for one batch; the rest are summed into one. */
const EVENT_CAP = 3;

/**
 * Retrieve or log up to `count` birds at once (bots at high speed, offline
 * catch-up). Returns how many were done. Emits individual events for the
 * first few (for animations) and one combined event for the rest.
 */
export type ManyJob = 'retrieve' | 'log' | 'fRetrieve' | 'tRetrieve' | 'bRetrieve';
const RETRIEVE_GROUND: Partial<Record<ManyJob, GroundId>> = { retrieve: 'marsh', fRetrieve: 'field', tRetrieve: 'timber', bRetrieve: 'bay' };

export function doMany(state: GameState, job: ManyJob, count: number, source: ActionSource | 'keeper', events: EventSink): number {
  const h = state.hunt;
  const src = source === 'keeper' ? 'manual' : source;
  if (job !== 'log') {
    const g: GroundId = RETRIEVE_GROUND[job]!;
    const gr = ground(state, g);
    const n = Math.min(count, gr.downed.length);
    if (n <= 0) return 0;
    const birds = gr.downed.splice(0, n);
    const hour = clockAt(state.clock.dayTime).hour;
    const night = hour >= 20 || hour < 5;
    const w = state.environment.weather;
    let restFeathers = 0;
    let restSpecies = birds[0]!;
    for (let i = 0; i < n; i++) {
      const species = birds[i]!;
      const base = birdValue(state, species);
      // The Flooded Timber is the feather ground.
      const v = g === 'timber' ? { ...base, feathers: Math.round(base.feathers * STANDS.feathers * 100) / 100 } : base;
      state.currencies.feathers = state.currencies.feathers.add(v.feathers);
      state.stats.lifetimeFeathers = state.stats.lifetimeFeathers.add(v.feathers);
      h.ledger.push(species);
      masteryBird(state, species, events);
      const entry = state.guide[species];
      if (entry) entry.count += 1;
      else {
        state.guide[species] = { count: 1, firstAt: state.elapsed };
        events.push({ type: 'newSpecies', species, ...discoveryReward(state, species) });
      }
      if (i < EVENT_CAP) events.push({ type: 'retrieved', species, feathers: v.feathers, count: 1, source: src, ...tag(g) });
      else {
        restFeathers += v.feathers;
        restSpecies = species;
      }
    }
    if (n > EVENT_CAP) events.push({ type: 'retrieved', species: restSpecies, feathers: restFeathers, count: n - EVENT_CAP, source: src, ...tag(g) });
    state.stats.lifetimeBirds += n;
    guestBirds(state, birds, g === 'field');
    if (g === 'field') state.stats.geese += n;
    else if (g === 'timber') state.stats.timberBirds += n;
    else if (g === 'bay') state.stats.bayBirds += n;
    h.bag += n;
    state.stats.birdsByWeather[w] = (state.stats.birdsByWeather[w] ?? 0) + n;
    if (night) state.stats.nightBirds += n;
    recordJobMany(state, job, n);
    return n;
  }
  const n = Math.min(count, h.ledger.length);
  if (n <= 0) return 0;
  const birds = h.ledger.splice(0, n);
  let coins = 0;
  for (const species of birds) coins += birdValue(state, species).coins;
  state.currencies.coins = state.currencies.coins.add(coins);
  state.stats.lifetimeCoins = state.stats.lifetimeCoins.add(coins);
  state.season.coins = state.season.coins.add(coins);
  state.stats.lifetimeLogged += n;
  events.push({ type: 'logged', coins, count: n, source });
  recordJobMany(state, 'log', n);
  return n;
}

function recordJobMany(state: GameState, job: JobId, n: number): void {
  for (let i = 0; i < Math.min(n, 1); i++) recordJob(state, job, true);
  if (n > 1) {
    const m = state.metrics.jobs[job];
    m.done[m.done.length - 1]! += n - 1;
    m.totalDone += n - 1;
  }
}

/** Advance arrivals, patience, decoy drift, Ray, bots and foremen by dt seconds. */
export function stepHunt(state: GameState, dt: number, activity: number, events: EventSink): void {
  const h = state.hunt;
  advanceMetrics(state);
  stepRhythm(state, dt);
  markPace(state);

  stepGround(state, 'marsh', dt, activity, events);
  if (fieldOpen(state)) stepGround(state, 'field', dt, activity, events);
  for (const o of OUTPOSTS) if (groundOpen(state, o)) stepGround(state, o, dt, activity, events);
  stepGolden(state, dt, activity, events);
  // Swims on Her Own: your retriever fetches a bird now and then by herself.
  const swim = dogSwim(state, dt);
  if (swim > 0) doMany(state, 'retrieve', swim, 'retriever', events);
  stepCrops(state, dt);

  // Ray keeps the ledger himself at a gentle pace.
  h.keeperProgress = Math.min(1, h.keeperProgress + LEDGER.keeperRate * dt);
  if (h.keeperProgress >= 1 && doAction(state, 'log', 'keeper', events)) h.keeperProgress -= 1;

  // Bots: downstream jobs first so the pipeline drains toward the lodge.
  const table = rateTable(state);
  for (let i = PIPELINE_JOBS.length - 1; i >= 0; i--) runJob(state, table, PIPELINE_JOBS[i]!, dt, events);
  if (fieldOpen(state)) for (let i = FIELD_JOBS.length - 1; i >= 0; i--) runJob(state, table, FIELD_JOBS[i]!, dt, events);
  for (const o of OUTPOSTS) if (groundOpen(state, o)) for (const job of OUTPOST_JOBS[o]) runJob(state, table, job, dt, events);

  stepForemen(state, events, table.total.foreman ?? 0);
  stepTinkers(state, dt, events, table.total.tinker ?? 0);
  stepVolley(state, dt, events);

  // Achievements: checked about once a second.
  if (Math.floor(state.elapsed) !== Math.floor(state.elapsed - dt)) {
    checkAchievements(state, events);
    checkUnlocks(state, events);
    // The first guests turn up as soon as there's a lodge for them.
    if (state.lodge >= GUESTS.fromLodge && state.guests.nextId === 1) refreshGuests(state, events);
    checkPlans(state, events);
  }
}

/** Now and then, a golden flock (only while ducks are flying). */
/** How much faster than usual golden flocks come (flyway, the Golden Drake carving, the Map Room). */
export function goldenPace(state: GameState): number {
  return (FLYWAYS[state.flyway].goldenMult ?? 1) * carvingFx(state).golden * (1 + UPGRADE_EFFECTS.mapRoomGolden * (state.upgrades.mapRoom ?? 0));
}

const hasGolden = (h: GroundState): boolean => h.incoming.some((f) => f.golden) || h.committed.some((f) => f.golden);

function stepGolden(state: GameState, dt: number, activity: number, events: EventSink): void {
  // Daylight only, but at a steady pace all day (not just in the morning rush).
  if (state.lodge < GOLDEN.fromLodge || activity < 0.25) return;
  state.goldenTimer -= dt * goldenPace(state);
  if (state.goldenTimer > 0) return;
  // Only grounds without a golden flock already; if every ground has one, try again shortly.
  const free = GROUND_ORDER.filter((x) => (x === 'marsh' || groundOpen(state, x)) && !hasGolden(ground(state, x)));
  if (free.length === 0) {
    state.goldenTimer = GOLDEN.retry;
    return;
  }
  state.goldenTimer = GOLDEN.minGap + rand(state) * (GOLDEN.maxGap - GOLDEN.minGap);
  const others = free.filter((x) => x !== 'marsh');
  const g: GroundId = others.length > 0 && (!free.includes('marsh') || rand(state) < GOLDEN.fieldShare) ? others[Math.floor(rand(state) * others.length)]! : 'marsh';
  const h = ground(state, g);
  const P = GROUND_PARAMS[g];
  const species = pickSpecies(state, clockAt(state.clock.dayTime).hour, g);
  const raw = P.flockSizeMin + rand(state) * (P.flockSizeMax - P.flockSizeMin);
  const size = Math.max(2, Math.round(raw * SPECIES[species].flockSize * GOLDEN.sizeMult));
  const flock: FlockState = { id: state.hunt.nextFlockId++, species, size, age: 0, golden: true };
  h.incoming.push(flock);
  events.push({ type: 'flockArrived', flockId: flock.id, size, species, golden: true, ...tag(g) });
}

/** Decoy drift, arrivals and patience for one hunting ground. */
function stepGround(state: GameState, g: GroundId, dt: number, activity: number, events: EventSink): void {
  const h = ground(state, g);
  const field = g !== 'marsh';
  const P = GROUND_PARAMS[g];
  const nextId = () => state.hunt.nextFlockId++;

  // The spread is always out (decoys no longer drift loose).
  h.decoys = spreadSize(state, g);
  h.decoyDrift = 0;

  // Flock arrivals: an exponential countdown scaled by draw × activity.
  // Lantern posts keep a few marsh flocks coming after dark.
  const lanterns = field ? 0 : UPGRADE_EFFECTS.lanternsNight * (state.upgrades.lanterns ?? 0);
  // Night Shift: lanterns on every ground keep birds coming after dark.
  const lit = Math.max(activity, lanterns, state.legacy.perks.nightShift ? NIGHT_SHIFT_FLOOR : 0);
  const cap = maxIncoming(state, g);
  h.flockCountdown -= dt * flockDraw(state, g) * lit;
  // Never let a big batch of scouting queue up more arrivals than can matter.
  if (h.flockCountdown < -cap) h.flockCountdown = -cap;
  let arrivals = 0;
  while (h.flockCountdown <= 0 && arrivals++ <= cap + 2) {
    h.flockCountdown += Math.min(2.5, Math.max(0.3, -Math.log(1 - rand(state) * 0.999)));
    const species = pickSpecies(state, clockAt(state.clock.dayTime).hour, g);
    const extra = (field ? 0 : ACRES.flockSizePerAcre * (state.acres - ACRES.start)) + extraFlockSize(state, g);
    const raw = P.flockSizeMin + rand(state) * (P.flockSizeMax - P.flockSizeMin + extra);
    const size = Math.max(1, Math.round(raw * SPECIES[species].flockSize));
    if (h.incoming.length < cap) {
      const flock = { id: nextId(), species, size, age: 0 };
      h.incoming.push(flock);
      events.push({ type: 'flockArrived', flockId: flock.id, size, species: flock.species, ...tag(g) });
    } else {
      state.stats.lostToday += 1;
      events.push({ type: 'flockPassed', size, ...tag(g) });
    }
  }

  // Patience: circling flocks move on; called flocks flare off.
  for (const f of h.incoming) f.age += dt;
  for (const f of h.committed) f.age += dt;
  const wait = incomingPatience(state, g);
  const gold = goldenPatience(state, g);
  for (const left of h.incoming.filter((f) => f.age > (f.golden ? gold.incoming : wait))) {
    h.incoming.splice(h.incoming.indexOf(left), 1);
    rhythmMiss(state);
    events.push({ type: 'flockLeft', flockId: left.id, ...tag(g) });
    // Big-sky flyways: some marsh flocks circle back for another look.
    if (!field && !left.golden && rand(state) < FLYWAYS[state.flyway].returnChance) {
      state.returning.push({ flock: { ...left, age: 0 }, at: state.elapsed + 15 + rand(state) * 20 });
    } else {
      state.stats.lostToday += 1;
    }
  }
  while (!field && state.returning.length > 0 && state.returning[0]!.at <= state.elapsed && h.incoming.length < cap) {
    const back = state.returning.shift()!.flock;
    h.incoming.push(back);
    events.push({ type: 'flockArrived', flockId: back.id, size: back.size, species: back.species });
    events.push({ type: 'flockReturned', flockId: back.id });
  }
  const hold = committedPatience(state, g);
  for (const fl of h.committed.filter((f) => f.age > (f.golden ? gold.committed : hold))) {
    h.committed.splice(h.committed.indexOf(fl), 1);
    state.stats.flocksFlared += 1;
    if (!fl.golden) state.stats.lostToday += 1;
    rhythmMiss(state);
    events.push({ type: 'flockFlared', flockId: fl.id, ...tag(g) });
  }
}

/** Problem chance is softened by Tinker Bots on duty. */
function problemChance(state: GameState, t: RateTable, bot: (typeof BOT_ORDER)[number], job?: JobId): number {
  const base = (1 - botReliability(bot, state.bots[bot].level)) * WEATHER[state.environment.weather].problems * (job ? workflowEval(state).problemMult[job] ?? 1 : 1);
  // Snags get rarer while others are already waiting, so they never pile up.
  const crowd = 1 + state.problems.open.length * 0.5;
  return (base * PROBLEM_RATE) / (1 + TINKER.reliabilityPerRate * (t.total.tinker ?? 0)) / crowd;
}

function runJob(state: GameState, t: RateTable, job: JobId, dt: number, events: EventSink): void {
  const rate = t.total[job] ?? 0;
  const j = state.jobs[job];
  if (rate <= 0) {
    j.progress = 0;
    return;
  }
  j.progress += rate * dt;
  if (job === 'retrieve' || job === 'fRetrieve' || job === 'tRetrieve' || job === 'bRetrieve' || job === 'log' || job === 'scout') {
    runBatch(state, t, job, events);
    return;
  }
  while (j.progress >= 1) {
    if (!botCanDo(state, job as ActionJob)) {
      // Nothing to do: idle bots don't bank more than one ready action.
      j.progress = 1;
      return;
    }
    j.progress -= 1;
    const bot = pickFrom(t, job, rand(state));
    if (!bot) return;
    if (rand(state) < problemChance(state, t, bot, job) && raiseProblem(state, bot, job, events)) {
      recordJob(state, job, false);
      continue;
    }
    doAction(state, job as ActionJob, bot, events);
  }
}

/** Batched version of runJob for high-volume jobs. */
function runBatch(state: GameState, t: RateTable, job: 'retrieve' | 'fRetrieve' | 'tRetrieve' | 'bRetrieve' | 'log' | 'scout', events: EventSink): void {
  const j = state.jobs[job];
  const want = Math.floor(j.progress);
  if (want <= 0) return;
  const h = state.hunt;
  const avail =
    job === 'retrieve' ? h.downed.length
    : job === 'fRetrieve' ? state.field.downed.length
    : job === 'tRetrieve' ? state.timber.downed.length
    : job === 'bRetrieve' ? state.bay.downed.length
    : job === 'log' ? h.ledger.length
    : h.incoming.length < maxIncoming(state) ? want : 0;
  const k = Math.min(want, avail);
  j.progress -= k;
  if (k < want) j.progress = Math.min(j.progress, 1);
  if (k <= 0) return;
  // Problems: roll per action for small batches, use the expected count for big ones.
  const lead = pickFrom(t, job, rand(state));
  if (!lead) return;
  const p = problemChance(state, t, lead, job);
  let problems = 0;
  if (k <= 12) {
    for (let i = 0; i < k; i++) if (rand(state) < p) problems++;
  } else {
    const exp = k * p;
    problems = Math.floor(exp) + (rand(state) < exp - Math.floor(exp) ? 1 : 0);
  }
  let raised = 0;
  for (let i = 0; i < problems; i++) {
    const bot = pickFrom(t, job, rand(state));
    if (bot && raiseProblem(state, bot, job, events)) {
      recordJob(state, job, false);
      raised++;
    }
  }
  const done = k - raised;
  if (done <= 0) return;
  if (job === 'scout') {
    h.flockCountdown = Math.max(-maxIncoming(state), h.flockCountdown - SCOUT.spotPower * FLYWAYS[state.flyway].scoutPower * done);
    events.push({ type: 'scouted', source: lead });
    recordJobMany(state, 'scout', done);
  } else {
    doMany(state, job, done, lead, events);
  }
}

/** Tinkers bank work and hand out free tune-ups to the lowest-level crew. */
function stepTinkers(state: GameState, dt: number, events: EventSink, rate: number): void {
  if (rate <= 0) return;
  state.tinkerWork += rate * dt;
  let target: (typeof BOT_ORDER)[number] | null = null;
  for (const id of BOT_ORDER) {
    if (id === 'tinker' || state.bots[id].owned === 0) continue;
    if (!target || state.bots[id].level < state.bots[target].level) target = id;
  }
  if (!target) return;
  const need = TINKER.workPerLevel * state.bots[target].level;
  if (state.tinkerWork >= need) {
    state.tinkerWork -= need;
    state.bots[target].level += 1;
    recordJob(state, 'tinker', true);
    events.push({ type: 'botLevel', bot: target, level: state.bots[target].level, by: 'tinker' });
  }
}

/** Is this bot type's home job one of the hunt stages? (for UI labels) */
export function homeJob(bot: (typeof BOT_ORDER)[number]): JobId {
  return BOTS[bot].job;
}
