// Lôi (bay), Vện (chó máy), Quang (kiếm laser), Chập (thợ máy): mỗi dáng một khung ảnh, hai hướng trước sau, lật gương ra hướng trái.

import { Container, Graphics, Sprite } from 'pixi.js';
import type { ActorArt } from '../types';
import { atlas } from './atlas';
import { Bits, dust, glowAt } from './fx';

const SPEC = { loi: { ground: 1, lift: 20, ring: 0xb07aff, atk: 0.28, mz: [17, -30] }, ven: { ground: 1.1, lift: 0, ring: 0x7fe4ff, atk: 0.34, mz: [16, -16] }, quang: { ground: 1, lift: 0, ring: 0x6dffcf, atk: 0.3, mz: [22, -26] }, chap: { ground: 1.1, lift: 0, ring: 0xc79bff, atk: 0.32, mz: [20, -26] } } as const;

export class SpriteFrames implements ActorArt {
  readonly root = new Container();
  facing = 1;
  moving = false;
  private flip = new Container(); private edge = new Sprite(); private pic = new Sprite(); private white = new Sprite(); private bits = new Bits();
  private up = false; private key = ''; private clock = Math.random() * 6; private phase = 0;
  private atkT = 0; private hitT = 0; private aimT = 0; private lx = NaN; private ly = NaN;

  constructor(private who: keyof typeof SPEC) {
    const S = SPEC[who], sh = atlas('fx').sprite('bong', false, this.root); sh.scale.set(0.3 * S.ground, 0.13 * S.ground); sh.alpha = 0.75;
    this.white.blendMode = 'add'; this.white.visible = false;
    this.flip.addChild(this.edge, this.pic, this.white);
    this.root.addChild(new Graphics().ellipse(0, 0, 15 * S.ground, 6.8 * S.ground).stroke({ width: 1.1, color: S.ring, alpha: 0.8 }), this.bits.normal, this.flip, this.bits.add);
    this.show(0);
  }
  get flipX(): 1 | -1 { return this.flip.scale.x < 0 ? -1 : 1; }
  attack() { this.atkT = SPEC[this.who].atk; }
  hit() { this.hitT = 0.09; }
  setCold() {}
  look(dx: number, dy: number) { this.facing = dx >= 0 ? 1 : -1; this.up = dy < -4; this.aimT = 0.6; }
  muzzle() { const [x, y] = SPEC[this.who].mz; return { x: x * this.flipX, y: y - SPEC[this.who].lift - (this.up ? 10 : 0) }; }
  private show(i: number) {
    const k = `${this.who}.${this.up ? 'B' : 'F'}${i}`;
    if (k === this.key) return;
    this.key = k; const a = atlas('khung');
    a.set(this.pic, k); a.set(this.white, k); a.set(this.edge, `${k}.vien`, true);
  }
  update(dt: number) {
    const x = this.root.x, y = this.root.y, dx = x - this.lx, dy = y - this.ly, d = Math.hypot(dx, dy), S = SPEC[this.who];
    if (dt > 0 && d > 0.02 && d < 30) {
      this.phase += d / 26;
      if (this.moving && this.aimT <= 0) this.up = dy < -Math.abs(dx) * 0.2;
      if (this.moving && Math.abs(dx) > Math.abs(dy) * 0.25) this.facing = Math.sign(dx);
    }
    this.lx = x; this.ly = y;
    this.clock += dt; this.atkT = Math.max(0, this.atkT - dt); this.hitT = Math.max(0, this.hitT - dt); this.aimT = Math.max(0, this.aimT - dt);
    this.flip.scale.x = this.facing;
    const run = this.moving && this.atkT <= 0;
    if (this.who === 'loi') {
      this.show(this.atkT > 0 ? 2 : run ? 1 : 0);
      this.flip.y = -S.lift + Math.sin(this.clock * 3) * 2.2;
      if (Math.random() < dt * 14) glowAt(this.bits, -8 * this.facing + (Math.random() - 0.5) * 8, this.flip.y - 14, 7, 0.22, 0xb07aff, 0.5);
    } else {
      const u = this.phase % 1;
      this.show(this.atkT > 0 ? 3 : run ? (u < 0.5 ? 1 : 2) : 0);
      this.flip.y = this.atkT > 0 ? -Math.sin(this.atkT / S.atk * Math.PI) * (this.who === 'chap' ? 1 : this.who === 'quang' ? 4 : 9) : run ? -Math.abs(Math.sin(this.phase * Math.PI * 2)) * 4 : Math.sin(this.clock * 2.6) * 0.3;
      if (run && Math.random() < dt * (this.who === 'chap' ? 1.5 : 4)) dust(this.bits, 0, 0);
    }
    this.white.visible = this.hitT > 0;
    this.bits.update(dt);
  }
}
