// Chuột Máy (thân, chân rời chạy nước rút) và Xe Ủi (ảnh trọn, rung máy, xả khói). Bọ Gỉ ở bogi.ts.
// Phase 2: Ruồi Quét (thân và bốn cánh đập), Sâu Muối, Máy Hàn, boss Máy Gặt Muối.
// Ảnh trước nhìn chếch xuống phải, ảnh sau nhìn chếch lên phải.

import { Container, Sprite } from 'pixi.js';
import type { ActorArt } from '../types';
import { atlas } from './atlas';
import { Bits, glowAt, smoke, sparks } from './fx';

interface Side { box: Container; body: Container; eye: Sprite; white: Sprite; tinted: Sprite[]; legs: { s: Sprite; x: number; y: number; ph: number }[] }

abstract class Robot implements ActorArt {
  readonly root = new Container();
  facing = 1;
  moving = false;
  protected flip = new Container();
  protected sides: Record<'F' | 'B', Side>;
  protected cur: 'F' | 'B' = 'F';
  protected t = Math.random() * 6;
  protected pre = '';
  protected hitT = 0; protected atkT = 0;
  private lx = NaN; private ly = NaN; private dir = 0;

  constructor(protected sheet: string, shadowW: number, private halfEye = false, pre = '') {
    this.pre = pre;
    const sh = atlas('fx').sprite('bong', false, this.root); sh.scale.set(shadowW / 42, shadowW / 42 * 0.46); sh.alpha = 0.75;
    this.root.addChild(this.flip);
    this.sides = { F: this.make('F'), B: this.make('B') };
    this.sides.B.box.visible = false;
  }
  private make(h: 'F' | 'B'): Side {
    const a = atlas(this.sheet), box = new Container(), body = new Container(), legs: Side['legs'] = [], tinted: Sprite[] = [];
    const joints = ((a.meta[h] ?? []) as any[]).filter(j => j.n) as { n: string; x: number; y: number }[];
    const leg = (j: { n: string; x: number; y: number }, i: number) => { const s = a.sprite(`${h}.${j.n}`, false, box); s.position.set(j.x, j.y); legs.push({ s, x: j.x, y: j.y, ph: i * Math.PI * 0.8 }); tinted.push(s); };
    joints.filter(j => j.n.startsWith('xa')).forEach((j, i) => leg(j, i + 1));
    box.addChild(body);
    tinted.push(a.sprite(`${this.pre}${h}.than`, false, body));
    const white = a.sprite(`${this.pre}${h}.than`, false, body); white.blendMode = 'add'; white.visible = false;
    const eye = a.sprite(`${this.pre}${h}.than.den`, this.halfEye, body); eye.blendMode = 'add';
    joints.filter(j => j.n.startsWith('gan')).forEach((j, i) => leg(j, i));
    this.flip.addChild(box);
    return { box, body, eye, white, tinted, legs };
  }
  attack() { this.atkT = 0.3; }
  hit() { this.hitT = 0.07; }
  setCold(on: boolean) { for (const s of Object.values(this.sides)) for (const p of s.tinted) p.tint = on ? 0x9fd8ff : 0xffffff; }
  get flipX(): 1 | -1 { return this.flip.scale.x < 0 ? -1 : 1; }
  protected abstract animate(s: Side, dt: number): void;

  update(dt: number) {
    const x = this.root.x, y = this.root.y, dx = x - this.lx, dy = y - this.ly, d = Math.hypot(dx, dy);
    if (dt > 0 && d < 30 && d > 0.02) {
      const up = dy < -Math.abs(dx) * 0.2;
      if (up !== (this.cur === 'B')) { this.cur = up ? 'B' : 'F'; this.sides.F.box.visible = !up; this.sides.B.box.visible = up; }
      if (Math.abs(dx) > Math.abs(dy) * 0.25) this.dir = Math.sign(dx);
    }
    this.lx = x; this.ly = y;
    this.flip.scale.x = this.moving && this.dir ? this.dir : this.facing;
    this.t += dt; this.atkT = Math.max(0, this.atkT - dt); this.hitT = Math.max(0, this.hitT - dt);
    const s = this.sides[this.cur];
    this.animate(s, dt);
    s.eye.alpha = 0.55 + 0.3 * Math.sin(this.t * 5);
    s.white.visible = this.hitT > 0; s.white.alpha = 0.6;
  }
}

