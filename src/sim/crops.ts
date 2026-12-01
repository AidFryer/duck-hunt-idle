import { legacyFx } from './prestige';
import Decimal from 'break_infinity.js';
import { CROP_DRAW_GROWTH, CROP_GROW_SECONDS, CROPS, FAR_PLOT_COUNT, PLOT_LEVELS, PLOT_PRICE, plotCount, type CropId } from '../data/crops';
import type { GroundId } from '../data/economy';
import { groundOpen } from './economy';
import type { SpeciesId } from '../data/species';
import type { Price } from './economy';
import type { EventSink } from './events';
import type { GameState, PlotState } from './state';

/**
 * Food plots work the same on every ground: plant a crop (level 1), it grows
 * in, and each level after that draws more flocks to that ground only.
 */

/** A ground's plots (the marsh's live in `state.plots`). */
export function plotsOf(state: GameState, g: GroundId): PlotState[] {
  return g === 'marsh' ? state.plots : state.groundPlots[g];
}

/** How many plots are open on a ground right now. */
export function openPlots(state: GameState, g: GroundId): number {
  if (g === 'marsh') return plotCount(state.lodge);
  return groundOpen(state, g) ? FAR_PLOT_COUNT : 0;
}

export function cropPrice(crop: CropId, plot: number): Price {
  const d = CROPS[crop];
  return { coins: new Decimal(d.coins * (plot + 1)), feathers: new Decimal(d.feathers * (plot + 1)) };
}

export function canPlant(state: GameState, g: GroundId, plot: number, crop: CropId): boolean {
  if (plot < 0 || plot >= openPlots(state, g)) return false;
  const d = CROPS[crop];
  if (d.ground !== g || !d.flyways.includes(state.flyway)) return false;
  if (plotsOf(state, g)[plot]?.crop === crop) return false;
  const p = cropPrice(crop, plot);
  return state.currencies.coins.gte(p.coins) && state.currencies.feathers.gte(p.feathers);
}

/** Plant (or replant) a plot. The new crop starts growing from scratch; the plot keeps its level. */
export function plantCrop(state: GameState, g: GroundId, plot: number, crop: CropId, events?: EventSink): boolean {
  if (!canPlant(state, g, plot, crop)) return false;
  const p = cropPrice(crop, plot);
  state.currencies.coins = state.currencies.coins.sub(p.coins);
  state.currencies.feathers = state.currencies.feathers.sub(p.feathers);
  const list = plotsOf(state, g);
  // A second crop can't be the same as the first.
  const crop2 = list[plot]?.crop2 === crop ? null : list[plot]?.crop2 ?? null;
  list[plot] = { crop, crop2, growth: 0, level: Math.max(1, list[plot]?.level ?? 0) };
  events?.push({ type: 'cropPlanted', plot, crop, ...(g === 'marsh' ? {} : { ground: g }) });
  return true;
}

export function stepCrops(state: GameState, dt: number): void {
  for (const g of ['marsh', 'timber', 'field', 'bay'] as const) {
    for (const p of plotsOf(state, g)) if (p.crop && p.growth < 1) p.growth = Math.min(1, p.growth + dt / CROP_GROW_SECONDS);
  }
}

/** The second crop works at this share of its strength (Double Crop). */
export const SECOND_CROP_SHARE = 0.5;

interface Growing {
  crop: CropId;
  growth: number;
  level: number;
  /** 1 for a plot's main crop, less for a second crop. */
  weight: number;
  /** The plot's own crop (its level counts once, with this one). */
  main: boolean;
}

const fits = (state: GameState, g: GroundId, crop: CropId | null | undefined): crop is CropId =>
  !!crop && CROPS[crop].ground === g && CROPS[crop].flyways.includes(state.flyway);

/** Crops in a ground's open plots (a marsh crop from another flyway goes fallow). */
function growing(state: GameState, g: GroundId): Growing[] {
  const n = openPlots(state, g);
  const two = !!state.legacy.perks.doubleCrop;
  const out: Growing[] = [];
  plotsOf(state, g).forEach((p, i) => {
    if (i >= n) return;
    if (fits(state, g, p.crop)) out.push({ crop: p.crop, growth: p.growth, level: p.level, weight: 1, main: true });
    if (two && p.crop && fits(state, g, p.crop2) && p.crop2 !== p.crop) out.push({ crop: p.crop2, growth: p.growth, level: 0, weight: SECOND_CROP_SHARE, main: false });
  });
  return out;
}

