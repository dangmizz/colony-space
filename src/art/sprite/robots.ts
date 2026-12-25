// Chuột Máy (thân, chân rời chạy nước rút) và Xe Ủi (ảnh trọn, rung máy, xả khói). Bọ Gỉ ở bogi.ts.
// Ảnh trước nhìn chếch xuống phải, ảnh sau nhìn chếch lên phải.

import { Container, Sprite } from 'pixi.js';
import type { ActorArt } from '../types';
import { atlas } from './atlas';
import { Bits, smoke } from './fx';

interface Side { box: Container; body: Container; eye: Sprite; white: Sprite; tinted: Sprite[]; legs: { s: Sprite; x: number; y: number; ph: number }[] }

abstract class Robot implements ActorArt {
  readonly root = new Container();
  facing = 1;
  moving = false;
  protected flip = new Container();
  protected sides: Record<'F' | 'B', Side>;
  protected cur: 'F' | 'B' = 'F';
  protected t = Math.random() * 6;
  protected hitT = 0; protected atkT = 0;
  private lx = NaN; private ly = NaN; private dir = 0;

  constructor(protected sheet: string, shadowW: number) {
    const sh = atlas('fx').sprite('bong', false, this.root); sh.scale.set(shadowW / 42, shadowW / 42 * 0.46); sh.alpha = 0.75;
    this.root.addChild(this.flip);
    this.sides = { F: this.make('F'), B: this.make('B') };
    this.sides.B.box.visible = false;
  }
  private make(h: 'F' | 'B'): Side {
    const a = atlas(this.sheet), box = new Container(), body = new Container(), legs: Side['legs'] = [], tinted: Sprite[] = [];
    const joints = (a.meta[h] as any[]).filter(j => j.n) as { n: string; x: number; y: number }[];
    const leg = (j: { n: string; x: number; y: number }, i: number) => { const s = a.sprite(`${h}.${j.n}`, false, box); s.position.set(j.x, j.y); legs.push({ s, x: j.x, y: j.y, ph: i * Math.PI * 0.8 }); tinted.push(s); };
    joints.filter(j => j.n.startsWith('xa')).forEach((j, i) => leg(j, i + 1));
    box.addChild(body);
    tinted.push(a.sprite(`${h}.than`, false, body));
    const white = a.sprite(`${h}.than`, false, body); white.blendMode = 'add'; white.visible = false;
    const eye = a.sprite(`${h}.than.den`, false, body); eye.blendMode = 'add';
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