export class SpriteChuotMay extends Robot {
  constructor() { super('chuotmay', 40); }
  protected animate(s: Side) {
    const w = this.moving ? 1 : 0, p = this.t * 19, lunge = Math.sin(this.atkT / 0.3 * Math.PI) * 6;
    for (const l of s.legs) { const q = p + l.ph; l.s.rotation = Math.sin(q) * 0.42 * w; l.s.position.set(l.x + lunge * 0.5, l.y - Math.max(0, Math.cos(q)) * 1.4 * w); }
    s.body.position.set(lunge, (Math.abs(Math.sin(p)) * -1.1 + 0.4) * w + Math.sin(this.t * 3) * 0.25 * (1 - w));
    s.body.rotation = Math.sin(p) * 0.03 * w;
  }
}

export class SpriteXeUi extends Robot {
  private bits = new Bits(); private smokeT = 0;
  constructor() { super('xeui', 58); this.root.addChild(this.bits.normal); }
  protected animate(s: Side, dt: number) {
    const w = this.moving ? 1 : 0.4;
    s.body.position.set(Math.sin(this.atkT / 0.3 * Math.PI) * 5, Math.sin(this.t * 38) * 0.28 * w + Math.sin(this.t * 6) * 0.3 * w);
    s.body.rotation = Math.sin(this.t * 6 + 1) * 0.008 * w;
    this.smokeT -= dt;
    if (this.smokeT <= 0 && dt > 0) {
      this.smokeT = this.moving ? 0.22 : 0.4;
      const o = atlas('xeui').meta[this.cur] as [number, number][], [x, y] = o[Math.floor(Math.random() * o.length)];
      smoke(this.bits, x * this.flipX, y, { size: 5, spread: 1, up: 22 });
    }
    this.bits.update(dt);
  }
}

/** Cách đi của địch ảnh trọn: lạch bạch, nhún, bay, trườn, lăn xích, bò ngang. */
type Gait = 'lach' | 'nhun' | 'bay' | 'truon' | 'xich' | 'cua' | 'nang';
export class SpriteBeast extends Robot {
  protected bits = new Bits(); protected leapT = 0; private cd = 0;
  constructor(sheet: string, private id: string, shadowW: number, private gait: Gait, private glow = 0xc8ff4a) { super(sheet, shadowW, true, `${id}.`); this.root.addChild(this.bits.normal, this.bits.add); }
  leap() { this.leapT = 0.45; }
  protected animate(s: Side, dt: number) {
    const w = this.moving ? 1 : 0.25, t = this.t, b = s.body, lunge = Math.sin(this.atkT / 0.3 * Math.PI) * 6;
    b.scale.set(1); b.rotation = 0; let x = lunge, y = 0;
    if (this.gait === 'lach') { const p = t * 9; y = -Math.abs(Math.sin(p)) * 2.4 * w; b.rotation = Math.sin(p) * 0.09 * w; b.scale.set(1 - 0.03 * Math.cos(p * 2) * w, 1 + 0.04 * Math.cos(p * 2) * w); }
    else if (this.gait === 'nhun') { const p = t * 11, u = Math.abs(Math.sin(p)); y = -u * 3.4 * w; b.scale.set(1 + 0.07 * (1 - u) * w, 1 - 0.09 * (1 - u) * w); b.rotation = Math.sin(p * 2) * 0.035 * w; }
    else if (this.gait === 'bay') { const f = Math.sin(t * (this.id === 'doiquang' ? 17 : 4)); y = -32 + Math.sin(t * 3.2) * 2.4; if (this.id === 'doiquang') { b.scale.set(1 - 0.16 * Math.max(0, f), 1 + 0.22 * f); y -= f * 2; } else b.rotation = Math.sin(t * 2.6) * 0.07; }
    else if (this.gait === 'truon') { const u = Math.sin(t * 7); b.scale.set(1 + 0.08 * u * w, 1 - 0.07 * u * w); b.rotation = Math.sin(t * 7 + 1.2) * 0.05 * w; }
    else if (this.gait === 'xich') { y = Math.sin(t * 34) * 0.3 * w; b.rotation = Math.sin(t * 6) * 0.01 * w; }
    else if (this.gait === 'cua') { const p = t * 12; y = -Math.abs(Math.sin(p)) * 1.2 * w; b.rotation = Math.sin(p) * 0.045 * w; x += Math.sin(p * 0.5) * 1.2 * w; }
    else { const p = t * 2.6; y = -Math.abs(Math.sin(p)) * 1.6 * w; b.rotation = Math.sin(p) * 0.022 * w; b.scale.set(1 + 0.012 * Math.sin(t * 2), 1 - 0.016 * Math.sin(t * 2)); }
    if (this.leapT > 0) { this.leapT -= dt; y -= Math.sin(Math.max(0, this.leapT) / 0.45 * Math.PI) * 34; }
    b.position.set(x, y);
    this.cd -= dt;
    if (this.cd <= 0 && dt > 0 && this.glow && this.gait !== 'xich') { this.cd = 0.5 + Math.random() * 0.8; if (this.glow === 0xc8ff4a) this.bits.put('fx', 'quang', (Math.random() - 0.5) * 24, y - 10 - Math.random() * 14, true, { life: 0.9, vy: -10, from: 0.05, to: 0.02, tint: this.glow, alpha: 0.7 }); }
    this.bits.update(dt);
  }
}
/** Cua Xác Tàu: K = chui ra khỏi vỏ, vỏ tàu nằm lại sau lưng. */
export class SpriteCuaXac extends SpriteBeast {
  private k: Sprite; private vo: Sprite; private open = 0;
  constructor() {
    super('cuaxac', 'cuaxac', 118, 'nang', 0);
    const a = atlas('cuaxac'); this.k = a.sprite('cuaxac.K.than', false, this.flip); this.vo = new Sprite(); a.set(this.vo, 'cuaxac.V.than'); this.flip.addChildAt(this.vo, 0);
    this.k.visible = this.vo.visible = false;
  }
  setBoss(_wind: number, open: boolean) { this.open = open ? 1 : 0; }
  protected animate(s: Side, dt: number) {
    super.animate(s, dt);
    const on = this.open > 0; s.body.visible = !on; this.k.visible = this.vo.visible = on;
    if (on) { this.vo.position.set(-34, -6); this.k.position.set(16, Math.sin(this.t * 13) * 0.8); this.k.tint = this.hitT > 0 ? 0xffd0a0 : 0xffffff; if (Math.random() < dt * 6) smoke(this.bits, 16 * this.flipX, -44, { size: 8, spread: 8, up: 22 }); }
  }
}

