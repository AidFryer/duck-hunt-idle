import type { Graphics } from 'pixi.js';
import { palette } from '../../data/palette';
import type { WingId } from '../../data/wings';

/**
 * The lodge's wings, drawn in the lodge painting's own units (230×160, the
 * ground at y=146) so they scale and sit with it. Each wing grows in three
 * steps: levels 1–3, 4–7 and 8–10.
 *
 * Behind the lodge: the East Wing (right) and the Map Library (left), peeking
 * over the roof. On the water to the right: the Long Porch (a covered
 * boardwalk off the dock) and the Kennel House on its own little pier.
 */
export const tierOf = (level: number): number => (level >= 8 ? 3 : level >= 4 ? 2 : level >= 1 ? 1 : 0);

const ROOF = 0x7c3f24;
const ROOF_DARK = 0x5e2e1a;
const LOG = 0xc99a68;
const LOG_DARK = 0x9a6a40;
const STONE = 0x8d877c;
const STONE_DARK = 0x655f57;
const GLASS = 0xf2d58a;

type Wings = Partial<Record<WingId, number>>;

/** The wings that stand behind the lodge. */
export function drawWingsBack(g: Graphics, wings: Wings): void {
  g.clear();
  const east = tierOf(wings.eastWing ?? 0);
  if (east > 0) {
    // A log annex behind the right side, its gable over the roof.
    const top = east === 1 ? 60 : east === 2 ? 50 : 40;
    g.rect(146, top, 70, 146 - top).fill(LOG);
    for (let y = top + 6; y < 140; y += 7) g.moveTo(146, y).lineTo(216, y).stroke({ width: 1.2, color: LOG_DARK, alpha: 0.7 });
    g.poly([140, top + 2, 181, top - 26, 222, top + 2]).fill(ROOF);
    g.moveTo(140, top + 2).lineTo(181, top - 26).lineTo(222, top + 2).stroke({ width: 2, color: ROOF_DARK });
    // Windows: more of them as it grows.
    const rows = east;
    for (let r = 0; r < rows; r++) {
      const y = top + 8 + r * 20;
      if (y > 120) break;
      g.rect(194, y, 12, 10).fill(GLASS).stroke({ width: 1.4, color: palette.woodDark });
    }
    if (east >= 2) {
      // A chimney of its own.
      g.rect(200, top - 24, 8, 18).fill(STONE).stroke({ width: 1, color: STONE_DARK });
    }
    if (east >= 3) {
      // A round attic window under the peak.
      g.circle(181, top - 8, 5).fill(GLASS).stroke({ width: 1.4, color: palette.woodDark });
    }
  }
  const lib = tierOf(wings.mapLibrary ?? 0);
  if (lib > 0) {
    // A stone room with a steep roof behind the left of the lodge.
    const top = lib === 1 ? 44 : lib === 2 ? 34 : 26;
    g.rect(50, top, 48, 70 - top + 20).fill(STONE);
    for (let y = top + 5; y < 90; y += 6) g.moveTo(50, y).lineTo(98, y).stroke({ width: 0.8, color: STONE_DARK, alpha: 0.6 });
    g.poly([45, top + 2, 74, top - 24, 103, top + 2]).fill(ROOF_DARK);
    // The map room's round window.
    g.circle(74, top - 6, 5).fill(GLASS).stroke({ width: 1.4, color: palette.woodDark });
    if (lib >= 2) {
      // A brass weathervane on the peak.
      g.moveTo(74, top - 24).lineTo(74, top - 36).stroke({ width: 1.2, color: palette.brass });
      g.poly([74, top - 36, 84, top - 33, 74, top - 30]).fill(palette.brass);
    }
    if (lib >= 3) {
      // A little observatory dome to one side.
      g.circle(96, top + 2, 7).fill(palette.brass);
      g.rect(89, top + 2, 14, 4).fill(STONE_DARK);
    }
  }
}

/** The wings out on the water (to the right of the dock). */
export function drawWingsFront(g: Graphics, wings: Wings): void {
  g.clear();
  const porch = tierOf(wings.longPorch ?? 0);
  const kennel = tierOf(wings.kennelHouse ?? 0);
  const deckY = 138;
  if (porch > 0) {
    // A covered boardwalk running out from the end of the dock.
    const end = porch === 1 ? 270 : porch === 2 ? 300 : 330;
    g.rect(226, deckY, end - 226, 5).fill(palette.wood).stroke({ width: 1, color: palette.woodDark });
    for (let x = 230; x <= end; x += 16) g.rect(x, deckY + 5, 3, 10).fill(palette.woodDark);
    // Posts and a long low roof.
    for (let x = 232; x <= end - 4; x += 24) g.rect(x, deckY - 24, 2.5, 24).fill(palette.woodDark);
    g.poly([224, deckY - 22, 230, deckY - 32, end + 4, deckY - 32, end + 10, deckY - 22]).fill(ROOF);
    // A railing.
    g.moveTo(226, deckY - 8).lineTo(end, deckY - 8).stroke({ width: 1.4, color: palette.woodLight });
    if (porch >= 2) {
      // Rocking chairs.
      for (const x of [248, 274]) {
        if (x > end - 10) break;
        g.rect(x, deckY - 9, 7, 2).fill(palette.woodDark);
        g.rect(x + 5, deckY - 17, 2, 10).fill(palette.woodDark);
      }
    }
    if (porch >= 3) {
      // String lights along the eaves.
      for (let x = 232; x < end; x += 9) g.circle(x, deckY - 21 + ((x / 9) % 2), 1.4).fill(palette.lampGlow);
    }
  }
  if (kennel > 0) {
    // The Kennel House on its own little pier, past the boardwalk.
    const x0 = porch >= 3 ? 334 : porch === 2 ? 304 : porch === 1 ? 274 : 236;
    const w = kennel === 1 ? 26 : kennel === 2 ? 34 : 42;
    g.rect(x0, deckY, w + 8, 5).fill(palette.wood).stroke({ width: 1, color: palette.woodDark });
    for (let x = x0 + 2; x <= x0 + w + 6; x += 12) g.rect(x, deckY + 5, 3, 10).fill(palette.woodDark);
    const top = deckY - 20;
    g.rect(x0 + 4, top, w, 20).fill(palette.rust);
    g.poly([x0, top + 2, x0 + 4 + w / 2, top - 12, x0 + w + 8, top + 2]).fill(ROOF_DARK);
    // An arched door, and a bone over it once it's grand.
    g.roundRect(x0 + 4 + w / 2 - 5, top + 7, 10, 13, 5).fill(palette.ink);
    if (kennel >= 2) g.rect(x0 + w - 4, top + 5, 7, 6).fill(GLASS).stroke({ width: 1, color: palette.woodDark });
    if (kennel >= 3) {
      g.roundRect(x0 + 4 + w / 2 - 6, top - 6, 12, 3, 1.5).fill(palette.cream);
      // A fenced run along the pier.
      g.moveTo(x0, deckY - 6).lineTo(x0 + w + 8, deckY - 6).stroke({ width: 1, color: palette.woodLight });
    }
  }
}

/** Does anything stand out on the water (for the bank and reflections)? */
export const hasFrontWings = (wings: Wings): boolean => (wings.longPorch ?? 0) > 0 || (wings.kennelHouse ?? 0) > 0;
