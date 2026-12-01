import { SPECIAL_DAYS } from './data/days';
import '@fontsource/zilla-slab/latin-500.css';
import '@fontsource/zilla-slab/latin-700.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-800.css';
import './styles/main.css';

import { h, render } from 'preact';
import { askToKeepStorage, backupBrokenSave, backupNow, AUTOSAVE_MS, listBackups, loadGame, saveGame } from './app/persistence';
import { loadPrefs, savePrefs, type Prefs } from './app/prefs';
import { GAME_TITLE } from './config';
import { BOTS, JOBS, PROBLEMS } from './data/economy';
import { dogNameOf } from './data/goals';
import { applyCssTokens } from './data/palette';
import { Renderer } from './render/Renderer';
import type { Point } from './render/types';
import { jumpToPhase } from './sim/actions';
import { buyAcre, buyBot, buyDecoyBag, buyStand, groundOpen, levelUpBot } from './sim/economy';
import { moveBots } from './sim/jobs';
import { fixAll, fixBot, fixProblem, setForemanSettings } from './sim/problems';
import type { SimEvent } from './sim/events';
import { canDo, doAction, type ActionJob } from './sim/hunt';
import { GROUND_JOBS, type GroundId } from './data/economy';
import { buildLodge, buyRung, canBuildLodge, nextLodge } from './sim/progression';
import { buzz, setHaptics } from './app/haptics';
import { BUILD_STAMP, installState } from './app/pwa';
import { cloudRestore, cloudSave, cloudSaveReady, failureText, joinGame, leaderboard, newSecret, onlineEnabled, onlineReady, probeOnline, OnlineFailure, renamePlayer, reportProgress, restoreCode, weekResult, weekResultReady, type Progress } from './app/online';
import { applyWeekResult, checkWeek, claimWeeklyTier } from './sim/weekly';
import { takeOffSkin, wearSkin } from './sim/cosmetics';
import { buildWing } from './sim/wings';
import { WINGS } from './data/wings';
import { THEMES, TIER_NAMES } from './data/weekly';
import { SKINS } from './data/skins';
import { speciesFound } from './sim/progression';
import { NAME_MAX } from './data/avatars';
import { BREEDS, DOG_NAME_MAX } from './data/crew';
import { setDogCoat, setDogCollar } from './render/assets/painters';
import { clearDogPortraits } from './ui/portraits';
import { buyCarving } from './sim/carvings';
import { busyMarsh, fireVolley } from './sim/volley';
import { claimDrifter, drifterReady } from './sim/drifter';
import { MarshScene } from './render/MarshScene';
import { claimGuest } from './sim/guests';
import { CARVINGS } from './data/carvings';
import { levelPlot, plantCrop, plantSecondCrop } from './sim/crops';
import { localDayKey } from './sim/daily';
import { claimTask, refreshBoard, taskProgress } from './sim/dailyBoard';
import { DAILY_KINDS } from './data/dailyTasks';
import { finishLesson, startLesson } from './sim/schooling';
import { SCHOOLING, TRACKS } from './data/schooling';
import type { TapTarget } from './render/MarshScene';
import type { HuntStage } from './data/economy';
import { SimRunner } from './sim/runner';
import { deserialize, exportSave, importSave } from './sim/save';
import { runOffline } from './sim/offline';
import { buyUpgrade } from './sim/upgrades';
import { buyTraining, trainDog } from './sim/training';
import { DOG_SKILLS, TRAINING } from './data/training';
import { buyPerk, closeSeason, respecPerks } from './sim/prestige';
import { FLYWAYS } from './data/flyways';
import { PERKS } from './data/legacy';
import { OFFLINE } from './data/upgrades';
import { SPECIES } from './data/species';
import { WEATHER } from './data/weather';
import { offlineView, pushMoment, seasonView } from './ui/moments';
import { createInitialState, type GameState } from './sim/state';
import { App } from './ui/App';
import type { GameControls } from './ui/controls';
import { feedback } from './ui/feedback';
import { snapshot } from './ui/hudState';
import { Store } from './ui/store';
import { justUpdated, setupPwa } from './app/pwa';
import { BACKUP_NUDGE_MS, lastFileBackup } from './app/fileBackup';
import { setupViewport } from './app/viewport';
import { audio, type Sfx } from './audio/AudioEngine';
import { clockAt, duckActivityAt } from './sim/clock';
import { computeSkyState } from './render/skyState';
import { formatNumber } from './util/format';

document.title = GAME_TITLE;
applyCssTokens();
setupViewport();
setupPwa();
// iOS ignores user-scalable=no; block pinch and double-tap zoom directly.
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}

// --- Preferences & save -----------------------------------------------------
const prefs = new Store<Prefs>(loadPrefs());
feedback.reducedMotion = prefs.get().reducedMotion;

function freshState(): GameState {
  return createInitialState(Math.floor(Math.random() * 1e9), Date.now());
}

/** Paint the retriever in the player's chosen breed. */
let wornCollar: number | null = null;
function applyBreed(): void {
  setDogCoat(BREEDS[state.profile.breed] ?? BREEDS.yellowLab);
  wornCollar = collarColor();
  setDogCollar(wornCollar);
  clearDogPortraits();
}

const collarColor = (): number | null => {
  const id = state.cosmetics.equipped.collar;
  return id ? SKINS[id].color : null;
};
/** Skins the scene reads itself each frame; the dog's collar needs a repaint. */
function applySkins(): void {
  const c = collarColor();
  if (c === wornCollar) return;
  wornCollar = c;
  setDogCollar(c);
  clearDogPortraits();
  renderer?.setRunner(runner);
}