/** Tổng Quản: S = giáp đủ (giai đoạn 1), F = vỡ giáp, có khiên (2), D = nhiễm Dị Thể (3). */
export class SpriteTongQuan extends SpriteBeast {
  private alt: Record<number, Sprite> = {}; private phase = 0; private halo: Sprite;
  constructor() {
    super('tongquan', 'tongquan', 168, 'nang', 0);
    this.halo = atlas('fx').sprite('quang', false, this.root); this.root.setChildIndex(this.halo, 1); this.halo.blendMode = 'add'; this.halo.y = -88; this.halo.scale.set(2.1); // tách thân tối khỏi nền tối
    const a = atlas('tongquan'); for (const [i, h] of [[0, 'S'], [2, 'D']] as const) { const s = this.alt[i] = a.sprite(`tongquan.${h}.than`, false, this.flip); s.visible = false; }
  }
  setPhase(p: number) { this.phase = p; }
  protected animate(s: Side, dt: number) {
    super.animate(s, dt);
    const on = this.cur === 'F' ? this.alt[this.phase] : undefined;
    for (const q of Object.values(this.alt)) q.visible = q === on;
    s.body.visible = !on;
    this.halo.tint = [0xff5a30, 0x59b8ff, 0xa8e040][this.phase]; this.halo.alpha = 0.5 + 0.1 * Math.sin(this.t * 3);
    if (on) { on.scale.copyFrom(s.body.scale); on.scale.set(on.scale.x / atlas('tongquan').meta.px, on.scale.y / atlas('tongquan').meta.px); on.position.copyFrom(s.body.position); on.rotation = s.body.rotation; on.tint = this.hitT > 0 ? 0xffd0a0 : 0xffffff; }
    if (this.phase && Math.random() < dt * (this.phase * 5)) smoke(this.bits, (Math.random() - 0.5) * 40, -60 - Math.random() * 30, { size: 9, spread: 6, up: 22 });
    if (this.phase === 2 && Math.random() < dt * 8) this.bits.put('fx', 'quang', (Math.random() - 0.5) * 70, -30 - Math.random() * 60, true, { life: 1, vy: -16, from: 0.08, to: 0.02, tint: 0xc8ff4a, alpha: 0.8 });
  }
}

