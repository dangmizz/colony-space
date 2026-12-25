// Lính đổ bộ dựng từ mảnh rời có khớp: chân, thân, đầu, tay trước (vũ khí), tay sau.
// Dùng chung cho An (khiên), Vy (súng laser dài), lính Barrack và lính Thả Dù (súng ngắn).

import { Container, Graphics } from 'pixi.js';
import { ink, P } from './palette';
import { HitCold, iceCrust } from './parts';
import type { ActorArt } from './types';

export interface TrooperStyle {
  weapon: 'shield' | 'longrifle' | 'rifle';
  attackStyle: 'bash' | 'shoot';
  /** Chỏm cam trên mũ (An) hoặc dây cáp đuôi (Vy). */
  crest: 'ridge' | 'cable' | 'stripe';
  backpack: 'pack' | 'chute' | 'none';
  /** Màu kính phụ (ống ngắm một mắt), không có thì bỏ. */
  monocle?: number;
  scale?: number;
  attackDuration?: number;
}

export class TrooperArt implements ActorArt {
  readonly root = new Container();
  private flip = new Container();
  private body = new Container();
  private legL = new Container();
  private legR = new Container();
  private torso = new Container();
  private head = new Container();
  private frontArm = new Container();
  private backArm = new Container();
  private glow = new Graphics();
  private muzzle = new Graphics();
  private crestC = new Container();
  private ice: Graphics;
  private fx: HitCold;
  private t = Math.random() * 10;
  private attackT = 0;
  private muzzleT = 0;
  private dur: number;
  facing = 1;
  moving = false;

