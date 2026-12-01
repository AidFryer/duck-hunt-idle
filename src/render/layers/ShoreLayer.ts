import { Container, Graphics, Sprite } from 'pixi.js';
import { palette } from '../../data/palette';
import { lerpColor, shadeColor } from '../../util/color';
import { clamp, seededRandom } from '../../util/math';
import { LODGE_SIZE, lodgeAnchors } from '../assets/painters';
import type { TextureLibrary } from '../assets/TextureLibrary';
import type { FrameContext, Layer, SceneLayout } from '../types';
import type { WingId } from '../../data/wings';
import { drawWingsBack, drawWingsFront, tierOf } from './WingsArt';

/**
 * The lodge's bank on the left: grassy mound, the lodge itself with its
 * dock, warm window light at dusk and a lantern that flickers at night.
 */
export class ShoreLayer implements Layer {
  readonly view = new Container();
  readonly reflection = new Container();
  private readonly lit = new Container();
  private readonly bank = new Graphics();
  private readonly lodge: Sprite;
  private readonly glow: Sprite;
  private readonly lodgeRefl: Sprite;
  /** A worn lodge skin's tint (white: none). */
  lodgeTint = 0xffffff;
  private readonly glowRefl: Sprite;
  private readonly bankRefl: Graphics;
  /** Lodge wings: behind the lodge, and out on the water past the dock. */
  private readonly wingsBack = new Graphics();
  private readonly wingsFront = new Graphics();
  private readonly wingsBackRefl: Graphics;
  private readonly wingsFrontRefl: Graphics;
  private wingsKey = '';
  private lodgeScale = 1;
  private level = 3;
  private lodgeX = 0;
  private ground = 0;

  constructor(private readonly tex: TextureLibrary) {
    this.lodge = new Sprite(tex.get('lodge'));
    this.lodge.anchor.set(0, LODGE_SIZE.ground / LODGE_SIZE.h);
    this.glow = new Sprite(tex.get('lodgeGlow'));
    this.glow.anchor.copyFrom(this.lodge.anchor);
    this.glow.blendMode = 'add';
    this.lit.addChild(this.bank, this.wingsBack, this.lodge, this.wingsFront);
    this.view.addChild(this.lit, this.glow);

    this.bankRefl = new Graphics(this.bank.context);
    this.lodgeRefl = new Sprite(tex.get('lodge'));
    this.lodgeRefl.anchor.copyFrom(this.lodge.anchor);
    this.glowRefl = new Sprite(tex.get('lodgeGlow'));
    this.glowRefl.anchor.copyFrom(this.lodge.anchor);
    this.glowRefl.blendMode = 'add';
    this.wingsBackRefl = new Graphics(this.wingsBack.context);
    this.wingsFrontRefl = new Graphics(this.wingsFront.context);
    this.reflection.addChild(this.bankRefl, this.wingsBackRefl, this.lodgeRefl, this.wingsFrontRefl, this.glowRefl);
  }

