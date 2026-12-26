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
export function robotBreak(b: Bits, x: number, y: number, flip: 1 | -1, pieces = true, sheet = 'bogi', size = 1, lift = 0, pre = '', bio = false, stay = 1) {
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
    b.put(sheet, `${pre && pre + '.'}manh${i}`, x + ox * flip, y + oy - lift, false, { life: R(1.5, 2.3) * stay, vx: Math.cos(a) * v * flip, vy: Math.sin(a) * v * 0.6 - R(40, 110), grav: 420, spin: R(-9, 9), ground: y + R(-6, 7), pow: 0.35 });
  }
}

/** Viên đạn nặng chạm đích: chớp trắng, vòng nổ nhỏ, khói và đất đá văng lên. */
export function heavyHit(b: Bits, x: number, y: number, ground: number, dir: number) {
  b.put('fx2', 'no0', x, y, true, { life: 0.12, from: 0.32, to: 0.55 });
  b.put('fx2', 'no1', x, y, false, { life: 0.3, from: 0.22, to: 0.42, pow: 0.7 });
  glowAt(b, x, y, 26, 0.18, FIRE, 1); ring(b, x, ground, 26, 0.3, 0xffd9a0, 0.7);
  sparks(b, x, y, 9, 170, 0xffc070, dir + Math.PI, 1.3); smoke(b, x, y, { n: 2, size: 9, up: 16 });
  for (let i = many(5); i > 0; i--) b.put('white', '', x, ground - 4, false, { life: R(0.5, 0.9), vx: R(-60, 60), vy: -R(60, 130), grav: 380, spin: R(-9, 9), from: R(1.4, 2.8), to: 1.2, tint: i % 2 ? 0x8a7452 : 0xc9b68c, ground: ground + R(-3, 5) });
}
/** Đuôi của viên đạn đang bay, gọi mỗi khung. */
export function tail(b: Bits, kind: Flight, x: number, y: number) {
  if (kind === 'bang') {
    b.put('fx', 'quang', x + R(-2, 2), y + R(-2, 2), true, { life: 0.4, from: 0.26, to: 0.04, tint: 0x9fecff, alpha: 0.8 });
    if (Math.random() < 0.5) b.put('fx2', `bang${Math.random() < 0.5 ? 0 : 1}`, x, y, false, { life: 0.45, from: 0.14, to: 0.05, vx: R(-18, 18), vy: R(-6, 16), grav: 90, spin: R(-8, 8) });
  } else if (kind === 'luc') b.put('fx', 'quang', x, y, true, { life: 0.22, from: 0.34, to: 0.05, tint: 0x2bf5a6, alpha: 0.85 });
  else { b.put('fx', 'khoi', x, y, false, { life: 0.6, from: 0.13, to: 0.38, alpha: 0.45, tint: 0xcfc3b2, vy: -8, rot: R(0, 6) }); b.put('fx', 'quang', x, y, true, { life: 0.16, from: 0.2, to: 0.05, tint: 0xff9a3c }); }
}
export type Flight = 'bang' | 'luc' | 'luudan';
/** Băng vỡ trên mặt đất: vòng sương, mảnh băng nảy và hơi lạnh bò ra. */
export function frostBurst(b: Bits, x: number, y: number, ground: number) {
  frostHit(b, x, y); ring(b, x, ground, 30, 0.4, 0x9fecff, 0.8);
  for (let i = many(4); i > 0; i--) b.put('fx2', `bang${i % 2}`, x, y, false, { life: R(0.5, 0.9), vx: R(-70, 70), vy: -R(50, 110), grav: 380, spin: R(-9, 9), from: R(0.18, 0.3), to: 0.1, ground: ground + R(-3, 5) });
  for (let i = many(3); i > 0; i--) b.put('fx', 'khoi', x + R(-8, 8), ground + R(-3, 3), false, { life: R(0.8, 1.2), vx: R(-16, 16), from: 0.3, to: 0.9, alpha: 0.3, tint: 0xd2f2ff, ky: 0.55, rot: R(0, 6) });
}
/** Bom nổ bồi thêm: đất đá văng và cột khói đứng lại. */
export function debris(b: Bits, x: number, y: number, r: number) {
  for (let i = many(9); i > 0; i--) { const a = R(0, 6.28), v = R(0.7, 1.9) * r; b.put('white', '', x, y - 4, false, { life: R(0.7, 1.2), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.4 - R(70, 150), grav: 400, spin: R(-10, 10), from: R(1.6, 3.4), to: 1.4, tint: [0x8a7452, 0x5b4a36, 0xc9b68c][i % 3], ground: y + R(-6, 8) }); }
  for (let i = many(3); i > 0; i--) b.put('fx', 'khoi', x + R(-6, 6), y - 6, false, { life: R(1.4, 2.1), vx: R(3, 9), vy: -R(16, 28), from: 0.4, to: 1.5, alpha: 0.42, tint: 0x6b625a, rot: R(0, 6), spin: R(-0.5, 0.5), fadeIn: 0.15 });
}
/** Laser cháy dọc đường tia: tàn sáng rơi lả tả. */
export function embers(b: Bits, x1: number, y1: number, x2: number, y2: number) {
  const n = many(Math.min(12, Math.hypot(x2 - x1, y2 - y1) / 16));
  for (let i = 0; i < n; i++) { const u = (i + Math.random()) / n; b.put('fx', 'quang', x1 + (x2 - x1) * u, y1 + (y2 - y1) * u, true, { life: R(0.35, 0.7), vx: R(-6, 6), vy: R(4, 26), from: 0.1, to: 0.02, tint: 0x6dffcf }); }
}

