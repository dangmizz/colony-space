// Hạt và hiệu ứng bằng ảnh. Mọi sprite lấy từ bộ dùng lại, có trần số hạt theo mức chất lượng.

import { Container, Sprite, Texture } from 'pixi.js';
import conf from '../../data/thu1a.json';
import type { FxArt } from '../types';
import { atlas } from './atlas';

export type Quality = keyof typeof conf.quality;
export const quality = { level: 'cao' as Quality, get particles() { return conf.quality[this.level].particles; }, get amount() { return conf.quality[this.level].amount; } };

const R = (a: number, b: number) => a + Math.random() * (b - a);
const AMBER = 0xffb347, FIRE = 0xff8c32;

interface Bit {
  s: Sprite; age: number; life: number; vx: number; vy: number; grav: number; drag: number; spin: number;
  a0: number; k0: number; k1: number; fadeIn: number; ground: number; pow: number; ky: number;
}
export interface BitOpts { life: number; vx?: number; vy?: number; grav?: number; drag?: number; spin?: number; rot?: number; alpha?: number; from?: number; to?: number; tint?: number; fadeIn?: number; ground?: number; pow?: number; ky?: number }

/** Một lớp hạt: `normal` vẽ thường, `add` cộng sáng. */
export class Bits {
  readonly normal = new Container();
  readonly add = new Container();
  private live: Bit[] = [];
  private free: Sprite[] = [];
  get count() { return this.live.length; }

  /** Thêm một hạt. Quá trần thì bỏ hạt cũ nhất. from/to: hệ số phóng so với cỡ thật của khung. */
  put(sheet: string, frame: string, x: number, y: number, add: boolean, o: BitOpts) {
    if (this.live.length >= quality.particles) this.drop(0);
    const s = this.free.pop() ?? new Sprite();
    let base = 1;
    if (sheet === 'white') { s.texture = Texture.WHITE; s.anchor.set(0.5); }
    else { atlas(sheet).set(s, frame); base = s.scale.x; }
    s.position.set(x, y);
    s.rotation = o.rot ?? 0;
    s.tint = o.tint ?? 0xffffff;
    s.blendMode = add ? 'add' : 'normal';
    const b: Bit = {
      s, age: 0, life: o.life, vx: o.vx ?? 0, vy: o.vy ?? 0, grav: o.grav ?? 0, drag: o.drag ?? 0, spin: o.spin ?? 0,
      a0: o.alpha ?? 1, k0: base * (o.from ?? 1), k1: base * (o.to ?? o.from ?? 1), fadeIn: o.fadeIn ?? 0, ground: o.ground ?? Infinity, pow: o.pow ?? 1, ky: o.ky ?? 1,
    };
    this.pose(b);
    (add ? this.add : this.normal).addChild(s);
    this.live.push(b);
  }

  private pose(b: Bit) {
    const u = Math.min(1, b.age / b.life), k = b.k0 + (b.k1 - b.k0) * (1 - (1 - u) * (1 - u));
    b.s.scale.set(k, k * b.ky);
    b.s.alpha = b.a0 * Math.pow(1 - u, b.pow) * (b.fadeIn ? Math.min(1, b.age / b.fadeIn) : 1);
  }
  private drop(i: number) { const [b] = this.live.splice(i, 1); b.s.removeFromParent(); this.free.push(b.s); }

  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i];
      b.age += dt;
      if (b.age >= b.life) { this.drop(i); continue; }
      const d = Math.max(0, 1 - b.drag * dt);
      b.vx *= d; b.vy = b.vy * d + b.grav * dt;
      b.s.x += b.vx * dt; b.s.y += b.vy * dt; b.s.rotation += b.spin * dt;
      if (b.s.y > b.ground && b.vy > 0) { b.s.y = b.ground; b.vy *= -0.35; b.vx *= 0.55; b.spin *= 0.4; if (Math.abs(b.vy) < 12) { b.vy = 0; b.vx = 0; b.spin = 0; b.grav = 0; } }
      this.pose(b);
    }
  }
  clear() { while (this.live.length) this.drop(this.live.length - 1); }
}

const many = (n: number) => Math.max(1, Math.round(n * quality.amount));