  layout(l: SceneLayout): void {
    const { w, h, horizon: hz, scale: s } = l;
    const waterH = h - hz;
    const ground = hz + waterH * 0.13;
    this.lodgeScale = s * (w < 520 ? 0.72 : 0.85);
    const lodgeW = LODGE_SIZE.w * this.lodgeScale;
    const lodgeX = Math.max(6 * s, w * 0.17 - lodgeW * 0.45);

    // Bank mound from the left edge out past the lodge.
    const bankRight = lodgeX + lodgeW * 0.82;
    const g = this.bank.clear();
    g.moveTo(-10, hz - 2 * s)
      .lineTo(lodgeX * 0.4, hz - 6 * s)
      .quadraticCurveTo(lodgeX + lodgeW * 0.3, ground - 10 * s, bankRight - 18 * s, ground - 2 * s)
      .quadraticCurveTo(bankRight + 10 * s, ground + 2 * s, bankRight - 6 * s, ground + 7 * s)
      .quadraticCurveTo(lodgeX, ground + 12 * s, -10, ground + 16 * s)
      .closePath()
      .fill(palette.sageDark);
    // Lighter grass top
    g.moveTo(-10, hz - 2 * s)
      .lineTo(lodgeX * 0.4, hz - 6 * s)
      .quadraticCurveTo(lodgeX + lodgeW * 0.3, ground - 10 * s, bankRight - 18 * s, ground - 2 * s)
      .quadraticCurveTo(lodgeX + lodgeW * 0.3, ground - 4 * s, -10, ground + 2 * s)
      .closePath()
      .fill({ color: palette.sage, alpha: 0.7 });
    // Mud edge
    g.moveTo(bankRight - 6 * s, ground + 7 * s)
      .quadraticCurveTo(lodgeX, ground + 12 * s, -10, ground + 16 * s)
      .stroke({ width: 2.5 * s, color: palette.cattailDark, alpha: 0.8 });
    // Grass tufts
    const rnd = seededRandom(12);
    for (let i = 0; i < 40; i++) {
      const x = rnd() * bankRight;
      const y = hz + (ground - hz) * (0.2 + rnd() * 0.9);
      const len = (3 + rnd() * 5) * s;
      g.moveTo(x, y).lineTo(x + (rnd() - 0.5) * 3 * s, y - len)
        .stroke({ width: 1 * s, color: rnd() > 0.5 ? palette.reedDry : palette.moss });
    }

    this.lodgeX = lodgeX;
    this.ground = ground;
    this.lodge.position.set(lodgeX, ground);
    this.lodge.scale.set(this.lodgeScale);
    this.glow.position.copyFrom(this.lodge.position);
    this.glow.scale.copyFrom(this.lodge.scale);

    // Mirror around the ground line on the water.
    this.lodgeRefl.position.set(lodgeX, ground + 10 * s);
    this.lodgeRefl.scale.set(this.lodgeScale, -this.lodgeScale * 0.8);
    this.glowRefl.position.copyFrom(this.lodgeRefl.position);
    this.glowRefl.scale.copyFrom(this.lodgeRefl.scale);
    // Wings use the lodge painting's units: origin at its top-left.
    const top = ground - LODGE_SIZE.ground * this.lodgeScale;
    for (const wg of [this.wingsBack, this.wingsFront]) {
      wg.position.set(lodgeX, top);
      wg.scale.set(this.lodgeScale);
    }
    for (const wg of [this.wingsBackRefl, this.wingsFrontRefl]) {
      wg.position.set(lodgeX, ground + 10 * s + LODGE_SIZE.ground * this.lodgeScale * 0.8);
      wg.scale.set(this.lodgeScale, -this.lodgeScale * 0.8);
    }
    this.bankRefl.scale.y = -0.6;
    this.bankRefl.y = (ground + 14 * s) * 1.6;

    this.anchors = l.anchors;
    this.placeChimney();
    l.anchors.lodge = { x: lodgeX + lodgeW / 2, y: ground };
    l.anchors.porch = { x: lodgeX + 30 * this.lodgeScale, y: ground + 3 * this.lodgeScale };
    l.anchors.woodpile = { x: lodgeX + 196 * this.lodgeScale, y: ground - 8 * this.lodgeScale };
    l.anchors.lodgeScale = this.lodgeScale;
  }

  private anchors: SceneLayout['anchors'] | null = null;

  private placeChimney(): void {
    if (!this.anchors) return;
    const top = lodgeAnchors(this.level).chimneyTop;
    this.anchors.chimney = {
      x: this.lodgeX + top.x * this.lodgeScale,
      y: this.ground + (top.y - LODGE_SIZE.ground) * this.lodgeScale,
    };
  }

  /** Draw the lodge's wings (only when a level changes). */
  setWings(wings: Partial<Record<WingId, number>>): void {
    const key = (['eastWing', 'mapLibrary', 'longPorch', 'kennelHouse'] as const).map((w) => tierOf(wings[w] ?? 0)).join('');
    if (key === this.wingsKey) return;
    this.wingsKey = key;
    drawWingsBack(this.wingsBack, wings);
    drawWingsFront(this.wingsFront, wings);
  }

  /** Swap the lodge art when it's rebuilt. */
  setLevel(level: number): void {
    if (level === this.level) return;
    this.level = level;
    this.lodge.texture = this.lodgeRefl.texture = this.tex.get(`lodge.${level}`);
    this.glow.texture = this.glowRefl.texture = this.tex.get(`lodgeGlow.${level}`);
    this.placeChimney();
  }

  update(f: FrameContext): void {
    const { sky, time } = f;
    this.lit.tint = sky.light;
    this.lodge.tint = this.lodgeTint;
    this.wingsBack.tint = this.wingsFront.tint = this.lodgeTint;
    // Lamps come on as the light fades; a gentle flicker.
    const flicker = 0.92 + 0.08 * Math.sin(time * 7.3) * Math.sin(time * 3.1 + 1);
    this.glow.alpha = clamp(sky.darkness * 1.3 + 0.08, 0, 1) * flicker;
    const reflTint = lerpColor(shadeColor(sky.light, 0.55), sky.waterTop, 0.45);
    this.lodgeRefl.tint = reflTint;
    this.lodgeRefl.alpha = 0.38;
    this.wingsBackRefl.tint = this.wingsFrontRefl.tint = reflTint;
    this.wingsBackRefl.alpha = this.wingsFrontRefl.alpha = 0.38;
    this.glowRefl.alpha = this.glow.alpha * 0.45;
    this.bankRefl.tint = reflTint;
    this.bankRefl.alpha = 0.35;
  }
}