/** Sét chạm đất: tia nhỏ bò ngoằn ngoèo trên mặt đất rồi tắt. */
export function crawl(b: Bits, x: number, y: number, r: number, tint: number, n = 5) {
  for (let i = many(n); i > 0; i--) {
    let a = R(0, 6.28), px = x, py = y;
    for (let j = 0; j < 3; j++) { const l = r * R(0.22, 0.4); a += R(-0.8, 0.8); b.put('fx', 'vet', px + Math.cos(a) * l / 2, py + Math.sin(a) * l * 0.28, true, { life: 0.16 + j * 0.07 + R(0, 0.08), rot: Math.atan2(Math.sin(a) * 0.55, Math.cos(a)), from: l / 90, to: l / 120, tint, fadeIn: j * 0.12 }); px += Math.cos(a) * l; py += Math.sin(a) * l * 0.55; }
  }
}
/** Sóng quét trên mặt đất: bụi và đá vụn bật lên theo vành, đi từ trong ra. */
export function shockDust(b: Bits, x: number, y: number, r: number) {
  for (let i = many(16); i > 0; i--) { const a = R(0, 6.28), v = r * R(1.3, 1.9); b.put('fx', 'khoi', x + Math.cos(a) * 16, y + Math.sin(a) * 9, false, { life: R(0.5, 0.8), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.55, drag: 1.6, from: 0.22, to: 0.75, alpha: 0.32, tint: 0xcdbfa8, rot: R(0, 6) }); }
  for (let i = many(7); i > 0; i--) { const a = R(0, 6.28), v = r * R(0.7, 1.2); b.put('white', '', x, y, false, { life: R(0.5, 0.8), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.45 - R(60, 120), grav: 380, spin: R(-10, 10), from: R(1.4, 2.8), to: 1.2, tint: 0x7a6a52, ground: y + Math.sin(a) * r * 0.5 }); }
}

/** Vỏ đạn nảy khỏi nòng, rơi xuống chân tháp. */
export function casing(b: Bits, x: number, y: number, ground: number, side: number) {
  b.put('white', '', x, y, false, { life: 0.9, vx: side * R(24, 52), vy: -R(50, 90), grav: 360, spin: R(-16, 16), from: 2.4, to: 2.4, ky: 0.45, tint: 0xe2ad4a, ground: ground + R(-3, 6), pow: 0.4 });
}
/** Vệt chém hoặc húc khiên: vòng cung sáng quét trước mặt. */
export function sweep(b: Bits, x: number, y: number, dir: number, tint: number, r = 24) {
  for (let i = 0; i < 9; i++) {
    const a = dir - 1.1 + i * 0.275, k = 1 - Math.abs(i - 4) / 6;
    b.put('fx', 'vet', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, true, { life: 0.12 + i * 0.018, rot: a + Math.PI / 2, from: 0.24 * k, to: 0.3 * k, ky: 2.6, tint, vx: Math.cos(dir) * 50, vy: Math.sin(dir) * 36 });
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
/** Tia laser chạm đích. */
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