  constructor(private st: TrooperStyle) {
    this.dur = st.attackDuration ?? 0.35;
    const shadow = new Graphics();
    shadow.ellipse(0, 1, 13, 4.5).fill({ color: P.ink, alpha: 0.28 });
    this.root.addChild(this.flip);
    this.flip.addChild(shadow, this.body);
    this.flip.scale.set(st.scale ?? 1);
    this.fx = new HitCold([this.body]);

    // chân
    for (const [leg, x, shade] of [[this.legL, -3.5, true], [this.legR, 3.5, false]] as const) {
      const g = new Graphics();
      g.roundRect(-3, 0, 6, 8, 2.5).fill(shade ? P.armorLo : P.armorShade).stroke(ink(2));
      g.roundRect(-3.5, 6, 8, 4.5, 2).fill(P.steel).stroke(ink(2));
      leg.addChild(g);
      leg.position.set(x, -10);
    }

    // tay sau
    const ba = new Graphics();
    ba.roundRect(-2.5, 0, 5, 9, 2.5).fill(P.armorLo).stroke(ink(2));
    this.backArm.addChild(ba);
    this.backArm.position.set(-6, -20);

    // thân
    const tg = new Graphics();
    if (st.backpack === 'pack') { tg.roundRect(-12, -12, 7, 12, 3).fill(P.steelHi).stroke(ink(2)); tg.rect(-12, -8, 7, 2.5).fill(P.accent); }
    if (st.backpack === 'chute') { tg.roundRect(-13, -14, 8, 13, 3).fill(P.accent).stroke(ink(2)); tg.rect(-13, -9, 8, 2).fill(P.accentLo); }
    tg.roundRect(-8, -13, 16, 15, 6).fill(P.armor).stroke(ink(2.5));
    tg.roundRect(-8, -4, 16, 6, 3).fill(P.armorShade).stroke(ink(1.8));
    tg.roundRect(-6, -10, 12, 3.5, 1.5).fill(P.accent).stroke(ink(1.4));
    tg.circle(2.5, -1, 2.2).fill(P.energy).stroke(ink(1.4));
    tg.rect(-8, 0.5, 16, 2.5).fill(P.steel);
    this.glow.circle(2.5, -1, 4).fill({ color: P.energy, alpha: 0.5 });
    this.torso.addChild(tg, this.glow);
    this.torso.position.set(0, -10);
    this.fx.track(this.torso, tg);

    // đầu
    const hg = new Graphics();
    if (st.crest === 'ridge') {
      hg.moveTo(-5, -9).lineTo(-8, -15).stroke(ink(1.6));
      hg.circle(-8, -15.5, 1.6).fill(P.accent).stroke(ink(1.2));
    }
    hg.circle(0, 0, 9).fill(P.armor).stroke(ink(2.5));
    hg.arc(0, 0, 9, Math.PI * 0.15, Math.PI * 0.85).stroke({ width: 3, color: P.armorShade });
    hg.circle(0, 0, 9).stroke(ink(2.5));
    if (st.crest === 'ridge') hg.roundRect(-2.5, -11, 5, 9, 2.5).fill(P.accent).stroke(ink(1.8));
    if (st.crest === 'stripe') hg.roundRect(-8, -5.5, 6, 3, 1.5).fill(P.accent);
    hg.roundRect(0, -3.5, 10, 6.5, 3).fill(P.visor).stroke(ink(2));
    hg.roundRect(2.5, -2.2, 4.5, 1.8, 0.9).fill(P.visorHi);
    hg.circle(-4, -3, 1.7).fill(0xffffff);
    if (st.monocle !== undefined) {
      hg.circle(7, -6, 3).fill(st.monocle).stroke(ink(1.6));
      hg.circle(6.2, -6.8, 1).fill(0xffffff);
      hg.moveTo(3, -8).lineTo(-6, -8).stroke(ink(1.6));
    }
    this.head.addChild(this.crestC, hg);
    this.head.position.set(0, -27);
    this.fx.track(this.head, hg);

    // tay trước + vũ khí
    const fg = new Graphics();
    if (st.weapon === 'shield') {
      fg.roundRect(-2.5, 0, 5, 7, 2.5).fill(P.armorShade).stroke(ink(2));
      fg.poly([4, -6, 11, -8, 13, 0, 11, 12, 4, 10]).fill(P.armor).stroke(ink(2.5));
      fg.poly([6, -3.5, 10, -4.8, 11, 0.5, 9.6, 8, 6, 7]).fill({ color: P.energy, alpha: 0.9 }).stroke(ink(1.4));
      fg.rect(6.6, 0.5, 3.6, 2.5).fill(P.accent);
      this.frontArm.position.set(5, -21);
    } else {
      const long = st.weapon === 'longrifle';
      const L = long ? 22 : 13;
      fg.roundRect(-2.5, 0, 5, 7, 2.5).fill(P.armorShade).stroke(ink(2));
      fg.roundRect(-3, 4, L, 4, 1.5).fill(P.steel).stroke(ink(1.8));
      fg.roundRect(-5, 3.5, 5, 5, 1.5).fill(P.steelHi).stroke(ink(1.4));
      if (long) {
        fg.roundRect(4, 1.5, 7, 2.5, 1).fill(P.steelLo).stroke(ink(1.2)); // ống ngắm
        fg.roundRect(L - 7, 4.6, 5, 2.8, 1).fill(0xff4b4b); // pin laser đỏ
      } else fg.rect(2, 5, 4, 2).fill(P.accent);
      this.muzzle.position.set(L - 3, 6);
      this.muzzle.poly(long ? [0, -3, 7, 0, 0, 3, 2, 0] : [0, -2.5, 6, 0, 0, 2.5, 2, 0]).fill(long ? 0xffb0b0 : P.flash).stroke({ width: 1.2, color: long ? 0xff3b3b : P.tracer });
      this.muzzle.visible = false;
      this.frontArm.position.set(4, -20);
    }
    this.frontArm.addChild(fg, this.muzzle);

    this.ice = iceCrust(20, 34);
    this.body.addChild(this.backArm, this.legL, this.legR, this.torso, this.head, this.frontArm, this.ice);
  }

