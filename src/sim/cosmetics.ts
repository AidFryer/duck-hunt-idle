import { SKINS, type SkinFx, type SkinId, type SkinSlot } from '../data/skins';
import type { EventSink } from './events';
import type { GameState } from './state';

const NONE: Required<SkinFx> = { coins: 0, flocks: 0, crew: 0, fetch: 0 };
let memoKey = '';
let memoFx: Required<SkinFx> = NONE;

/** The lift from the skins being worn (only worn ones count). */
export function skinFx(s: GameState): Required<SkinFx> {
  const eq = s.cosmetics.equipped;
  const ids = Object.values(eq) as SkinId[];
  if (ids.length === 0) return NONE;
  const key = ids.join(',');
  if (key === memoKey) return memoFx;
  const fx = { coins: 0, flocks: 0, crew: 0, fetch: 0 };
  for (const id of ids) {
    const d = SKINS[id];
    if (!d) continue;
    fx.coins += d.fx.coins ?? 0;
    fx.flocks += d.fx.flocks ?? 0;
    fx.crew += d.fx.crew ?? 0;
    fx.fetch += d.fx.fetch ?? 0;
  }
  memoKey = key;
  memoFx = fx;
  return fx;
}

export const ownsSkin = (s: GameState, id: SkinId): boolean => s.cosmetics.owned.includes(id);

/** Add a skin to the collection; it's put on right away if that spot is bare. Returns true if it's new. */
export function grantSkin(s: GameState, id: SkinId, _events?: EventSink): boolean {
  if (ownsSkin(s, id)) return false;
  s.cosmetics.owned.push(id);
  const slot = SKINS[id].slot;
  if (!s.cosmetics.equipped[slot]) s.cosmetics.equipped[slot] = id;
  return true;
}

/** Wear a skin you own (it replaces whatever was in that spot). */
export function wearSkin(s: GameState, id: SkinId): boolean {
  if (!ownsSkin(s, id)) return false;
  s.cosmetics.equipped[SKINS[id].slot] = id;
  return true;
}

export function takeOffSkin(s: GameState, slot: SkinSlot): boolean {
  if (!s.cosmetics.equipped[slot]) return false;
  delete s.cosmetics.equipped[slot];
  return true;
}

/** The worn skin in a spot, if any. */
export const wornIn = (s: GameState, slot: SkinSlot): SkinId | undefined => s.cosmetics.equipped[slot];
