/**
 * Skins: keepsakes won from the weekly challenge. Each one changes how a part
 * of the lodge looks and gives a slight lift, only while it's worn.
 */

export type SkinSlot = 'border' | 'lodge' | 'water' | 'crew' | 'decoys' | 'collar';

export type SkinId =
  // Round 1
  | 'snowDecoys' | 'ganderBorder'
  | 'brassCollar' | 'gildedLodge'
  | 'clearSpring' | 'plumeBorder'
  | 'rustCoats' | 'duskPond'
  // Round 2
  | 'canadaDecoys' | 'cattailFrame'
  | 'leatherCollar' | 'cedarLodge'
  | 'moonlitBay' | 'woodDuckFrame'
  | 'oliveCoats' | 'autumnPond'
  // Round 3
  | 'blueGooseDecoys' | 'honkerFrame'
  | 'silverCollar' | 'sunsetLodge'
  | 'glacierWater' | 'harlequinFrame'
  | 'navyCoats' | 'cranberryBog';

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
  /** Decoy skins: the carved birds set out in the spread. */
  decoyKeys?: readonly string[];
  /** Frames: the second colour of the picture frame. */
  accent?: number;
}

export const SKINS: Record<SkinId, SkinDef> = {
  snowDecoys: {
    id: 'snowDecoys', slot: 'decoys', name: 'Snow Goose Spread', blurb: 'White decoys with black wingtips. Geese and ducks alike come for a look.',
    effect: '+2% flocks', fx: { flocks: 0.02 }, color: 0xf2efe6,
    decoyKeys: ['decoy.species.snowGoose', 'decoy.species.snowGoose', 'decoy.species.blueGoose'],
  },
  ganderBorder: {
    id: 'ganderBorder', slot: 'border', name: "Gander's Frame", blurb: 'A frame of goose feathers round your picture. Top three of a Goose Week.',
    effect: '+1% coins', fx: { coins: 0.01 }, color: 0x8a7a64, accent: 0xf2efe6,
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
    effect: '+1% coins', fx: { coins: 0.01 }, color: 0x3f7f8a, accent: 0xe2bf6c,
  },
  rustCoats: {
    id: 'rustCoats', slot: 'crew', name: 'Rust Coats', blurb: 'Fresh rust-red paint for the whole crew. They work prouder in it.',
    effect: '+2% crew speed', fx: { crew: 0.02 }, color: 0xd9907a,
  },
  duskPond: {
    id: 'duskPond', slot: 'water', name: 'Dusk Pond', blurb: 'Water that holds a little of the sunset all day. Top three of a Big Bag Week.',
    effect: '+1% flocks', fx: { flocks: 0.01 }, color: 0x8a6a8a,
  },

  canadaDecoys: {
    id: 'canadaDecoys', slot: 'decoys', name: 'Honker Spread', blurb: 'Big Canada goose decoys, black necks and white chinstraps. Everything comes to look.',
    effect: '+2% flocks', fx: { flocks: 0.02 }, color: 0x4a4038,
    decoyKeys: ['decoy.species.canadaGoose', 'decoy.drake', 'decoy.species.canadaGoose'],
  },
  cattailFrame: {
    id: 'cattailFrame', slot: 'border', name: 'Cattail Frame', blurb: 'Cattails and reeds round your picture. Top three of a Goose Week.',
    effect: '+1% coins', fx: { coins: 0.01 }, color: 0x7c8f5a, accent: 0xb89a5a,
  },
  leatherCollar: {
    id: 'leatherCollar', slot: 'collar', name: 'Leather Collar', blurb: 'Oiled leather with a brass ring. Soft on the neck, quick on the water.',
    effect: '+2% fetch speed', fx: { fetch: 0.02 }, color: 0x7a4a2a,
  },
  cedarLodge: {
    id: 'cedarLodge', slot: 'lodge', name: 'Cedar Lodge', blurb: 'Fresh cedar shingles, warm and red. Top three of a Golden Week.',
    effect: '+2% coins', fx: { coins: 0.02 }, color: 0xf0c0a0,
  },
  moonlitBay: {
    id: 'moonlitBay', slot: 'water', name: 'Moonlit Water', blurb: 'Cool silver-blue water, like a calm night under a full moon.',
    effect: '+1% flocks', fx: { flocks: 0.01 }, color: 0x7f98c0,
  },
  woodDuckFrame: {
    id: 'woodDuckFrame', slot: 'border', name: 'Wood Duck Frame', blurb: 'Green, chestnut and white, like a drake in spring. Top three of a Rare Bird Week.',
    effect: '+1% coins', fx: { coins: 0.01 }, color: 0x2f6a4a, accent: 0xa0522d,
  },
  oliveCoats: {
    id: 'oliveCoats', slot: 'crew', name: 'Olive Coats', blurb: 'Waxed olive coats for the crew. Warm, dry and a little bit proud.',
    effect: '+2% crew speed', fx: { crew: 0.02 }, color: 0xb8c08a,
  },
  autumnPond: {
    id: 'autumnPond', slot: 'water', name: 'Autumn Pond', blurb: 'Amber water full of fallen leaves. Top three of a Big Bag Week.',
    effect: '+1% flocks', fx: { flocks: 0.01 }, color: 0xb08a4a,
  },

  blueGooseDecoys: {
    id: 'blueGooseDecoys', slot: 'decoys', name: 'Blue Goose Spread', blurb: 'Dusky blue-phase snow goose decoys with white heads.',
    effect: '+2% flocks', fx: { flocks: 0.02 }, color: 0x6a7080,
    decoyKeys: ['decoy.species.blueGoose', 'decoy.species.blueGoose', 'decoy.species.rossGoose'],
  },
  honkerFrame: {
    id: 'honkerFrame', slot: 'border', name: 'Honker Frame', blurb: 'Black and white, like a Canada goose. Top three of a Goose Week.',
    effect: '+1% coins', fx: { coins: 0.01 }, color: 0x2d2520, accent: 0xf2efe6,
  },
  silverCollar: {
    id: 'silverCollar', slot: 'collar', name: 'Silver Collar', blurb: 'A bright silver collar that catches the morning light.',
    effect: '+2% fetch speed', fx: { fetch: 0.02 }, color: 0xb8c0c8,
  },
  sunsetLodge: {
    id: 'sunsetLodge', slot: 'lodge', name: 'Sunset Lodge', blurb: 'The lodge glows like it\'s always golden hour. Top three of a Golden Week.',
    effect: '+2% coins', fx: { coins: 0.02 }, color: 0xffc890,
  },
  glacierWater: {
    id: 'glacierWater', slot: 'water', name: 'Glacier Water', blurb: 'Milky blue-green meltwater, cold and clear.',
    effect: '+1% flocks', fx: { flocks: 0.01 }, color: 0x7fc0c0,
  },
  harlequinFrame: {
    id: 'harlequinFrame', slot: 'border', name: 'Harlequin Frame', blurb: 'Slate blue with chestnut and white, the rarest drake on the coast. Top three of a Rare Bird Week.',
    effect: '+1% coins', fx: { coins: 0.01 }, color: 0x46566e, accent: 0xb5562b,
  },
  navyCoats: {
    id: 'navyCoats', slot: 'crew', name: 'Navy Coats', blurb: 'Deep navy wool for the crew, with brass buttons.',
    effect: '+2% crew speed', fx: { crew: 0.02 }, color: 0x9aa4c8,
  },
  cranberryBog: {
    id: 'cranberryBog', slot: 'water', name: 'Cranberry Bog', blurb: 'Water red with floating berries at harvest time. Top three of a Big Bag Week.',
    effect: '+1% flocks', fx: { flocks: 0.01 }, color: 0xb05a6a,
  },
};