const loaded = loadGame();
let state: GameState = loaded.kind === 'loaded' ? loaded.state : freshState();
if (loaded.kind === 'error') backupBrokenSave(loaded.raw);
if (loaded.kind === 'restart') {
  // A brand-new start: the welcome and name prompts come back too.
  const p = { ...prefs.get(), tutorialDone: false, ground: 'marsh' as const };
  prefs.set(p);
  savePrefs(p);
}
askToKeepStorage();
applyBreed();

// --- Simulation (pure TS, fixed 10 Hz) --------------------------------------
let runner = new SimRunner(state, () => performance.now());
const hud = new Store(snapshot(state));
let renderer: Renderer | null = null;

// The sim also ticks from a timer so it keeps running while rendering is
// paused (hidden tab). When nothing is drawing, events go straight to the HUD.
setInterval(() => {
  // A long gap (tab hidden for a while, laptop asleep) becomes offline progress.
  if (!catchingUp && runner.pendingMs() > OFFLINE.minSummarySeconds * 1000) {
    const away = runner.pendingMs() / 1000;
    runner.resync();
    void catchUp(away);
    return;
  }
  runner.update();
  if (!renderer?.active) for (const e of runner.drain()) onEvent(e, null);
}, 100);

// --- Offline progress -----------------------------------------------------------
let catchingUp = false;

/** Fast-forward `away` seconds in chunks, then show the summary card. */
async function catchUp(away: number): Promise<void> {
  catchingUp = true;
  runner.paused = true;
  offlineView.set({ phase: 'catching', progress: 0, away });
  const it = runOffline(state, away, 2500);
  let r = it.next();
  while (!r.done) {
    offlineView.set({ phase: 'catching', progress: r.value, away });
    await new Promise((res) => setTimeout(res, 0));
    r = it.next();
  }
  runner.drain(); // visuals resync from state; per-event feedback isn't needed for time away
  runner.paused = false;
  runner.resync();
  catchingUp = false;
  hud.set(snapshot(state));
  offlineView.set({ phase: 'summary', summary: r.value });
  for (const id of r.value.newSpecies) if (id !== 'mallard') pushMoment({ kind: 'species', id, coins: 0, feathers: 0 });
  save();
}
setInterval(() => {
  hud.set(snapshot(state));
  // With a menu open over the marsh, it's drawn at half speed (cooler phone).
  renderer?.setCovered(document.querySelector('.layout--app.has-sheet') !== null);
  // Words next to the hint ring until the player has the hang of it.
  if (renderer?.scene) renderer.scene.hintLabels = true;
  // Leaving the field open after a reset or import is not possible: fall back.
  if (renderer && renderer.ground !== 'marsh' && !groundOpen(state, renderer.ground)) controls.setGround('marsh');
}, 200);

// --- Online leaderboard -----------------------------------------------------
// Joins with the player's name and sends progress now and then. Never blocks
// the game; failures just wait for the next try.

/** A name the board said was taken (so we don't keep asking). */
let takenName: string | null = null;
let syncing = false;

function progressOf(s: GameState): Progress {
  return {
    lodge: s.lodge,
    birds: s.stats.lifetimeBirds,
    species: speciesFound(s),
    stars: s.legacy.earned,
    seasons: s.stats.seasonsClosed,
    coins: s.stats.lifetimeCoins.toNumber(),
    day: s.clock.day,
    playHours: s.elapsed / 3600,
    flyway: s.flyway,
    build: BUILD_STAMP,
    weekKey: s.weekly.key,
    weekTheme: s.weekly.theme,
    weekScore: Math.floor(s.weekly.score),
    border: s.cosmetics.equipped.border ?? '',
  };
}

async function syncOnline(): Promise<void> {
  // While the board isn't set up on the server, just check now and then.
  if (onlineReady() !== true) await probeOnline();
  if (!onlineEnabled() || onlineReady() !== true || syncing) return;
  const s = state;
  const name = s.profile.name.trim();
  if (!s.online && (!name || name === takenName)) return;
  syncing = true;
  try {
    if (!s.online) {
      const secret = newSecret();
      const id = await joinGame(name, secret);
      s.online = { id, secret, name };
    } else if (name && s.online.name !== name && name !== takenName) {
      await renamePlayer(s.online.id, s.online.secret, name);
      s.online.name = name;
    }
    await reportProgress(s.online.id, s.online.secret, progressOf(s));
    // Last week's place on the board (asked once, after the week ends).
    const pending = s.weekly.pendingResult;
    if (pending && weekResultReady() !== false && s === state && s.online) {
      try {
        const r = await weekResult(s.online.id, s.online.secret, pending);
        if (s === state && applyWeekResult(s, pending, r?.rank ?? 0, r?.players ?? 0, runner.sink)) {
          hud.set(snapshot(s));
          save();
        }
      } catch {
        /* try again next time */
      }
    }
    // Cloud save: the latest copy of the whole save, kept with the board entry.
    if (cloudSaveReady() !== false && s === state && s.online) {
      await cloudSave(s.online.id, s.online.secret, exportSave(s));
      setCloudSavedAt(s.online.id, Date.now());
    }
  } catch (e) {
    const kind = e instanceof OnlineFailure ? e.kind : 'unknown';
    if (kind === 'name_taken') takenName = name;
    // The board forgot us (it was reset): join again next time.
    if (kind === 'not_found') s.online = null;
  } finally {
    syncing = false;
  }
}
setInterval(() => void syncOnline(), 5 * 60_000);

