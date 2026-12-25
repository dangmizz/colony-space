// Nền các màn bằng ảnh (man_1 … man_4: đường và bãi đáp vẽ khớp dữ liệu màn), cộng các vật sống:
// trạm 84, cột tín hiệu, xà lan, đèn viền, ánh nước.

import { Container, Sprite, Texture } from 'pixi.js';
import type { Path } from '../../core/path';
import type { MapArt } from '../types';
import { atlas } from './atlas';
import { Bits, glowAt, ring, smoke, sparks } from './fx';

export interface MapInput {
  width: number; height: number; paths: Path[]; roadWidth: number;
  slots: { x: number; y: number }[]; slotAlt: ({ x: number; y: number } | null)[];
  turbine?: { x: number; y: number; cx: number; cy: number; radius: number };
}
export interface MapPlan { image: string; station: { x: number; y: number }; mast: { x: number; y: number }; sprout: { x: number; y: number }; water?: (x: number) => number; turbine?: boolean }

export const PLANS: Record<string, MapPlan> = {
  saltflat: { image: 'man_1.webp', station: { x: 754, y: 299 }, mast: { x: 690, y: 205 }, sprout: { x: 669, y: 368 } },
  canal: { image: 'man_2.webp', station: { x: 764, y: 158 }, mast: { x: 690, y: 88 }, sprout: { x: 669, y: 382 }, water: x => 329 - 0.52 * (x - 617) },
  turbine: { image: 'man_3.webp', station: { x: 752, y: 142 }, mast: { x: 706, y: 92 }, sprout: { x: 727, y: 383 }, turbine: true },
  factory: { image: 'man_4.webp', station: { x: 757, y: 160 }, mast: { x: 706, y: 118 }, sprout: { x: 700, y: 405 } },
};

/** Ảnh nền vẽ rộng hơn bản đồ chừng này điểm ở mỗi mép trái phải và trên dưới (khớp LE trong tools/anh/dung_anh.py). */
export const BLEED = { x: 100, y: 50 };

export class SpriteMap implements MapArt {
  readonly root = new Container();
  readonly over = new Container();
  readonly standing: { view: Container; y: number }[] = [];
  private bits = new Bits();
  private station = new Container(); private stationLight: Sprite;
  private mast = new Container(); private mastGlow: Sprite; private lit = false;
  private barge: Container | null = null; private slot: number;
  private from = { x: 0, y: 0 }; private to = { x: 0, y: 0 }; private bargeT = 1; private state = 0;
  private rotor?: Container; private lamp?: Sprite; private blade?: Sprite; private spin = 0; private sweep = -1; private ready = 1;
  private t = 0; private wink = 0; private rippleT = 0;

  constructor(private o: MapInput, private plan: MapPlan, image: Texture) {
    const W = o.width + BLEED.x * 2, H = o.height + BLEED.y * 2, X = -BLEED.x, Y = -BLEED.y;
    const bg = new Sprite(image); bg.width = W; bg.height = H; bg.position.set(X, Y);
    this.root.addChild(bg);
    // màn hình dài hoặc vuông hơn bản đồ: nối thêm mép soi gương bốn phía cho khỏi hở
    const mirror = (sx: number, sy: number, x: number, y: number) => { const e = new Sprite(image); e.width = W; e.height = H; e.scale.set(e.scale.x * sx, e.scale.y * sy); e.position.set(x, y); this.root.addChildAt(e, 0); };
    mirror(-1, 1, X, Y); mirror(-1, 1, X + W * 2, Y); mirror(1, -1, X, Y); mirror(1, -1, X, Y + H * 2);
    const a = atlas('tram'), fx = atlas('fx');
    this.slot = o.slotAlt.findIndex(s => s);
    if (this.slot >= 0) {
      const b = this.barge = new Container();
      const sh = fx.sprite('bong', false, b); sh.scale.set(2.4, 1.1); sh.alpha = 0.5; sh.position.set(0, 12); sh.rotation = -0.4;
      a.sprite('xalan', false, b);
      const l = a.sprite('xalan.den', true, b); l.blendMode = 'add'; l.alpha = 0.4;
      b.position.copyFrom(o.slots[this.slot]); this.from = this.to = { ...o.slots[this.slot] };
      this.root.addChild(b);
    }
    this.root.addChild(this.bits.normal, this.bits.add);
    const s = this.station;
    const sh = fx.sprite('bong', false, s); sh.scale.set(2.5, 1.2); sh.position.set(0, 12); sh.alpha = 0.8;
    a.sprite('tram', false, s);
    this.stationLight = a.sprite('tram.den', true, s); this.stationLight.blendMode = 'add';
    s.position.copyFrom(plan.station);
    this.mast.position.copyFrom(plan.mast);
    const ms = fx.sprite('bong', false, this.mast); ms.scale.set(0.36, 0.16); ms.alpha = 0.7;
    a.sprite('cot0', false, this.mast);
    this.mastGlow = fx.sprite('quang', false, this.mast); this.mastGlow.blendMode = 'add'; this.mastGlow.tint = 0xffb347; this.mastGlow.position.set(0, -52); this.mastGlow.alpha = 0;
    const T = o.turbine;
    if (T) {
      const c = new Container(), tb = atlas('tuabin'); c.position.set(T.x, T.y);
      const sh2 = fx.sprite('bong', false, c); sh2.scale.set(1.1, 0.5); sh2.alpha = 0.7;
      tb.sprite('than', false, c);
      this.lamp = tb.sprite('than.den', true, c); this.lamp.blendMode = 'add';
      const face = new Container(); face.position.set(1.3, -53.8); face.scale.set(0.86, 1); face.skew.set(0, 0.12); c.addChild(face);
      this.rotor = new Container(); face.addChild(this.rotor); tb.sprite('canh', false, this.rotor);
      this.standing.push({ view: c, y: T.y });
      this.blade = tb.sprite('la', false, this.over); this.blade.position.set(T.x, T.y - 20); this.blade.visible = false;
    }
    this.standing.push({ view: s, y: plan.station.y + 14 }, { view: this.mast, y: plan.mast.y });
  }

