// An, Vy và lính: mảnh rời ghép khớp (thân, hai chân, tay, súng), cử động bằng công thức.
// Mỗi mảnh có một bóng loe tối nằm dưới cùng để thành viền ngoài của cả người.

import { Container, Graphics, Sprite } from 'pixi.js';
import type { ActorArt } from '../types';
import { atlas } from './atlas';

const DEG = Math.PI / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
type Who = 'an' | 'vy' | 'bao' | 'han' | 'linh';
interface PartMeta { t: string; x: number; y: number; r?: number; nong?: [number, number] }
interface Part { m: PartMeta; s: Sprite; edge: Sprite; white: Sprite }
interface Side { box: Container; parts: Part[] }
interface Pose { r: number; x: number; y: number }

const SPEC: Record<Who, { cao: number; bash: number }> = { an: { cao: 41, bash: 0.35 }, vy: { cao: 38, bash: 0.3 }, bao: { cao: 42, bash: 0.14 }, han: { cao: 41, bash: 0.3 }, linh: { cao: 31, bash: 0.3 } };

export class SpriteTrooper implements ActorArt {
  readonly root = new Container();
  facing = 1;
  moving = false;
  private flip = new Container();
  private sides: Record<'F' | 'B', Side>;
  private cur: 'F' | 'B' = 'F';
  private clock = Math.random() * 6; private phase = 0;
  private atkT = 0; private hitT = 0; private lx = NaN; private ly = NaN;
  private aim = 0; private aimT = 0;
  private k: number;

  constructor(private who: Who) {
    this.k = SPEC[who].cao / 41;
    const sh = atlas('fx').sprite('bong', false, this.root); sh.scale.set(0.24 * this.k, 0.105 * this.k); sh.alpha = 0.8;
    this.root.addChild(new Graphics().ellipse(0, 0, 14 * this.k, 6.4 * this.k).stroke({ width: 1.1, color: 0x7fe4ff, alpha: 0.8 }), this.flip);
    this.sides = { F: this.make('F'), B: this.make('B') };
    this.sides.B.box.visible = false;
  }
  private make(h: 'F' | 'B'): Side {
    const a = atlas('nguoi'), box = new Container(), edges = new Container(), body = new Container();
    box.addChild(edges, body); this.flip.addChild(box);
    const parts = (a.meta.nguoi[this.who][h] as PartMeta[]).map(m => {
      const n = `${this.who}.${h}.${m.t}`;
      const edge = a.sprite(`${n}.vien`, true, edges), s = a.sprite(n, false, body), white = a.sprite(n, false, body);
      white.blendMode = 'add'; white.visible = false;
      return { m, s, edge, white };
    });
    return { box, parts };
  }

  get flipX(): 1 | -1 { return this.flip.scale.x < 0 ? -1 : 1; }
  attack() { this.atkT = SPEC[this.who].bash; }
  hit() { this.hitT = 0.09; }
  setCold() {}
  look(dx: number, dy: number) {
    this.facing = dx >= 0 ? 1 : -1;
    this.aim = Math.atan2(dy, Math.abs(dx) + 0.01); this.aimT = 0.6;
    this.turn(dy < -4);
  }
  private turn(up: boolean) {
    if (up === (this.cur === 'B')) return;
    this.cur = up ? 'B' : 'F'; this.sides.F.box.visible = !up; this.sides.B.box.visible = up;
  }
  muzzle() {
    const p = this.sides[this.cur].parts.find(p => p.m.nong);
    if (!p) return { x: 12 * this.flipX, y: -SPEC[this.who].cao * 0.5 };
    const r = p.s.rotation, [nx, ny] = p.m.nong!;
    return { x: (p.s.x + nx * Math.cos(r) - ny * Math.sin(r)) * this.flipX, y: p.s.y + nx * Math.sin(r) + ny * Math.cos(r) };
  }