const CLOUD_KEY = 'duck-hunt-idle.cloudSavedAt';
/** When this lodge was last saved online, from this device (null: not yet). */
function cloudSavedAt(id: string): number | null {
  try {
    const v = JSON.parse(localStorage.getItem(CLOUD_KEY) ?? 'null') as { id: string; at: number } | null;
    return v && v.id === id ? v.at : null;
  } catch {
    return null;
  }
}
function setCloudSavedAt(id: string, at: number): void {
  try {
    localStorage.setItem(CLOUD_KEY, JSON.stringify({ id, at }));
  } catch {
    /* fine */
  }
}

// Now and then a stray decoy drifts across the water you're looking at.
setInterval(() => {
  const v = renderer?.view;
  if (!v || !(v instanceof MarshScene) || document.hidden || !drifterReady(state)) return;
  if (!v.drifter.active && Math.random() < 0.12) v.drifter.spawn(Math.random());
}, 5000);
void probeOnline();
setTimeout(() => void syncOnline(), 15_000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) void syncOnline();
});

// --- Autosave ---------------------------------------------------------------
const save = () => saveGame(state);
setInterval(save, AUTOSAVE_MS);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
});
window.addEventListener('pagehide', save);

// --- Feedback for sim events -------------------------------------------------
// Logging happens often (Ray + Ledger Bots), so coin pop-ups are batched.
// Coins and feathers from pickups gather for a moment and pop up together.
let pendingCoins = 0;
let pendingFeathers = 0;
let pendingAt: Point | null = null;
setInterval(() => {
  const n = prefs.get().notation;
  if (pendingAt && (pendingCoins > 0 || pendingFeathers > 0)) {
    feedback.pickup(pendingCoins > 0 ? formatNumber(pendingCoins, n) : null, pendingFeathers > 0 ? formatNumber(pendingFeathers, n) : null, pendingAt.x, pendingAt.y);
  }
  pendingCoins = 0;
  pendingFeathers = 0;
  pendingAt = null;
}, 700);
let seenProblem = false;
let lastEscalationToast = -1e9;
const weatherSeen = new Set<string>();
let backupNudged = false;
/** Lots going on: a running tally replaces the per-bird popups. */
const busy = () => busyMarsh(state);

// Patches earned together become one card.
let patchQueue: string[] = [];
function queuePatch(id: string): void {
  patchQueue.push(id);
  if (patchQueue.length > 1) return;
  setTimeout(() => {
    const ids = patchQueue;
    patchQueue = [];
    pushMoment(ids.length === 1 ? { kind: 'patch', id: ids[0]! } : { kind: 'patches', ids });
  }, 400);
}

const EVENT_SOUND: Partial<Record<SimEvent['type'], Sfx>> = {
  decoySet: 'decoy',
  flockCalled: 'call',
  shot: 'pop',
  retrieved: 'splash',
  logged: 'coin',
  problem: 'problem',
  problemFixed: 'fix',
  botBought: 'buy',
  botLevel: 'levelUp',
  botMilestone: 'levelUp',
  upgradeBought: 'levelUp',
  acreRestored: 'levelUp',
  newSpecies: 'chime',
  achievement: 'chime',
  perkBought: 'levelUp',
  seasonClosed: 'season',
  lodgeBuilt: 'season',
  planEarned: 'chime',
  rungBuilt: 'levelUp',
  goldenShot: 'chime',
};

function shake(strength: number): void {
  const p = prefs.get();
  if (p.screenShake && !p.reducedMotion) renderer?.shake(strength);
}

