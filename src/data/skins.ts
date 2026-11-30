/**
 * Skins: keepsakes won from the weekly challenge. Each one changes how a part
 * of the lodge looks and gives a slight lift, only while it's worn.
 */

export type SkinSlot = 'border' | 'lodge' | 'water' | 'crew' | 'decoys' | 'collar';

export type SkinId =
  | 'snowDecoys' | 'ganderBorder'
  | 'brassCollar' | 'gildedLodge'
  | 'clearSpring' | 'plumeBorder'
  | 'rustCoats' | 'duskPond';

export interface SkinFx {
  coins?: number;
  flocks?: number;
  crew?: number;
  fetch?: number;
}

export interface SkinDef {
  id: SkinId;
  slot: SkinSlot;
  name: string;
  /** What it looks like, in Ray's words. */
  blurb: string;
  /** The lift, as a short line ("+2% flocks"). */
  effect: string;
  fx: SkinFx;
  /** A colour that stands for it (the swatch in Settings, and the tint it paints). */
  color: number;
}

export const SKINS: Record<SkinId, SkinDef> = {
  snowDecoys: {
    id: 'snowDecoys', slot: 'decoys', name: 'Snow Goose Spread', blurb: 'White decoys with black wingtips. Geese and ducks alike come for a look.',
    effect: '+2% flocks', fx: { flocks: 0.02 }, color: 0xf2efe6,
  },
  ganderBorder: {
    id: 'ganderBorder', slot: 'border', name: "Gander's Frame", blurb: 'A frame of goose feathers round your picture. Top three of a Goose Week.',
    effect: '+1% coins', fx: { coins: 0.01 }, color: 0x8a7a64,
  },
  brassCollar: {
    id: 'brassCollar', slot: 'collar', name: 'Brass Collar', blurb: 'A polished brass collar for the dog. Fetches a touch quicker for the pride of it.',
    effect: '+2% fetch speed', fx: { fetch: 0.02 }, color: 0xc89a3e,
  },
  gildedLodge: {
    id: 'gildedLodge', slot: 'lodge', name: 'Gilded Lodge', blurb: 'Warm gold paint on the trim and a shine on the windows. Top three of a Golden Week.',
    effect: '+2% coins', fx: { coins: 0.02 }, color: 0xffe2a0,
  },
  clearSpring: {
    id: 'clearSpring', slot: 'water', name: 'Clear Spring', blurb: 'Spring-fed water, clear and green over the gravel.',
    effect: '+1% flocks', fx: { flocks: 0.01 }, color: 0x5fa79a,
  },
  plumeBorder: {
    id: 'plumeBorder', slot: 'border', name: 'Plume Frame', blurb: 'A frame of bright rare feathers. Top three of a Rare Bird Week.',
    effect: '+1% coins', fx: { coins: 0.01 }, color: 0x3f7f8a,
  },
  rustCoats: {
    id: 'rustCoats', slot: 'crew', name: 'Rust Coats', blurb: 'Fresh rust-red paint for the whole crew. They work prouder in it.',
    effect: '+2% crew speed', fx: { crew: 0.02 }, color: 0xd9907a,
  },
  duskPond: {
    id: 'duskPond', slot: 'water', name: 'Dusk Pond', blurb: 'Water that holds a little of the sunset all day. Top three of a Big Bag Week.',
    effect: '+1% flocks', fx: { flocks: 0.01 }, color: 0x8a6a8a,
  },
};

export const SKIN_ORDER: readonly SkinId[] = ['snowDecoys', 'ganderBorder', 'brassCollar', 'gildedLodge', 'clearSpring', 'plumeBorder', 'rustCoats', 'duskPond'];

export const SLOT_NAMES: Record<SkinSlot, string> = {
  border: 'Frame', lodge: 'Lodge', water: 'Water', crew: 'Crew', decoys: 'Decoys', collar: 'Collar',
};
