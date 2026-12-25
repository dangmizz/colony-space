// Bọ Gỉ bằng ảnh: thân và từng chân rời, bước so le. Tự chọn ảnh trước/sau theo hướng đang đi.

import { Container, Sprite } from 'pixi.js';
import type { ActorArt } from '../types';
import { atlas } from './atlas';

interface Leg { s: Sprite; phase: number }
interface Side { box: Container; body: Container; legs: Leg[]; eye: Sprite; white: Sprite; tinted: Sprite[] }

export class SpriteBoGi implements ActorArt {
  readonly root = new Container();
  facing = 1;
  moving = false;
  private flip = new Container();
  private sides: Record<'F' | 'B', Side>;
  private cur: 'F' | 'B' = 'F';
  private t = Math.random() * 6;
  private hitT = 0; private atkT = 0; private lx = NaN; private ly = NaN; private dir = 0;

  constructor(shadow = true) {
    const fx = atlas('fx');
    if (shadow) { const sh = fx.sprite('bong', false, this.root); sh.scale.set(1.05 / 3 * 0.95, 0.48 / 3 * 0.95); sh.position.set(1, 0); sh.alpha = 0.75; }
    this.root.addChild(this.flip);
    this.sides = { F: this.make('F'), B: this.make('B') };
    this.sides.B.box.visible = false;
  }
  private make(k: 'F' | 'B'): Side {
    const a = atlas('bogi'), box = new Container(), body = new Container(), legs: Leg[] = [], tinted: Sprite[] = [];
    const names = a.meta[k] as string[];
    const leg = (n: string, i: number) => { const s = a.sprite(`${k}.${n}`, false, box); legs.push({ s, phase: i % 2 ? Math.PI : 0 }); tinted.push(s); };
    names.filter(n => n.startsWith('xa')).forEach((n, i) => leg(n, i + 1));
    box.addChild(body);
    tinted.push(a.sprite(`${k}.than`, false, body));
    const white = a.sprite(`${k}.trang`, true, body); white.alpha = 0;
    const eye = a.sprite(`${k}.than.den`, false, body); eye.blendMode = 'add';
    names.filter(n => n.startsWith('gan')).forEach((n, i) => leg(n, i));
    this.flip.addChild(box);
    return { box, body, legs, eye, white, tinted };
  }
  attack() { this.atkT = 0.3; }
  hit() { this.hitT = 0.06; }
  setCold(on: boolean) { for (const s of Object.values(this.sides)) for (const p of s.tinted) p.tint = on ? 0x9fd8ff : 0xffffff; }
  /** 1 hoặc -1: chiều ảnh đang vẽ, để mảnh vỡ bay đúng phía. */
  get flipX(): 1 | -1 { return this.flip.scale.x < 0 ? -1 : 1; }

  update(dt: number) {
    const x = this.root.x, y = this.root.y, dx = x - this.lx, dy = y - this.ly;
    // Ảnh trước nhìn chếch xuống phải; ảnh sau là đuôi máy, tức đang đi chếch lên trái.
    if (dt > 0 && Math.hypot(dx, dy) < 30 && Math.hypot(dx, dy) > 0.02) {
      const up = dy < -Math.abs(dx) * 0.5;
      if (up !== (this.cur === 'B')) { this.cur = up ? 'B' : 'F'; this.sides.F.box.visible = !up; this.sides.B.box.visible = up; }
      if (Math.abs(dx) > Math.abs(dy) * 0.25) this.dir = Math.sign(dx);
    } else if (!this.dir) this.dir = this.facing;
    this.lx = x; this.ly = y;
    const d = this.moving && this.dir ? this.dir : this.facing;
    this.flip.scale.x = this.cur === 'B' ? -d : d;

    const s = this.sides[this.cur];
    this.t += dt * (this.moving ? 13 : 2);
    this.atkT = Math.max(0, this.atkT - dt); this.hitT = Math.max(0, this.hitT - dt);
    const w = this.moving ? 1 : 0;
    for (const l of s.legs) { const p = this.t + l.phase; l.s.x = Math.cos(p) * 1.7 * w; l.s.y = -Math.max(0, Math.sin(p)) * 2.4 * w; }
    s.body.y = Math.sin(this.t * 2) * 0.55 * w + Math.sin(this.t) * 0.3 * (1 - w);
    s.body.x = Math.sin(this.atkT / 0.3 * Math.PI) * 4;
    s.eye.alpha = 0.55 + 0.3 * Math.sin(this.t * 0.5);
    s.white.alpha = this.hitT > 0 ? 0.4 : 0;
  }
}