function onEvent(e: SimEvent, at: Point | null): void {
  const n = prefs.get().notation;
  const sfx = EVENT_SOUND[e.type];
  // Bots doing routine work are quieter: only manual actions and big moments always sound.
  const routine = 'source' in e && e.source !== 'manual' && (e.type === 'decoySet' || e.type === 'retrieved' || e.type === 'flockCalled');
  if (sfx && (!routine || Math.random() < 0.35)) audio.play(sfx);
  if (e.type === 'seasonClosed') shake(1);
  if (e.type === 'botMilestone') shake(0.4);
  if (e.type === 'newSpecies' && (SPECIES[e.species].rarity === 'legendary' || SPECIES[e.species].rarity === 'rare')) shake(0.6);
  switch (e.type) {
    case 'retrieved':
      if (busy()) break;
      pendingFeathers += e.feathers;
      if (at) pendingAt = at;
      break;
    case 'newSpecies':
      if (e.species !== 'mallard') pushMoment({ kind: 'species', id: e.species, coins: e.coins, feathers: e.feathers });
      break;
    case 'achievement':
      queuePatch(e.id);
      break;
    case 'volleyUnlocked':
      buzz('big');
      pushMoment({ kind: 'volley' });
      break;
    case 'volley': {
      buzz('big');
      shake(0.9);
      audio.play('season');
      const p = at ?? lastTapAt;
      if (p) feedback.pickup(formatNumber(e.coins, n), formatNumber(e.feathers, n), p.x, p.y - 40);
      feedback.toast(`Big Volley! ${formatNumber(e.birds, n)} birds in one go.`, 'celebrate', 3200);
      break;
    }
    case 'trainingLearned':
      feedback.toast(`The crew learned ${TRAINING[e.training].name}. ${TRAINING[e.training].desc}`, 'good', 3600);
      break;
    case 'dogLevel': {
      buzz('big');
      const skill = DOG_SKILLS.find((k) => k.level === e.level);
      feedback.toast(`${dogNameOf(state.profile)} reached level ${e.level}!${skill ? ` New skill: ${skill.name}.` : ''}`, 'celebrate', 4000);
      break;
    }
    case 'guestBooked':
      if (!busy()) feedback.toast(`${e.who[0]!.toUpperCase()}${e.who.slice(1)} booked a hunt. See the Lodge.`, 'info', 3500);
      break;
    case 'guestServed':
      buzz('big');
      feedback.toast(`${e.who[0]!.toUpperCase()}${e.who.slice(1)} had a grand time! +${formatNumber(e.coins, n)} coins, +${formatNumber(e.feathers, n)} feathers.`, 'celebrate', 3500);
      break;
    case 'stageChanged':
      pushMoment({ kind: 'stage', id: e.stage });
      break;
    case 'carvingBought':
      feedback.toast(`${CARVINGS[e.carving].name} is on the shelf. ${CARVINGS[e.carving].effect}.`, 'good', 3600);
      break;
    case 'weatherChanged':
      // Explain each kind of weather once; after that the clock shows it.
      if (!weatherSeen.has(e.to)) {
        weatherSeen.add(e.to);
        feedback.toast(`${WEATHER[e.to].name}: ${WEATHER[e.to].blurb}`, e.to === 'clear' ? 'info' : 'good', 4000);
      }
      break;
    case 'featureUnlocked':
      pushMoment({ kind: 'feature', id: e.feature });
      break;
    case 'lodgeBuilt':
      buzz('big');
      pushMoment({ kind: 'lodge', level: e.level });
      shake(0.5);
      break;
    case 'planEarned':
      pushMoment({ kind: 'plan', bot: e.bot });
      break;
    case 'rungBuilt':
      pushMoment({ kind: 'rung', id: e.rung });
      shake(0.35);
      break;
    case 'seasonClosed':
      seasonView.set({ season: e.season, stars: e.stars, flyway: e.flyway });
      break;
    case 'perkBought':
      feedback.toast(`Legacy perk: ${PERKS[e.perk].name}.`, 'celebrate');
      break;
    case 'specialDay': {
      const d = SPECIAL_DAYS[e.day];
      feedback.toast(`${d.name}! ${d.ray}`, 'good', 6000);
      break;
    }
    case 'flywayMastered':
      buzz('big');
      audio.play('season');
      feedback.toast(`${FLYWAYS[e.flyway].name} mastered! A badge for the lodge, and coins +10% for good.`, 'celebrate', 5000);
      break;

    case 'handBonus':
      // Rides along in the same pickup popup as the bird's feathers.
      pendingCoins += e.coins;
      if (lastTapAt) pendingAt = lastTapAt;
      break;
    case 'logged':
      if (busy()) break;
      pendingCoins += e.coins;
      if (at) pendingAt = at;
      break;
    case 'problem':
      // The "!" bubble over the bot says enough; no floating words.
      if (!seenProblem && state.problems.total <= 1) {
        seenProblem = true;
        feedback.toast(`A ${BOTS[e.bot].name} hit a snag: ${PROBLEMS[e.kind].title.toLowerCase()}. Tap the "!" over it to fix it.`, 'info', 6000);
      }
      break;
    case 'problemFixed':
      if (at && e.by !== 'foreman') feedback.float('Fixed!', at.x, at.y, 'info');
      break;
    case 'problemEscalated':
      if (busy() || performance.now() - lastEscalationToast < 180_000) break;
      lastEscalationToast = performance.now();
      feedback.toast(`The foreman couldn't free a ${BOTS[e.bot].name}. It needs you. Tap its "!" or open the Problem Log.`, 'info', 5000);
      break;

    case 'botBought':
      if (at) feedback.float(e.count > 1 ? `+${e.count} ${BOTS[e.bot].name}s` : `New ${BOTS[e.bot].name}!`, at.x, at.y - 20, 'info');
      break;
    case 'botLevel':
      feedback.toast(
        e.by === 'tinker'
          ? `The Tinker tuned your ${BOTS[e.bot].name}s up to level ${e.level}.`
          : `${BOTS[e.bot].name}s tuned up to level ${e.level}. They work faster now.`,
        'good',
      );
      break;
    case 'botMoved':
      feedback.toast(`A ${BOTS[e.bot].name} moved to ${e.to === 'bench' ? 'the bench' : JOBS[e.to].name}.`);
      break;
    case 'botMilestone':
      feedback.toast(`${e.owned} ${BOTS[e.bot].name}s! They work together now: output ×${e.multiplier}.`, 'celebrate', 4200);
      break;
    case 'acreRestored':
      feedback.toast(`Acre ${e.acres} restored. More ducks will find the marsh.`, 'good');
      break;
    case 'dayEnded':
      if (e.bag > 0) feedback.toast(e.best ? `Day ${e.day} is done: ${e.bag} birds, your best day yet!` : `Day ${e.day} is done: ${e.bag} birds brought in.`, e.best ? 'celebrate' : 'info', 4200);
      break;

    case 'shot':
      if (e.source === 'manual') buzz('tap');
      break;
    case 'goldenShot':
      if (e.byCrew) {
        feedback.toast(`The crew took the golden flock you missed: +${formatNumber(e.coins, n)} coins and ${e.feathers} feathers.`, 'good', 3500);
        break;
      }
      buzz('big');
      if (lastTapAt) feedback.float(`+${formatNumber(e.coins, n)} golden bonus!`, lastTapAt.x, lastTapAt.y - 50, 'coins');
      feedback.toast(`Golden flock! +${formatNumber(e.coins, n)} coins and ${e.feathers} feathers.`, 'celebrate', 3500);
      shake(0.4);
      break;
    case 'flockArrived':
      if (e.golden) {
        const away = (e.ground ?? 'marsh') !== (renderer?.ground ?? 'marsh');
        const where = { marsh: 'over the marsh', field: 'over the goose field', timber: 'over the flooded timber', bay: 'out on the bay' }[e.ground ?? 'marsh'];
        feedback.toast(`A golden flock is circling ${where}! Call it in and shoot it yourself before it leaves.${away ? ' (Switch over to see it.)' : ''}`, 'good', 5000);
      }
      break;
    case 'drifterClaimed':
      if (at) feedback.pickup(formatNumber(e.coins, n), formatNumber(e.feathers, n), at.x, at.y - 30);
      audio.play?.('coin');
      break;
    case 'dailyBonus':
      pushMoment({ kind: 'daily', coins: e.coins, feathers: e.feathers });
      break;
    case 'dailyTaskClaimed':
      audio.play?.('coin');
      break;
    case 'streakDay':
      feedback.toast(
        e.day === 7
          ? `Seven days in a row! +${formatNumber(e.coins, n)} coins, +${formatNumber(e.feathers, n)} feathers${e.hurried ? ', and an hour off your lesson' : ''}.`
          : `Board done: day ${e.day} of your streak. +${formatNumber(e.coins, n)} coins, +${formatNumber(e.feathers, n)} feathers.`,
        'celebrate',
        5000,
      );
      audio.play('levelUp');
      break;
    case 'wingBuilt':
      feedback.toast(
        e.level === 1 ? `The ${WINGS[e.wing].name} is built! ${WINGS[e.wing].effect}, and it stays through every season.` : `${WINGS[e.wing].name}, level ${e.level}. It keeps for good.`,
        'celebrate',
        4500,
      );
      audio.play('levelUp');
      break;
    case 'weeklyNew':
      feedback.toast(`A new week: ${THEMES[e.theme].name}. ${THEMES[e.theme].counts} See the board for your targets.`, 'good', 5000);
      break;
    case 'weeklyTier':
      feedback.toast(
        `${TIER_NAMES[e.tier]}! +${formatNumber(e.coins, n)} coins, +${formatNumber(e.feathers, n)} feathers${e.skin ? `, and the ${SKINS[e.skin].name} (${SKINS[e.skin].effect} while worn)` : ''}.`,
        'celebrate',
        5000,
      );
      audio.play(e.tier === 2 ? 'levelUp' : 'coin');
      break;
    case 'weeklyPrize':
      feedback.toast(
        e.skin
          ? `Last week's ${THEMES[e.theme].name}: you placed #${e.rank} of ${e.players}! You won the ${SKINS[e.skin].name}.`
          : e.missedSilver
            ? `Last week's ${THEMES[e.theme].name}: you placed #${e.rank} of ${e.players}! Reach Silver next time and a top-three place wins the rare skin.`
            : `Last week's ${THEMES[e.theme].name}: you placed #${e.rank} of ${e.players}.${e.rank <= 3 ? ' Top three again!' : ' The top three win a rare skin.'}`,
        e.skin ? 'celebrate' : 'good',
        6000,
      );
      if (e.skin) audio.play('levelUp');
      break;
    case 'lessonDone':
      feedback.toast(`Crew Schooling: ${TRACKS[e.track].name} reached rank ${e.rank}. ${TRACKS[e.track].who} +${Math.round(SCHOOLING.perRank * e.rank * 100)}% faster, for good.`, 'celebrate', 5000);
      audio.play('levelUp');
      break;
    default:
      break;
  }
}