  lightBeacon() {
    if (this.lit) return;
    this.lit = true;
    atlas('tram').set(this.mast.children[1] as Sprite, 'cot1');
    const { x, y } = this.plan.mast;
    ring(this.bits, x, y, 90, 0.8, 0xffb347, 0.9); sparks(this.bits, x, y - 50, 18, 160); glowAt(this.bits, x, y - 50, 60, 0.5);
  }
  spinTurbine() { this.sweep = 0; this.spin = 14; }
  setTurbine(ready: number) { this.ready = ready; }
  private updateTurbine(dt: number) {
    const T = this.o.turbine, b = this.blade;
    if (!T || !b || !this.rotor) return;
    this.spin += (0.25 - this.spin) * Math.min(1, dt * 1.1);
    this.rotor.rotation += this.spin * dt;
    this.lamp!.alpha = this.ready >= 1 ? 0.6 + 0.4 * Math.sin(this.t * 4) : 0.15;
    if (this.sweep < 0) return;
    this.sweep += dt;
    const u = Math.min(1, this.sweep / 0.6), mid = Math.atan2(T.cy - T.y, T.cx - T.x), a = mid + (0.5 - u) * 2.2, len = (Math.hypot(T.cx - T.x, T.cy - T.y) + T.radius * 0.6) / 64;
    b.visible = u < 1; b.rotation = a; b.scale.set(len / atlas('tuabin').meta.px, 1.5 / atlas('tuabin').meta.px); b.alpha = Math.min(1, (1 - u) * 5) * 0.95;
    if (u > 0.3 && u < 0.9) smoke(this.bits, T.x + Math.cos(a) * len * 52, T.y + Math.sin(a) * len * 52, { size: 10, light: true, spread: 10, up: 8 });
    if (u >= 1) this.sweep = -1;
  }
  setBarge(state: number, instant = false) {
    if (!this.barge || (state === this.state && !instant)) return;
    this.state = state;
    const p = state ? this.o.slotAlt[this.slot]! : this.o.slots[this.slot];
    this.from = { x: this.barge.x, y: this.barge.y }; this.to = { x: p.x, y: p.y }; this.bargeT = instant ? 1 : 0;
    if (instant) this.barge.position.copyFrom(p);
  }
  bargePos() { return this.barge ? { x: this.barge.x, y: this.barge.y } : { x: 0, y: 0 }; }
  /** Chạm trạm: đèn chớp. Chạm khóm mạ: đom đóm bay lên. */
  tap(x: number, y: number) {
    const { station: s, sprout: m } = this.plan;
    if (Math.hypot(s.x - x, s.y - 10 - y) < 44) { this.wink = 1; ring(this.bits, s.x, s.y, 60, 0.5, 0xffb347, 0.6); return true; }
    if (Math.hypot(m.x - x, m.y - y) < 30) { for (let i = 0; i < 8; i++) this.bits.put('fx', 'quang', m.x + (Math.random() - 0.5) * 40, m.y, true, { life: 1.6, vx: (Math.random() - 0.5) * 20, vy: -14 - Math.random() * 18, from: 0.1, to: 0.05, tint: 0xb6ff6a, fadeIn: 0.3 }); return true; }
    return false;
  }

  update(dt: number) {
    this.t += dt; this.wink = Math.max(0, this.wink - dt);
    this.stationLight.alpha = 0.35 + 0.15 * Math.sin(this.t * 1.7) + (this.wink > 0 ? 0.5 * Math.abs(Math.sin(this.t * 18)) : 0);
    if (this.lit) { const p = 0.6 + 0.4 * Math.sin(this.t * 3); this.mastGlow.alpha = p; this.mastGlow.scale.set(0.4 + p * 0.3); }
    if (this.barge) {
      this.bargeT = Math.min(1, this.bargeT + dt / 1.6);
      const e = this.bargeT < 1 ? 0.5 - Math.cos(this.bargeT * Math.PI) / 2 : 1;
      this.barge.position.set(this.from.x + (this.to.x - this.from.x) * e, this.from.y + (this.to.y - this.from.y) * e + Math.sin(this.t * 1.5) * 0.8);
      if (this.bargeT < 1 && Math.random() < dt * 14) smoke(this.bits, this.barge.x - 40 * Math.sign(this.to.x - this.from.x), this.barge.y + 20, { size: 6, light: true, up: 6 });
    }
    this.updateTurbine(dt);
    this.rippleT -= dt;
    if (this.plan.water && this.rippleT <= 0 && dt > 0) {
      this.rippleT = 0.35;
      const x = 440 + Math.random() * 360, y = this.plan.water(x) + (Math.random() - 0.5) * 14;
      this.bits.put('fx', 'vet', x, y, true, { life: 1.3, vx: -9, vy: 4.7, rot: -0.48, from: 0.1, to: 0.2, alpha: 0.35, tint: 0x8fb7c9, fadeIn: 0.4, ky: 0.7 });
    }
    this.bits.update(dt);
  }
}
