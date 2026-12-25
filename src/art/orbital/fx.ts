// Hiệu ứng bắn và trúng cho bộ tháp Orbital: đầu nòng, đường bay, va chạm.
// Mỗi hiệu ứng là một FxArt tự chạy rồi tự hết (update trả về false khi xong).

import { Container, Graphics } from 'pixi.js';
import type { FxArt } from '../types';
import { bolt, glow, O, strokePath } from './kit';

type P = { g: Graphics; life: number; max: number; vx: number; vy: number; grow: number; drag: number; grav: number; spin: number; fade: number };

/** Hạt đơn giản: khói, tia lửa, mảnh băng. */
export class Particles {
  readonly root = new Container();
  private list: P[] = [];
  add(g: Graphics, x: number, y: number, o: Partial<Omit<P, 'g'>> & { life: number }) {
    g.position.set(x, y);
    this.root.addChild(g);
    this.list.push({ g, max: o.life, vx: 0, vy: 0, grow: 0, drag: 0, grav: 0, spin: 0, fade: 1, ...o });
  }
  get count() { return this.list.length; }
  update(dt: number) {
    for (const p of this.list) {
      p.life -= dt;
      const k = Math.max(0, p.life / p.max);
      p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt;
      p.vy += p.grav * dt;
      p.g.x += p.vx * dt; p.g.y += p.vy * dt;
      p.g.rotation += p.spin * dt;
      p.g.alpha = Math.pow(k, p.fade);
      if (p.grow) p.g.scale.set(1 + (1 - k) * p.grow);
    }
    this.list = this.list.filter(p => { if (p.life > 0) return true; p.g.destroy(); return false; });
  }
}

const add = (g: Graphics) => { g.blendMode = 'add'; return g; };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function smokePuff(parts: Particles, x: number, y: number, color = 0x6d6660, size = 4, vy = -14) {
  const g = new Graphics().circle(0, 0, size).fill({ color, alpha: 0.75 });
  parts.add(g, x + rnd(-2, 2), y + rnd(-2, 2), { life: rnd(0.6, 1.1), vx: rnd(-6, 6), vy: vy + rnd(-5, 3), grow: 1.8, drag: 1.5, fade: 1.3 });
}

export function sparks(parts: Particles, x: number, y: number, color: number, n = 8, speed = 90, dir?: number, spread = Math.PI) {
  for (let i = 0; i < n; i++) {
    const a = dir === undefined ? rnd(0, Math.PI * 2) : dir + rnd(-spread / 2, spread / 2);
    const v = rnd(speed * 0.4, speed);
    const len = rnd(2, 5);
    const g = add(new Graphics().moveTo(0, 0).lineTo(-len, 0).stroke({ width: 1.2, color, cap: 'round' }));
    g.rotation = a;
    parts.add(g, x, y, { life: rnd(0.15, 0.35), vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 4, grav: 60 });
  }
}

/** Gói một hàm cập nhật thành FxArt. */
class Fx implements FxArt {
  readonly root = new Container();
  readonly parts = new Particles();
  t = 0;
  constructor(private step: (fx: Fx, dt: number) => boolean) { this.root.addChild(this.parts.root); }
  update(dt: number) { this.t += dt; const alive = this.step(this, dt); this.parts.update(dt); return alive || this.parts.count > 0; }
}

// ---------- Đường bay ----------

/** Pulse: vệt đạn năng lượng hổ phách, bay nhanh. */
export function tracerFx(ax: number, ay: number, bx: number, by: number, color = O.pulse, onHit?: () => void, time = 0.09): FxArt {
  const g = add(new Graphics());
  const ang = Math.atan2(by - ay, bx - ax);
  let done = false;
  const fx = new Fx((f) => {
    const k = Math.min(1, f.t / time);
    g.clear();
    if (k < 1) {
      const x = ax + (bx - ax) * k, y = ay + (by - ay) * k;
      const L = 14;
      g.moveTo(x - Math.cos(ang) * L, y - Math.sin(ang) * L).lineTo(x, y).stroke({ width: 4, color, alpha: 0.35, cap: 'round' });
      g.moveTo(x - Math.cos(ang) * L * 0.7, y - Math.sin(ang) * L * 0.7).lineTo(x, y).stroke({ width: 1.6, color: 0xffffff, cap: 'round' });
      g.circle(x, y, 2.2).fill(0xffffff);
      return true;
    }
    if (!done) { done = true; onHit?.(); }
    return false;
  });
  fx.root.addChild(g);
  return fx;
}