// --- Controls (the only way the UI changes the sim) --------------------------
function replaceState(next: GameState): void {
  state = next;
  applyBreed();
  runner = new SimRunner(state, () => performance.now());
  runner.timeScale = 1;
  if (renderer) renderer.setRunner(runner);
  hud.set(snapshot(state));
  save();
}

let lastNudge = 0;
let lastTapAt: Point | null = null;
let lastTapNote = 0;

/** A short note at the tap point, at most once every couple of seconds. */
function tapNote(text: string, at: Point): void {
  if (performance.now() - lastTapNote < 1800) return;
  lastTapNote = performance.now();
  feedback.float(text, at.x, at.y - 10, 'info');
}

/** The player tapped the marsh: work out what they meant and do it. */
function onSceneTap(t: TapTarget): void {
  lastTapAt = t.at;
  if (t.drifter) {
    controls.claimDrifter();
    return;
  }
  let step = t.job;
  if (!step) return;
  const g = t.ground ?? 'marsh';
  const jobs = GROUND_JOBS[g];
  const view = renderer?.view;
  const splash = (big: boolean) => {
    if (g === 'marsh') view?.fx.ripple(t.at.x, t.at.y, big ? 0.7 : 0.5, big ? 1.4 : 1.2);
    else view?.fx.featherPuff(t.at.x, t.at.y, (view?.layout.scale ?? 1) * 0.35, 2);
  };
  // A tap on open water (or stubble) fetches a bird if there is one;
  // otherwise it's just a splash. Decoys stay out on their own now.
  if (step === 'decoys') {
    if (canDo(state, jobs.retrieve)) step = 'retrieve';
    else return splash(false);
  }
  if (step === 'call' && !canDo(state, jobs.call, t.flockId)) return tapNote(g === 'field' ? 'Shoot the geese over the spread first' : 'Shoot the low flock first', t.at);
  if (step === 'retrieve' && t.floater) view?.ducks.prefer(t.floater);
  doAction(state, jobs[step] as ActionJob, 'manual', runner.sink, t.flockId);
  hud.set(snapshot(state));
}

/** Keyboard: D decoys, C call, S shoot, R retrieve. */
const KEYS: Record<string, Exclude<HuntStage, 'log'>> = { c: 'call', s: 'shoot', r: 'retrieve' };
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target as HTMLElement | null;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
  const job = KEYS[e.key.toLowerCase()];
  if (!job) return;
  lastTapAt = null;
  controls.act(job, prefs.get().ground);
});