export function smoke(b: Bits, x: number, y: number, o: { n?: number; size?: number; light?: boolean; spread?: number; up?: number } = {}) {
  for (let i = many(o.n ?? 1); i > 0; i--) {
    const z = (o.size ?? 9) / 21 * R(0.7, 1.2), sp = o.spread ?? 4;
    b.put('fx', 'khoi', x + R(-sp, sp), y + R(-sp, sp) * 0.6, false, { life: R(0.6, 1.2), vx: R(-10, 10), vy: -R(0.5, 1.2) * (o.up ?? 14), from: z, to: z * 2.3, rot: R(0, 6), spin: R(-0.6, 0.6), alpha: o.light ? 0.34 : 0.5, tint: o.light ? 0xd8cbb8 : 0x5c5650, drag: 1.2, fadeIn: 0.05 });
  }
}
export function sparks(b: Bits, x: number, y: number, n: number, speed: number, tint = 0xffc070, dir?: number, spread = 1.2) {
  for (let i = many(n); i > 0; i--) {
    const a = dir === undefined ? R(0, 6.28) : dir + R(-spread, spread), v = R(0.3, 1) * speed;
    b.put('fx', 'vet', x, y, true, { life: R(0.18, 0.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 18, rot: a, from: R(0.1, 0.24), to: 0.05, ky: 2.4, tint, drag: 2.4, grav: 130 });
  }
}
export function glowAt(b: Bits, x: number, y: number, r: number, life: number, tint = AMBER, alpha = 0.9) {
  b.put('fx', 'quang', x, y, true, { life, from: r / 21 * 0.7, to: r / 21, tint, alpha });
}
export function ring(b: Bits, x: number, y: number, r: number, life: number, tint = FIRE, alpha = 0.9) {
  b.put('fx', 'vong', x, y, true, { life, from: r / 21 * 0.15, to: r / 21, ky: 0.5, tint, alpha });
}
/** Trúng đòn Súng Máy: chùm tia lửa nhỏ. */
export function impact(b: Bits, x: number, y: number, dir: number) {
  b.put('fx', `tia${Math.floor(R(0, 3))}`, x, y, true, { life: 0.13, rot: dir + Math.PI + R(-0.5, 0.5), from: 0.42, to: 0.62 });
  glowAt(b, x, y, 9, 0.09);
  if (Math.random() < 0.6) sparks(b, x, y, 2, 95, 0xffc070, dir + Math.PI, 1);
}
export function dust(b: Bits, x: number, y: number) {
  for (let i = many(12); i > 0; i--) {
    const a = R(0, 6.28), z = R(0.35, 0.6);
    b.put('fx', 'khoi', x + Math.cos(a) * 16, y + Math.sin(a) * 8, false, { life: R(0.45, 0.9), vx: Math.cos(a) * R(30, 70), vy: Math.sin(a) * R(12, 30) - 6, from: z, to: z * 2.2, rot: a, alpha: 0.5, tint: 0xcfc3b2, drag: 3 });
  }
  ring(b, x, y, 48, 0.35, 0xffd9a0, 0.5);
}

/** Địch máy nổ (sheet = bảng ảnh có mảnh vỏ, size = cỡ so với Bọ Gỉ): loé, vòng sáng, tia lửa, khói, mảnh vỏ thật rơi và nảy. Vết cháy do cảnh tự vẽ. */
export function robotBreak(b: Bits, x: number, y: number, flip: 1 | -1, pieces = true, sheet = 'bogi', size = 1, lift = 0, pre = '', bio = false) {
  const cy = y - 13 * size - lift;
  if (bio) {
    // Dị Thể không nổ lửa: vỡ thành đám bào tử xanh
    glowAt(b, x, cy, 36 * size, 0.3, 0xc8ff4a, 0.8); ring(b, x, y, 32 * size, 0.45, 0xa8e63c, 0.8);
    for (let i = many(9 * size); i > 0; i--) b.put('fx', 'khoi', x + R(-8, 8) * size, cy + R(-6, 6) * size, false, { life: R(0.7, 1.4), vx: R(-34, 34), vy: R(-34, 4), from: 0.4 * size, to: 1.1 * size, rot: R(0, 6), alpha: 0.42, tint: i % 2 ? 0xa9c65a : 0x7d8f58, drag: 2 });
    sparks(b, x, cy, 12 * size, 120, 0xd6ff7a);
  } else {
    glowAt(b, x, cy, 42 * size, 0.22, FIRE, 0.95); glowAt(b, x, cy, 17 * size, 0.18, 0xffffff, 1);
    ring(b, x, y, 36 * size, 0.45);
    sparks(b, x, cy, 22 * size, 230);
    smoke(b, x, cy, { n: 6, size: 13, spread: 8, up: 18 });
  }
  if (!pieces) return;
  const at = (pre ? atlas(sheet).meta.dich[pre].manh : atlas(sheet).meta.manh) as [number, number][];
  const n = Math.max(3, Math.round(at.length * Math.min(1, quality.amount + 0.2)));
  for (let i = 0; i < n; i++) {
    const [ox, oy] = at[i], a = Math.atan2(oy + 13, ox) + R(-0.4, 0.4), v = R(45, 120);
    b.put(sheet, `${pre && pre + '.'}manh${i}`, x + ox * flip, y + oy - lift, false, { life: R(1.5, 2.3), vx: Math.cos(a) * v * flip, vy: Math.sin(a) * v * 0.6 - R(40, 110), grav: 420, spin: R(-9, 9), ground: y + R(-6, 7), pow: 0.35 });
  }
}

/** Bom drone nổ, bán kính r điểm. */
export function bombBlast(b: Bits, x: number, y: number, r: number) {
  const k = r / 27;
  b.put('fx2', 'vongno', x, y, true, { life: 0.4, from: k * 0.35, to: k * 1.05, alpha: 0.9 });
  glowAt(b, x, y - 6, r * 1.3, 0.2, FIRE, 0.9);
  b.put('fx2', 'no0', x, y - 2, true, { life: 0.12, from: k * 0.8, to: k * 1.3 });
  b.put('fx2', 'no1', x, y - 2, false, { life: 0.42, from: k * 0.55, to: k * 0.95, pow: 0.7 });
  b.put('fx2', 'no2', x, y - 4, false, { life: 0.85, from: k * 0.5, to: k * 1.05, vy: -14, fadeIn: 0.12, alpha: 0.75 });
  sparks(b, x, y - 6, 12, 190);
}
/** Đạn băng trúng: chùm mảnh nhỏ và hơi lạnh. */
export function frostHit(b: Bits, x: number, y: number) {
  b.put('fx2', 'trungbang', x, y, false, { life: 0.28, from: 0.28, to: 0.5, rot: R(-0.4, 0.4) });
  glowAt(b, x, y, 14, 0.14, 0x7fe4ff, 0.7);
  b.put('fx2', 'may', x, y + 6, false, { life: 0.7, from: 0.25, to: 0.5, alpha: 0.4, vy: -5 });
}
/** Phản Ứng Vỡ Vụn: địch đông cứng nổ thành mảnh băng. */
export function shatter(b: Bits, x: number, y: number, r: number) {
  const k = r / 26;
  b.put('fx2', 'vongsuong', x, y, true, { life: 0.5, from: k * 0.3, to: k * 1.15 });
  b.put('fx2', 'vo', x, y - 12, false, { life: 0.4, from: k * 0.45, to: k * 1.05, pow: 0.7 });
  glowAt(b, x, y - 12, r * 1.2, 0.25, 0x9fecff, 0.95);
  for (let i = many(12); i > 0; i--) {
    const a = R(0, 6.28), v = R(80, 190);
    b.put('fx2', `bang${i % 2}`, x, y - 14, false, { life: R(0.5, 0.9), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 60, grav: 380, spin: R(-8, 8), from: R(0.2, 0.42), to: 0.15, ground: y + R(-4, 8) });
  }
}

/** Phản Ứng Nứt Giáp: tấm giáp đóng băng nứt toác theo tia xanh. */
export function crackArmor(b: Bits, x: number, y: number) {
  b.put('fx3', 'nut', x, y, false, { life: 0.5, from: 0.28, to: 0.52, pow: 0.7 });
  glowAt(b, x, y, 34, 0.25, 0x2bf5a6, 0.9);
  sparks(b, x, y, 12, 170, 0xa8ffe4);
}
/** Tia laser chạm đích hoặc dội ở mép bản đồ. */
export function beamHit(b: Bits, x: number, y: number, k = 1) {
  b.put('fx3', 'cham', x, y, true, { life: 0.22, from: 0.3 * k, to: 0.5 * k, rot: R(0, 6) });
  glowAt(b, x, y, 20 * k, 0.18, 0x2bf5a6, 0.85); sparks(b, x, y, 5, 120, 0xa8ffe4);
}
/** Muối phun mù trời. */
export function saltCloud(b: Bits, x: number, y: number, r: number, n = 14) {
  for (let i = many(n); i > 0; i--) { const a = R(0, 6.28), q = R(0, r); b.put('fx', 'khoi', x + Math.cos(a) * q * 0.4, y + Math.sin(a) * q * 0.25, false, { life: R(0.8, 1.5), vx: Math.cos(a) * q * 0.9, vy: Math.sin(a) * q * 0.5 - 8, from: 0.6, to: 2, rot: a, alpha: 0.6, tint: 0xf4eee6, drag: 1.6, fadeIn: 0.08 }); }
}

/** Bản đóng gói theo kiểu FxArt để cảnh trận hiện có dùng được ngay. */
export class RobotBreakFx implements FxArt {
  readonly root = new Container();
  private bits = new Bits();
  constructor(sheet = 'bogi', size = 1, pre = '', bio = false) { this.root.addChild(this.bits.normal, this.bits.add); robotBreak(this.bits, 0, 0, 1, true, sheet, size, 0, pre, bio); }
  update(dt: number) { this.bits.update(dt); return this.bits.count > 0; }
}