/** Mortar: quả đạn sáng bay vòng cung, kéo vệt khói. */
export function shellFx(ax: number, ay: number, bx: number, by: number, time = 0.9, onHit?: () => void): FxArt {
  const ball = add(new Graphics());
  glow(ball, 0, 0, 9, O.mortar, 0.7);
  ball.circle(0, 0, 3).fill(O.mortarHi).circle(0, 0, 1.6).fill(0xffffff);
  const apex = Math.max(60, Math.hypot(bx - ax, by - ay) * 0.55);
  let trail = 0, done = false;
  const fx = new Fx((f, dt) => {
    const k = Math.min(1, f.t / time);
    if (k < 1) {
      ball.x = ax + (bx - ax) * k;
      ball.y = ay + (by - ay) * k - apex * 4 * k * (1 - k);
      trail -= dt;
      if (trail <= 0) { trail = 0.025; smokePuff(f.parts, ball.x, ball.y, 0x7a7068, 2.6, -4); }
      return true;
    }
    if (!done) { done = true; ball.visible = false; onHit?.(); }
    return false;
  });
  fx.root.addChild(ball);
  return fx;
}

/** Arc: sét tím nhảy qua một chuỗi điểm, nháy giật vài lần. */
export function lightningFx(points: { x: number; y: number }[], color = O.arc, time = 0.22): FxArt {
  const g = add(new Graphics());
  let flick = 0;
  const fx = new Fx((f, dt) => {
    if (f.t >= time) { g.clear(); return false; }
    flick -= dt;
    if (flick <= 0) {
      flick = 0.035;
      g.clear();
      const a = 1 - f.t / time;
      for (let i = 0; i < points.length - 1; i++) {
        const p = points[i], q = points[i + 1];
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        const path = bolt(p.x, p.y, q.x, q.y, Math.min(12, d * 0.12), Math.max(5, Math.round(d / 12)));
        strokePath(g, path, { width: 7, color, alpha: 0.22 * a });
        strokePath(g, path, { width: 3, color, alpha: 0.7 * a });
        strokePath(g, path, { width: 1.2, color: 0xffffff, alpha: a });
        // nhánh phụ
        const j = 2 * (1 + Math.floor(Math.random() * (path.length / 2 - 2)));
        const bx = path[j] + rnd(-10, 10), by = path[j + 1] + rnd(-10, 10);
        strokePath(g, bolt(path[j], path[j + 1], bx, by, 3, 3), { width: 1, color: O.arcHi, alpha: 0.8 * a });
      }
    }
    return true;
  });
  fx.root.addChild(g);
  return fx;
}

/** Cryo: luồng mảnh băng bạc hà phun thành nón về phía mục tiêu. */
export function frostStreamFx(ax: number, ay: number, bx: number, by: number, onHit?: () => void, time = 0.28): FxArt {
  const ang = Math.atan2(by - ay, bx - ax), d = Math.hypot(bx - ax, by - ay);
  let emit = 0, done = false;
  const fx = new Fx((f, dt) => {
    if (f.t < time * 0.7) {
      emit -= dt;
      while (emit <= 0) {
        emit += 0.006;
        const a = ang + rnd(-0.12, 0.12), v = d / time * rnd(0.9, 1.25), s = rnd(1.2, 3.2);
        const g = add(new Graphics().poly([s * 1.8, 0, 0, s * 0.6, -s, 0, 0, -s * 0.6]).fill({ color: Math.random() < 0.4 ? O.cryoHi : O.cryo, alpha: 0.9 }));
        g.rotation = a;
        f.parts.add(g, ax, ay, { life: time * rnd(0.8, 1), vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.8, spin: rnd(-4, 4) });
        const m = add(new Graphics().circle(0, 0, rnd(3, 6)).fill({ color: O.cryo, alpha: 0.12 }));
        f.parts.add(m, ax, ay, { life: time, vx: Math.cos(a) * v * 0.8, vy: Math.sin(a) * v * 0.8, grow: 2, drag: 1 });
      }
    }
    if (!done && f.t >= time * 0.8) { done = true; onHit?.(); }
    return f.t < time;
  });
  return fx;
}