/** × flocks on a ground from its plots. */
export function cropFlockRate(state: GameState, g: GroundId = 'marsh'): number {
  let m = 1;
  const k = legacyFx(state).crops;
  for (const p of growing(state, g)) m *= (1 + (CROPS[p.crop].flockRate - 1) * p.growth * k * p.weight) * (p.main ? plotLevelMult(p.level) : 1);
  return m;
}

/** + birds per flock on a ground from its plots. */
export function cropFlockSize(state: GameState, g: GroundId = 'marsh'): number {
  let n = 0;
  for (const p of growing(state, g)) n += CROPS[p.crop].flockSize * p.growth * p.weight + (p.main ? Math.floor(p.level / PLOT_LEVELS.birdsEvery) : 0);
  return n;
}

/** Can a second crop go in this plot? (Double Crop, a planted plot, a different crop.) */
export function canPlantSecond(state: GameState, g: GroundId, plot: number, crop: CropId): boolean {
  if (!state.legacy.perks.doubleCrop) return false;
  const p = plotsOf(state, g)[plot];
  if (!p?.crop || p.crop === crop || p.crop2 === crop || plot >= openPlots(state, g)) return false;
  if (!fits(state, g, crop)) return false;
  const price = cropPrice(crop, plot);
  return state.currencies.coins.gte(price.coins) && state.currencies.feathers.gte(price.feathers);
}

/** Plant a second crop alongside the first (it grows with the plot). */
export function plantSecondCrop(state: GameState, g: GroundId, plot: number, crop: CropId, events?: EventSink): boolean {
  if (!canPlantSecond(state, g, plot, crop)) return false;
  const price = cropPrice(crop, plot);
  state.currencies.coins = state.currencies.coins.sub(price.coins);
  state.currencies.feathers = state.currencies.feathers.sub(price.feathers);
  plotsOf(state, g)[plot]!.crop2 = crop;
  events?.push({ type: 'cropPlanted', plot, crop, ...(g === 'marsh' ? {} : { ground: g }) });
  return true;
}

/** × flocks from a plot's level (level 1 = ×1). */
export function plotLevelMult(level: number): number {
  return Math.pow(PLOT_LEVELS.flockRateGrowth, Math.max(0, level - 1));
}

/** How much one plot lifts its ground's flocks right now (1.3 = +30%). */
export function plotFlockRate(state: GameState, g: GroundId, plot: number): number {
  const p = plotsOf(state, g)[plot];
  if (!p?.crop || plot >= openPlots(state, g) || !CROPS[p.crop].flyways.includes(state.flyway)) return 1;
  return (1 + (CROPS[p.crop].flockRate - 1) * p.growth * legacyFx(state).crops) * plotLevelMult(p.level);
}

// ---------------------------------------------------------------- plot levels

/** Price of the next level for a plot (the same curve everywhere, scaled per ground). */
export function plotLevelPrice(g: GroundId, plot: number, level: number): Price {
  const k = PLOT_PRICE[g] * (plot + 1) * (plot + 1) * Math.pow(PLOT_LEVELS.costGrowth, Math.max(0, level - 1));
  return { coins: new Decimal(PLOT_LEVELS.costCoins * k).floor(), feathers: new Decimal(PLOT_LEVELS.costFeathers * k).floor() };
}

export function canLevelPlot(state: GameState, g: GroundId, plot: number): boolean {
  const p = plotsOf(state, g)[plot];
  if (!p?.crop || plot >= openPlots(state, g)) return false;
  const price = plotLevelPrice(g, plot, p.level);
  return state.currencies.coins.gte(price.coins) && state.currencies.feathers.gte(price.feathers);
}

export function levelPlot(state: GameState, g: GroundId, plot: number): boolean {
  if (!canLevelPlot(state, g, plot)) return false;
  const p = plotsOf(state, g)[plot]!;
  const price = plotLevelPrice(g, plot, p.level);
  state.currencies.coins = state.currencies.coins.sub(price.coins);
  state.currencies.feathers = state.currencies.feathers.sub(price.feathers);
  p.level += 1;
  return true;
}

export function cropSpeciesMult(state: GameState, id: SpeciesId, g: GroundId = 'marsh'): number {
  let m = 1;
  for (const p of growing(state, g)) {
    const k = CROPS[p.crop].species[id];
    if (k) m *= 1 + (k - 1) * p.growth * legacyFx(state).crops * p.weight;
  }
  return m;
}

/** Is one of these crops grown in enough (on its own ground) to draw its birds? */
export function cropGrown(state: GameState, crops: readonly CropId[]): boolean {
  return (['marsh', 'timber', 'field', 'bay'] as const).some((g) => growing(state, g).some((p) => crops.includes(p.crop) && p.growth >= CROP_DRAW_GROWTH));
}