/** Độ cao bay so với đất. */
const FLY = 32;
export class SpriteRuoiQuet extends Robot {
  private wings: Record<'F' | 'B', { s: Sprite; a: number; ph: number }[]>;
  constructor() {
    super('ruoiquet', 30);
    const a = atlas('ruoiquet');
    const make = (h: 'F' | 'B') => (a.meta[h] as [number, number, number][]).map(([x, y, g], i) => {
      const s = new Sprite(); a.set(s, 'canh'); s.position.set(x, y);
      this.sides[h].box.addChildAt(s, 0); // cánh nằm dưới thân
      this.sides[h].tinted.push(s);
      return { s, a: g * Math.PI / 180, ph: i % 2 ? 0 : Math.PI };
    });
    this.wings = { F: make('F'), B: make('B') };
  }
  protected animate(s: Side) {
    const y = -FLY + Math.sin(this.t * 3.2) * 2.4;
    s.box.position.set(0, y); s.box.rotation = Math.sin(this.t * 2.3) * 0.06;
    for (const w of this.wings[this.cur]) { const f = Math.sin(this.t * 62 + w.ph); w.s.rotation = w.a + f * 0.2; w.s.alpha = 0.75 + 0.25 * f; }
  }
}

export class SpriteSauMuoi extends Robot {
  constructor() { super('saumuoi', 36, true); }
  protected animate(s: Side) {
    // trườn: co rồi duỗi dọc thân
    const w = this.moving ? 1 : 0.3, u = Math.sin(this.t * 6);
    s.body.scale.set(1 + 0.07 * u * w, 1 - 0.08 * u * w);
    s.body.position.set(Math.sin(this.atkT / 0.3 * Math.PI) * 6, 0);
    s.body.rotation = Math.sin(this.t * 6 + 1.2) * 0.035 * w;
  }
}

export class SpriteMayHan extends Robot {
  private bits = new Bits(); private zap = 0;
  constructor() { super('mayhan', 44, true); this.root.addChild(this.bits.normal, this.bits.add); }
  protected animate(s: Side, dt: number) {
    const w = this.moving ? 1 : 0.4;
    s.body.position.set(Math.sin(this.atkT / 0.3 * Math.PI) * 4, Math.sin(this.t * 34) * 0.25 * w);
    this.zap -= dt;
    if (this.zap <= 0 && dt > 0) {
      this.zap = 0.25 + Math.random() * 0.9;
      const [x, y] = (atlas('mayhan').meta[this.cur] as [number, number][])[0];
      glowAt(this.bits, x * this.flipX, y, 8, 0.12, 0x9fd8ff, 0.9); sparks(this.bits, x * this.flipX, y, 3, 70, 0xffe0a0);
    }
    this.bits.update(dt);
  }
}

export class SpriteMayGat extends Robot {
  private bits = new Bits(); private smokeT = 0; private wind = 0; private jam = false; private k: Sprite;
  constructor() {
    super('maygat', 104, true);
    this.k = atlas('maygat').sprite('K.than', false, this.sides.F.body); this.k.visible = false;
    this.sides.F.tinted.push(this.k);
    this.root.addChild(this.bits.normal, this.bits.add);
  }
  setBoss(windup: number, jammed: boolean) { this.wind = windup; this.jam = jammed; }
  protected animate(s: Side, dt: number) {
    const w = this.jam ? 0 : this.moving ? 1 : 0.4, F = this.cur === 'F', shake = this.wind * 1.6;
    this.k.visible = this.jam; s.eye.visible = !this.jam;
    if (F) s.body.children[0].visible = !this.jam;
    s.body.position.set(Math.sin(this.t * 71) * shake, Math.sin(this.t * 30) * 0.4 * w + Math.sin(this.t * 83) * shake * 0.5);
    this.smokeT -= dt;
    if (this.smokeT <= 0 && dt > 0) {
      this.smokeT = this.jam ? 0.07 : this.wind > 0 ? 0.05 : 0.2;
      const [x, y] = (atlas('maygat').meta[F && this.jam ? 'K' : this.cur] as [number, number][])[0];
      if (this.jam || this.wind > 0) { sparks(this.bits, x * this.flipX + (Math.random() - 0.5) * 24, y, 2, 120); if (this.wind > 0) glowAt(this.bits, x * this.flipX, y, 20 + this.wind * 26, 0.12, 0xff3420, 0.6); }
      smoke(this.bits, (F ? 14 : -34) * this.flipX, -62, { size: this.jam ? 13 : 9, spread: 3, up: 24 });
    }
    this.bits.update(dt);
  }
}