export const SKIN_ORDER: readonly SkinId[] = [
  'snowDecoys', 'ganderBorder', 'brassCollar', 'gildedLodge', 'clearSpring', 'plumeBorder', 'rustCoats', 'duskPond',
  'canadaDecoys', 'cattailFrame', 'leatherCollar', 'cedarLodge', 'moonlitBay', 'woodDuckFrame', 'oliveCoats', 'autumnPond',
  'blueGooseDecoys', 'honkerFrame', 'silverCollar', 'sunsetLodge', 'glacierWater', 'harlequinFrame', 'navyCoats', 'cranberryBog',
];

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** Inline style for a picture frame skin (round the avatar). */
export function frameStyle(id: SkinId | undefined): Record<string, string> | undefined {
  const d = id ? SKINS[id] : undefined;
  if (!d || d.slot !== 'border') return undefined;
  // An outline draws over the picture (a shadow would sit under it).
  return { outline: `4px double ${hex(d.color)}`, outlineOffset: '-5px', backgroundColor: hex(d.accent ?? d.color) };
}
/** Inline style for the little frame mark by a name on the leaderboard. */
export function frameDot(id: string | undefined): Record<string, string> | undefined {
  const d = id ? SKINS[id as SkinId] : undefined;
  if (!d || d.slot !== 'border') return undefined;
  return { background: `radial-gradient(circle, ${hex(d.accent ?? d.color)} 35%, ${hex(d.color)} 40%)` };
}

export const SLOT_NAMES: Record<SkinSlot, string> = {
  border: 'Frame', lodge: 'Lodge', water: 'Water', crew: 'Crew', decoys: 'Decoys', collar: 'Collar',
};