  attack() { this.attackT = this.dur; if (this.st.attackStyle === 'shoot') this.muzzleT = 0.07; }
  hit() { this.fx.hit(); }
  setCold(on: boolean) { this.fx.setCold(on); this.ice.visible = on; }

  update(dt: number) {
    this.t += dt;
    this.attackT = Math.max(0, this.attackT - dt);
    this.muzzleT = Math.max(0, this.muzzleT - dt);
    this.muzzle.visible = this.muzzleT > 0;
    this.flip.scale.x = (this.st.scale ?? 1) * (this.facing < 0 ? -1 : 1);
    const t = this.t;
    let bob = 0, lean = 0, legA = 0, armX = 0, armA = 0, headY = 0;
    if (this.moving) {
      const w = Math.sin(t * 11);
      legA = w * 0.55;
      bob = -Math.abs(Math.cos(t * 11)) * 1.6;
      lean = 0.08;
      armA = -w * 0.35;
    } else {
      bob = Math.sin(t * 2.4) * 0.6;
      headY = Math.sin(t * 2.4 - 0.5) * 0.4;
    }
    this.body.x = 0;
    if (this.attackT > 0) {
      const k = 1 - this.attackT / this.dur;
      if (this.st.attackStyle === 'bash') {
        // lấy đà, húc mạnh tới trước, thu về
        const push = k < 0.3 ? -k / 0.3 * 0.5 : k < 0.55 ? -0.5 + (k - 0.3) / 0.25 * 1.5 : 1 - (k - 0.55) / 0.45;
        lean += push * 0.22;
        armX = push * 6;
        this.body.x = push * 3;
      } else {
        // giật súng
        const kick = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
        armX = -kick * 3;
        armA = -kick * 0.15;
        lean -= kick * 0.05;
      }
    }
    this.body.y = bob;
    this.body.rotation = lean;
    this.legL.rotation = legA;
    this.legR.rotation = -legA;
    this.backArm.rotation = armA * (this.st.attackStyle === 'bash' ? 1 : 0.3);
    if (this.st.attackStyle === 'shoot') this.frontArm.rotation = armA;
    this.head.y = -27 + headY;
    this.frontArm.x = (this.st.weapon === 'shield' ? 5 : 4) + armX;
    this.glow.alpha = 0.55 + Math.sin(t * 5) * 0.35;
    if (this.st.crest === 'cable') {
      // dây cáp đuôi của Vy đung đưa
      const c = this.crestC.children[0] as Graphics | undefined;
      const g = c ?? this.crestC.addChild(new Graphics());
      const sw = Math.sin(t * 4) * 2 + (this.moving ? -3 : 0);
      g.clear();
      g.moveTo(-6, -4).quadraticCurveTo(-13, 0, -12 + sw, 9).stroke({ width: 4.5, color: P.ink, cap: 'round' });
      g.moveTo(-6, -4).quadraticCurveTo(-13, 0, -12 + sw, 9).stroke({ width: 2.4, color: P.accent, cap: 'round' });
    }
    this.fx.update(dt);
  }
}

export const makeAn = () => new TrooperArt({ weapon: 'shield', attackStyle: 'bash', crest: 'ridge', backpack: 'pack', attackDuration: 0.35 });
export const makeVy = () => new TrooperArt({ weapon: 'longrifle', attackStyle: 'shoot', crest: 'cable', backpack: 'none', monocle: 0xff4b4b, attackDuration: 0.3 });
export const makeSoldier = () => new TrooperArt({ weapon: 'rifle', attackStyle: 'bash', crest: 'stripe', backpack: 'pack', scale: 0.7, attackDuration: 0.3 });
export const makePara = () => new TrooperArt({ weapon: 'rifle', attackStyle: 'bash', crest: 'stripe', backpack: 'chute', scale: 0.7, attackDuration: 0.3 });