/** Rail: tia hồng-đỏ thẳng tắp, lõi trắng, tắt dần. */
export function railBeamFx(ax: number, ay: number, bx: number, by: number, color = O.rail, time = 0.28): FxArt {
  const g = add(new Graphics());
  const fx = new Fx((f) => {
    const k = f.t / time;
    g.clear();
    if (k >= 1) return false;
    const a = 1 - k, w = 1 - k * 0.6;
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 12 * w, color, alpha: 0.12 * a, cap: 'round' });
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 5 * w, color, alpha: 0.5 * a, cap: 'round' });
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 1.8 * w, color: 0xffffff, alpha: a, cap: 'round' });
    return true;
  });
  fx.root.addChild(g);
  return fx;
}

// ---------- Va chạm ----------

export function sparkHitFx(x: number, y: number, color = O.pulse, dir?: number): FxArt {
  const flash = add(new Graphics());
  glow(flash, 0, 0, 10, color, 0.8);
  flash.circle(0, 0, 2.5).fill(0xffffff);
  flash.position.set(x, y);
  const fx = new Fx((f) => { flash.alpha = Math.max(0, 1 - f.t / 0.12); flash.scale.set(1 + f.t * 4); return f.t < 0.12; });
  fx.root.addChild(flash);
  sparks(fx.parts, x, y, color, 7, 110, dir, 1.6);
  return fx;
}

/** Mortar: vòng sóng xung kích, cầu lửa, mảnh vỡ, khói bốc. */
export function blastFx(x: number, y: number, r = 34): FxArt {
  const ring = add(new Graphics());
  const scorch = new Graphics().ellipse(0, 0, r * 0.7, r * 0.3).fill({ color: 0x1a120c, alpha: 0.55 });
  scorch.position.set(x, y);
  const ball = add(new Graphics());
  glow(ball, 0, 0, r * 0.75, O.mortar, 0.9, 6);
  glow(ball, 0, 0, r * 0.35, O.mortarHi, 0.9, 3);
  ball.position.set(x, y - 4);
  const fx = new Fx((f) => {
    const k = Math.min(1, f.t / 0.45);
    ring.clear();
    if (k < 1) {
      ring.ellipse(x, y, r * (0.3 + k), r * 0.4 * (0.3 + k)).stroke({ width: 3 * (1 - k) + 0.5, color: O.mortar, alpha: 1 - k });
      ring.ellipse(x, y, r * (0.3 + k) * 0.92, r * 0.37 * (0.3 + k)).stroke({ width: 1, color: O.mortarHi, alpha: (1 - k) * 0.8 });
    }
    ball.alpha = Math.max(0, 1 - f.t / 0.3);
    ball.scale.set(0.6 + f.t * 2.2);
    scorch.alpha = Math.max(0, 1 - f.t / 1.6) * 0.8;
    return f.t < 1.6;
  });
  fx.root.addChildAt(scorch, 0);
  fx.root.addChild(ring, ball);
  for (let i = 0; i < 6; i++) smokePuff(fx.parts, x + rnd(-r * 0.4, r * 0.4), y - 4, 0x5d554e, rnd(4, 7), rnd(-28, -12));
  sparks(fx.parts, x, y - 3, O.mortarHi, 14, 150, -Math.PI / 2, Math.PI * 1.4);
  for (let i = 0; i < 7; i++) {
    const s = rnd(1.5, 3), a = rnd(-Math.PI * 0.95, -Math.PI * 0.05), v = rnd(50, 110);
    const g = new Graphics().poly([-s, -s * 0.6, s, -s, s * 0.7, s, -s * 0.8, s * 0.7]).fill(O.gunLo).stroke({ width: 0.8, color: O.line });
    fx.parts.add(g, x, y - 3, { life: rnd(0.5, 0.8), vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 320, spin: rnd(-10, 10), fade: 0.3 });
  }
  return fx;
}