/** The Daily Hunt Board: a fresh board each calendar day; say when a task is ready to claim. */
const boardToasted = new Set<string>();
function checkBoard(): void {
  if (catchingUp) return;
  if (refreshBoard(state, localDayKey())) {
    hud.set(snapshot(state));
    save();
  }
  const turned = checkWeek(state, Date.now(), runner.sink);
  if (turned) {
    hud.set(snapshot(state));
    save();
  }
  const w = state.weekly;
  for (let t = w.claimed; t < 3; t++) {
    const key = `${w.key}:w${t}`;
    if (w.score >= w.targets[t]! && w.targets[t]! > 0 && !boardToasted.has(key)) {
      boardToasted.add(key);
      if (t === w.claimed) feedback.toast(`${THEMES[w.theme].name}: you reached ${TIER_NAMES[t]}! Claim it on the board.`, 'good', 4000);
    }
  }
  state.dailyBoard.tasks.forEach((t, i) => {
    const key = `${state.dailyBoard.day}:${i}`;
    if (!t.claimed && !boardToasted.has(key) && taskProgress(state, t) >= t.target) {
      boardToasted.add(key);
      feedback.toast(`Daily task done: ${DAILY_KINDS[t.kind].text(formatNumber(t.target, prefs.get().notation))}. Claim it on the board.`, 'good', 4000);
    }
  });
}
setInterval(checkBoard, 3_000);

/** Crew Schooling runs on real time: finish a lesson as soon as it's done. */
function checkLesson(): void {
  if (catchingUp) return;
  if (finishLesson(state, Date.now(), runner.sink)) {
    hud.set(snapshot(state));
    save();
  }
}
setInterval(checkLesson, 5_000);

/**
 * Nudges: a toast (and the app-icon badge, where supported) when the next
 * lodge level can be built, and a one-time "add to home screen" tip on iPhone.
 */
let toldLodge = 0;
setHaptics(prefs.get().haptics);
setInterval(() => {
  const next = nextLodge(state);
  const ready = !!next && canBuildLodge(state);
  if (ready && next && toldLodge !== next.level) {
    toldLodge = next.level;
    feedback.toast(`The ${next.name} is ready to build! It's on the Marsh tab.`, 'celebrate', 5000);
  }
  try {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (ready) void nav.setAppBadge?.(1);
    else void nav.clearAppBadge?.();
  } catch {
    /* badges unsupported */
  }
  const p = prefs.get();
  const ios = installState.get().ios && !installState.get().installed;
  // A gentle reminder to keep a backup file, at most once a session.
  if (!backupNudged && state.lodge >= 2 && state.stats.lifetimeBirds > 500 && Date.now() - lastFileBackup() > BACKUP_NUDGE_MS && performance.now() > 120_000) {
    backupNudged = true;
    feedback.toast('Ray says: keep a backup of your lodge. Settings → Back up to Files / iCloud.', 'info', 7000);
  }
  if (ios && !p.installTip && state.lodge >= 2) {
    updatePrefs({ ...p, installTip: true });
    feedback.toast('Tip: in Safari, tap Share, then "Add to Home Screen" to play full-screen, like an app.', 'info', 7000);
  }
}, 2000);
void SPECIES;
void FLYWAYS;