  /** Góc (độ) và độ lệch (điểm) của một mảnh ở khung này. */
  private pose(m: PartMeta): Pose {
    const F = this.cur === 'F', w = Math.sin(this.phase), c = Math.cos(this.phase), leg = m.t.startsWith('chan'), near = m.t === 'chanG';
    const o: Pose = { r: 0, x: 0, y: 0 };
    let lean = 0, bob = 0, push = 0;
    if (this.moving && this.atkT <= 0) {
      if (leg) { const q = near ? 1 : -1; o.r = 24 * w * q; o.y = -Math.max(0, c * q) * 0.8 + w * q * (F ? -0.27 : 0.27); }
      else if (m.t === 'tayG') o.r = -17 * w;
      else if (m.t === 'tayK') o.r = 5 * w;
      else if (m.t === 'than') o.r = 1.6 * w;
      bob = -Math.abs(c) * 0.45; lean = F ? 4 : -1;
    } else {
      const h = Math.sin(this.clock * 2.4);
      bob = h * 0.11;
      if (m.t === 'tayG') o.r = 2 * h; else if (m.t === 'tayK' || m.t === 'sung') o.r = -1.2 * h;
    }
    if (this.atkT > 0) {
      const u = 1 - this.atkT / SPEC[this.who].bash, q = F ? 1 : -1;
      if (this.who === 'vy' || this.who === 'bao' || this.who === 'han') { const kick = Math.max(0, 1 - u * 2.5) * (this.who === 'bao' ? 0.55 : 1); if (m.t === 'sung') { o.x -= kick * 2.2; o.y -= (F ? 1 : -1) * kick * 1.4; } lean -= kick * 4; }
      else {
        const p = u < 0.3 ? -u / 0.3 * 0.5 : u < 0.55 ? -0.5 + (u - 0.3) / 0.25 * 1.5 : 1 - (u - 0.55) / 0.45;
        const shield = this.who === 'an';
        push = p * 1.25; lean += p * 9 * q;
        if (m.t === 'tayK') { o.r = -p * 14 * q; if (shield) { o.x += p * 2.1; o.y -= p * 0.5; } }
        if (m.t === 'tayG') o.r = p * (shield ? 26 : 62) * -q;
        if (m.t === 'chanG') o.r = p * 16 * q;
        if (m.t === 'chanX') o.r = -p * 20 * q;
      }
    }
    if (m.t === 'sung' && m.nong) {
      const base = Math.atan2(m.nong[1], m.nong[0]) / DEG + (m.r ?? 0);
      const want = this.aimT > 0 ? this.aim / DEG : base;
      o.r += clamp(want - base, -26, 26) * clamp(this.aimT * 5, 0, 1);
    }
    // nghiêng cả người quanh hông, chân đứng yên
    const k = this.k;
    let x = m.x + o.x * k, y = m.y + o.y * k;
    if (leg) x += push * 0.4 * k;
    else {
      const a = lean * DEG, hy = -SPEC[this.who].cao * 0.4, dx = x, dy = y - hy;
      x = dx * Math.cos(a) - dy * Math.sin(a) + push * k; y = hy + dx * Math.sin(a) + dy * Math.cos(a) + bob * k; o.r += lean;
    }
    return { r: o.r + (m.r ?? 0), x, y };
  }

  update(dt: number) {
    const x = this.root.x, y = this.root.y, dx = x - this.lx, dy = y - this.ly, d = Math.hypot(dx, dy);
    if (dt > 0 && d > 0.02 && d < 30) {
      this.phase += d / (17 * this.k) * Math.PI;
      if (this.moving && this.aimT <= 0) this.turn(dy < -Math.abs(dx) * 0.2);
      if (this.moving && Math.abs(dx) > Math.abs(dy) * 0.25) this.facing = Math.sign(dx);
    }
    this.lx = x; this.ly = y;
    this.clock += dt; this.atkT = Math.max(0, this.atkT - dt); this.hitT = Math.max(0, this.hitT - dt); this.aimT = Math.max(0, this.aimT - dt);
    this.flip.scale.x = this.facing;
    for (const p of this.sides[this.cur].parts) {
      const q = this.pose(p.m);
      for (const s of [p.s, p.edge, p.white]) { s.position.set(q.x, q.y); s.rotation = q.r * DEG; }
      p.white.visible = this.hitT > 0;
    }
  }
}