/** Arc: lưới sét nhỏ bò quanh mục tiêu. */
export function shockHitFx(x: number, y: number, r = 14): FxArt {
  const g = add(new Graphics());
  let flick = 0;
  const fx = new Fx((f, dt) => {
    const life = 0.35;
    flick -= dt;
    if (flick <= 0) {
      flick = 0.04;
      g.clear();
      const a = 1 - f.t / life;
      glow(g, x, y, r * 1.3, O.arc, 0.45 * a);
      for (let i = 0; i < 4; i++) {
        const a1 = rnd(0, Math.PI * 2), a2 = a1 + rnd(1, 2.5);
        const p = bolt(x + Math.cos(a1) * r, y + Math.sin(a1) * r * 0.7, x + Math.cos(a2) * r * 1.2, y + Math.sin(a2) * r * 0.8, 5, 5);
        strokePath(g, p, { width: 2.4, color: O.arc, alpha: 0.7 * a });
        strokePath(g, p, { width: 0.9, color: 0xffffff, alpha: a });
      }
    }
    return f.t < life;
  });
  fx.root.addChild(g);
  sparks(fx.parts, x, y, O.arcHi, 6, 70);
  return fx;
}

/** Cryo: chùm tinh thể băng mọc lên rồi vỡ vụn. */
export function iceHitFx(x: number, y: number, size = 1): FxArt {
  const crystals = new Graphics();
  const shine = add(new Graphics());
  const spikes = [[-9, -14, 3], [-3, -22, 3.5], [4, -18, 3], [10, -11, 2.6], [0, -9, 4]];
  for (const [dx, h, w] of spikes) {
    const bx = dx * size, hh = h * size, ww = w * size;
    crystals.poly([bx - ww, 2, bx - ww * 0.3, hh, bx + ww * 0.6, hh * 0.85, bx + ww, 2]).fill({ color: 0xc9f4ff, alpha: 0.85 }).stroke({ width: 1, color: 0x3d8db0 });
    crystals.poly([bx - ww * 0.3, hh, bx + ww * 0.1, hh * 0.9, bx, 0, bx - ww * 0.6, 0]).fill({ color: 0xffffff, alpha: 0.7 });
  }
  glow(shine, 0, -8 * size, 18 * size, O.cryo, 0.55);
  crystals.position.set(x, y); shine.position.set(x, y);
  crystals.scale.set(1, 0);
  const fx = new Fx((f) => {
    const grow = Math.min(1, f.t / 0.08);
    crystals.scale.set(1, grow);
    shine.alpha = Math.max(0, 1 - f.t / 0.4);
    if (f.t > 0.45 && crystals.visible) {
      crystals.visible = false;
      for (let i = 0; i < 12; i++) {
        const s = rnd(1.5, 3.2) * size, a = rnd(-Math.PI, 0), v = rnd(40, 100);
        const g = new Graphics().poly([0, -s * 1.6, s * 0.7, 0, 0, s, -s * 0.7, 0]).fill({ color: 0xd9f7ff, alpha: 0.95 }).stroke({ width: 0.8, color: 0x3d8db0 });
        fx.parts.add(g, x + rnd(-8, 8), y - rnd(4, 16), { life: rnd(0.35, 0.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v, grav: 260, spin: rnd(-12, 12), fade: 0.6 });
      }
    }
    return f.t < 0.5;
  });
  fx.root.addChild(shine, crystals);
  for (let i = 0; i < 4; i++) {
    const m = add(new Graphics().circle(0, 0, 5).fill({ color: O.cryoHi, alpha: 0.18 }));
    fx.parts.add(m, x + rnd(-10, 10), y - 2, { life: 0.7, vx: rnd(-14, 14), vy: rnd(-6, 2), grow: 2.5 });
  }
  return fx;
}

/** Rail: tia xuyên qua, toé tia lửa theo hướng bắn. */
export function railHitFx(x: number, y: number, dir: number): FxArt {
  const g = add(new Graphics());
  const fx = new Fx((f) => {
    const k = f.t / 0.18;
    g.clear();
    if (k >= 1) return false;
    glow(g, x, y, 12, O.rail, 0.8 * (1 - k));
    g.circle(x, y, 2.5 * (1 - k)).fill(0xffffff);
    const L = 18 + k * 20;
    g.moveTo(x - Math.cos(dir) * 4, y - Math.sin(dir) * 4).lineTo(x + Math.cos(dir) * L, y + Math.sin(dir) * L).stroke({ width: 2 * (1 - k), color: O.railHi });
    return true;
  });
  fx.root.addChild(g);
  sparks(fx.parts, x, y, O.railHi, 10, 160, dir, 0.9);
  return fx;
}