const controls: GameControls = {
  act(stage, g = 'marsh') {
    const job = stage === 'log' ? 'log' : (GROUND_JOBS[g][stage] as ActionJob);
    const ok = doAction(state, job, 'manual', runner.sink);
    if (!ok && stage === 'retrieve' && g === 'marsh' && performance.now() - lastNudge > 10_000) {
      lastNudge = performance.now();
      feedback.toast(`Nothing on the water for ${dogNameOf(state.profile)} yet.`);
    }
    hud.set(snapshot(state));
    return ok;
  },
  buyBot(id, count) {
    const n = buyBot(state, id, count, runner.sink);
    hud.set(snapshot(state));
    return n;
  },
  levelUp(id) {
    const ok = levelUpBot(state, id, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  buyStand() {
    const ok = buyStand(state, runner.sink);
    if (ok) hud.set(snapshot(state));
    return ok;
  },
  buyAcre() {
    const ok = buyAcre(state, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  buyUpgrade(id) {
    const ok = buyUpgrade(state, id, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  setGround(g: GroundId) {
    const next = groundOpen(state, g) ? g : 'marsh';
    updatePrefs({ ...prefs.get(), ground: next });
    renderer?.setGround(next);
    hud.set(snapshot(state));
  },
  buyDecoys(g) {
    const ok = buyDecoyBag(state, g, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  claimTask(i) {
    const ok = claimTask(state, i, runner.sink);
    hud.set(snapshot(state));
    if (ok) save();
    return ok;
  },
  buildWing(id) {
    const ok = buildWing(state, id, runner.sink);
    hud.set(snapshot(state));
    if (ok) save();
    return ok;
  },
  claimWeekly() {
    const ok = claimWeeklyTier(state, runner.sink);
    hud.set(snapshot(state));
    if (ok) save();
    return ok;
  },
  wearSkin(id) {
    const ok = wearSkin(state, id);
    if (ok) {
      applySkins();
      hud.set(snapshot(state));
      save();
    }
    return ok;
  },
  takeOffSkin(slot) {
    const ok = takeOffSkin(state, slot);
    if (ok) {
      applySkins();
      hud.set(snapshot(state));
      save();
    }
    return ok;
  },
  startLesson(t) {
    const ok = startLesson(state, t, Date.now(), runner.sink);
    hud.set(snapshot(state));
    if (ok) save();
    return ok;
  },
  levelPlot(g, plot) {
    const ok = levelPlot(state, g, plot);
    hud.set(snapshot(state));
    return ok;
  },
  plantSecondCrop(g, plot, crop) {
    const ok = plantSecondCrop(state, g, plot, crop, runner.sink);
    hud.set(snapshot(state));
    if (ok) save();
    return ok;
  },
  plantCrop(g, plot, crop) {
    const ok = plantCrop(state, g, plot, crop, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  async claimName(raw) {
    const s = state;
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);
    const keep = () => {
      if (s !== state) return;
      s.profile = { ...s.profile, name };
      hud.set(snapshot(s));
      save();
    };
    if (!name || !onlineEnabled() || s.online?.name === name) {
      keep();
      return null;
    }
    try {
      if (s.online) {
        await renamePlayer(s.online.id, s.online.secret, name);
        s.online.name = name;
      } else {
        const secret = newSecret();
        const id = await joinGame(name, secret);
        s.online = { id, secret, name };
      }
      takenName = null;
      keep();
      void syncOnline();
      return null;
    } catch (e) {
      const kind = e instanceof OnlineFailure ? e.kind : 'unknown';
      if (kind === 'name_taken' || kind === 'bad_name') return failureText(e);
      if (kind === 'not_found') s.online = null;
      // Offline or a hiccup: keep the name here; it joins the board later.
      keep();
      return null;
    }
  },
  claimDrifter() {
    const ok = claimDrifter(state, runner.sink);
    if (ok) hud.set(snapshot(state));
    return ok;
  },
  onlineStatus() {
    return { enabled: onlineEnabled() && onlineReady() === true, joined: !!state.online, name: state.online?.name ?? state.profile.name, takenName };
  },
  cloudStatus() {
    const o = state.online;
    return {
      enabled: onlineEnabled() && onlineReady() === true && cloudSaveReady() !== false,
      joined: !!o,
      savedAt: o ? cloudSavedAt(o.id) : null,
      code: o ? restoreCode(o.secret) : null,
    };
  },
  async cloudSaveNow() {
    if (!state.online) return 'Pick a name first, so the cloud knows whose lodge this is.';
    if (onlineReady() !== true) await probeOnline();
    const before = cloudSavedAt(state.online.id);
    await syncOnline();
    const o = state.online;
    if (o && cloudSavedAt(o.id) !== before) return null;
    if (cloudSaveReady() === false) return "Cloud saves aren't switched on yet.";
    return "Couldn't reach the cloud right now. It'll try again in a few minutes.";
  },
  async cloudRestore(name, code) {
    try {
      const r = await cloudRestore(name.trim(), code);
      if (!r.ok) {
        return {
          ok: false as const,
          error: r.why === 'no_save' ? 'No cloud save under that name.' : r.why === 'locked' ? 'Too many tries. Wait 15 minutes and try again.' : "That code doesn't match. Check it and try again.",
        };
      }
      const next = importSave(r.code);
      backupNow(state, 'restore');
      replaceState(next);
      save();
      if (next.online) setCloudSavedAt(next.online.id, new Date(r.saved_at).getTime());
      return { ok: true as const };
    } catch (e) {
      return { ok: false as const, error: e instanceof OnlineFailure ? (e.kind === 'not_set_up' ? "Cloud saves aren't switched on yet." : failureText(e)) : (e as Error).message };
    }
  },
  async fetchBoard(sort) {
    try {
      return { ok: true as const, rows: await leaderboard(sort, state.online?.id ?? null) };
    } catch (e) {
      return { ok: false as const, error: failureText(e) };
    }
  },
  setProfile(name, avatar) {
    state.profile = { ...state.profile, name: name.trim().slice(0, NAME_MAX), avatar };
    hud.set(snapshot(state));
    save();
  },
  setDog(name, breed) {
    const changed = breed !== state.profile.breed;
    state.profile = { ...state.profile, dogName: name.trim().slice(0, DOG_NAME_MAX), breed };
    if (changed) {
      applyBreed();
      // Repaint the scene so the dog wears its new coat.
      renderer?.setRunner(runner);
    }
    hud.set(snapshot(state));
    save();
  },
  buyCarving(id) {
    const ok = buyCarving(state, id, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  claimGuest(id) {
    const ok = claimGuest(state, id, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  fireVolley() {
    const ok = fireVolley(state, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  buildLodge() {
    const ok = buildLodge(state, runner.sink);
    hud.set(snapshot(state));
    if (ok) save();
    return ok;
  },
  buyRung(id) {
    const ok = buyRung(state, id, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  buyTraining(id) {
    const ok = buyTraining(state, id, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  trainDog() {
    const ok = trainDog(state, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  respecPerks() {
    const n = respecPerks(state);
    if (n > 0) {
      hud.set(snapshot(state));
      save();
    }
    return n;
  },
  buyPerk(id) {
    const ok = buyPerk(state, id, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  closeSeason(flyway) {
    const stars = closeSeason(state, flyway, runner.sink);
    hud.set(snapshot(state));
    save();
    return stars;
  },
  moveBot(bot, from, to) {
    const ok = moveBots(state, bot, from, to, 1, runner.sink) > 0;
    hud.set(snapshot(state));
    return ok;
  },
  fixProblem(id) {
    const ok = fixProblem(state, id, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  fixBot(bot) {
    const ok = fixBot(state, bot, runner.sink);
    hud.set(snapshot(state));
    return ok;
  },
  fixAll() {
    const n = fixAll(state, runner.sink);
    hud.set(snapshot(state));
    return n;
  },
  setForeman(retries, backoff) {
    setForemanSettings(state, retries, backoff);
    hud.set(snapshot(state));
  },
  exportSave: () => exportSave(state),
  importSave(code) {
    try {
      const next = importSave(code);
      backupNow(state, 'import');
      replaceState(next);
      save();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  resetSave() {
    backupNow(state, 'reset');
    replaceState(freshState());
    save();
    feedback.toast('A fresh start. The marsh is waiting.');
  },
  listBackups: () => listBackups().map(({ at, why, name, lodge, birds }) => ({ at, why, name, lodge, birds })),
  restoreBackup(at) {
    const b = listBackups().find((x) => x.at === at);
    if (!b) return { ok: false, error: 'That backup is gone.' };
    try {
      const next = deserialize(b.raw);
      backupNow(state, 'restore');
      replaceState(next);
      save();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  setNotation: () => hud.set(snapshot(state)),
  setReducedMotion(on) {
    feedback.reducedMotion = on;
    if (renderer) renderer.options.motion = on ? 0.35 : 1;
  },
  setTimeScale: (s) => (runner.timeScale = s),
  getTimeScale: () => runner.timeScale,
  jumpToPhase: (id) => {
    jumpToPhase(state, id);
    hud.set(snapshot(state));
  },
};

function updatePrefs(p: Prefs): void {
  prefs.set(p);
  savePrefs(p);
  setHaptics(p.haptics);
  audio.setLevels({ music: p.music, ambience: p.ambience, effects: p.effects, muted: p.muted });
  feedback.reducedMotion = p.reducedMotion;
  renderer?.setBatterySaver(p.batterySaver);
}

// --- Audio: starts on the first tap (browser rule), follows the marsh ---------
{
  const p = prefs.get();
  audio.setLevels({ music: p.music, ambience: p.ambience, effects: p.effects, muted: p.muted });
  const unlock = () => {
    audio.start();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => (document.hidden ? audio.suspend() : audio.resume()));
  // Wooden click for every button press.
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b && !b.classList.contains('hunt-btn')) audio.play('click');
  }, true);
  setInterval(() => {
    const hour = clockAt(state.clock.dayTime).hour;
    audio.setEnvironment({
      wind: state.environment.wind,
      darkness: computeSkyState(hour).darkness,
      activity: duckActivityAt(hour),
      rain: state.environment.weather === 'drizzle',
      hour,
      special: state.environment.special ?? null,
      place: renderer?.ground ?? 'marsh',
    });
  }, 500);
}

async function startScene(host: HTMLElement): Promise<void> {
  renderer = new Renderer(host, runner);
  renderer.options.motion = prefs.get().reducedMotion ? 0.35 : 1;
  renderer.setBatterySaver(prefs.get().batterySaver);
  renderer.onEvent = onEvent;
  renderer.onFix = (bot) => controls.fixBot(bot);
  // Busy marsh: a shot you can see stands for many; show how many birds it took.
  renderer.onTally = (birds, at) => {
    if (prefs.get().reducedMotion && birds < 10) return;
    feedback.float(`+${formatNumber(birds, prefs.get().notation)} birds`, at.x, at.y - 10, 'tally');
  };
  renderer.onTap = onSceneTap;
  await renderer.init();
  const lastGround = prefs.get().ground;
  if (lastGround !== 'marsh' && groundOpen(state, lastGround)) renderer.setGround(lastGround);
  document.body.classList.add('is-ready');
  if (loaded.kind === 'loaded') {
    const away = (Date.now() - state.meta.lastSaved) / 1000;
    if (state.meta.lastSaved > 0 && away > OFFLINE.minSummarySeconds) void catchUp(away);
    else feedback.toast(`Welcome back to the marsh. Day ${state.clock.day}.`);
  }
  // After any offline catch-up has started, so the gift lands on top.
  setTimeout(checkBoard, 1500);
  // Perks that left the Legacy tree hand their stars back (once).
  setTimeout(() => {
    const back = state.legacy.refunded ?? 0;
    if (back <= 0) return;
    delete state.legacy.refunded;
    feedback.toast(`The Legacy tree has new perks. The old ones you owned gave back ${back} star${back > 1 ? 's' : ''} to spend.`, 'celebrate', 7000);
    hud.set(snapshot(state));
    save();
  }, 2500);
  setTimeout(checkLesson, 1200);
  // Shown once, even if the page reloads right after the fresh start.
  const NOTICE = 'duck-hunt-idle.freshStartNotice';
  try {
    if (loaded.kind === 'restart') localStorage.setItem(NOTICE, '1');
  } catch {
    /* ignore */
  }
  let notice = loaded.kind === 'restart';
  try {
    notice ||= localStorage.getItem(NOTICE) === '1';
  } catch {
    /* ignore */
  }
  if (notice) {
    setTimeout(() => {
      feedback.toast('Everyone starts fresh with this update. Your old lodge is kept as a backup in Settings.', 'info', 8000);
      try {
        localStorage.removeItem(NOTICE);
      } catch {
        /* ignore */
      }
    }, 2500);
  } else if (loaded.kind === 'error') feedback.toast("Your old save couldn't be read, so a fresh marsh was started. A backup was kept.", 'info', 6000);
  else if (justUpdated()) setTimeout(() => feedback.toast('The game updated. Your save came along.', 'good', 3500), 2500);
}

const root = document.getElementById('app')!;
root.innerHTML = '';
render(
  h(App, {
    hud,
    prefs,
    controls,
    onPrefs: updatePrefs,
    onSceneHost: (el: HTMLElement) => {
      startScene(el).catch((err: unknown) => {
        console.error('Failed to start the marsh scene', err);
        el.classList.add('scene-host--failed');
      });
    },
  }),
  root,
);

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__marsh = {
    get state() { return state; },
    get runner() { return runner; },
    controls,
    get renderer() { return renderer; },
  };
}
