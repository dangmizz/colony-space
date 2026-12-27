// Nền các màn bằng ảnh (man_1 … man_4: đường và bãi đáp vẽ khớp dữ liệu màn), cộng các vật sống:
// trạm 84, cột tín hiệu, xà lan, đèn viền, ánh nước.

import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Path } from '../../core/path';
import type { MapArt } from '../types';
import { atlas } from './atlas';
import { Bits, glowAt, ring, smoke, sparks } from './fx';

export interface MapInput {
  width: number; height: number; paths: Path[]; roadWidth: number;
  slots: { x: number; y: number }[]; slotAlt: ({ x: number; y: number } | null)[];
  turbine?: { x: number; y: number; cx: number; cy: number; radius: number };
}
export interface MapPlan { image: string; station: { x: number; y: number }; mast: { x: number; y: number }; sprout: { x: number; y: number }; water?: (x: number) => number; turbine?: boolean; k?: number; station2?: { x: number; y: number } }

export const PLANS: Record<string, MapPlan> = {
  saltflat: { image: 'man_1.webp', station: { x: 772, y: 320 }, mast: { x: 744, y: 232 }, sprout: { x: 218, y: 200 }, k: 0.85 },
  canal: { image: 'man_2.webp', station: { x: 774, y: 162 }, mast: { x: 712, y: 92 }, sprout: { x: 590, y: 345 }, k: 0.85, water: x => 284 + 49 * Math.max(0, (560 - x) / 146) ** 1.5 },
  turbine: { image: 'man_3.webp', station: { x: 778, y: 218 }, mast: { x: 776, y: 132 }, sprout: { x: 740, y: 330 }, k: 0.85, turbine: true },
  factory: { image: 'man_4.webp', station: { x: 774, y: 252 }, mast: { x: 806, y: 172 }, sprout: { x: 470, y: 345 }, k: 0.85 },
  slope: { image: 'man_5.webp', station: { x: 786, y: 206 }, mast: { x: 712, y: 200 }, sprout: { x: 20, y: 110 }, k: 0.8 },
  forest: { image: 'man_6.webp', station: { x: 798, y: 268 }, mast: { x: 786, y: 196 }, sprout: { x: 770, y: 90 }, k: 0.8 },
  acid: { image: 'man_7.webp', station: { x: 788, y: 182 }, mast: { x: 712, y: 165 }, sprout: { x: 770, y: 60 }, k: 0.8 },
  basin: { image: 'man_8.webp', station: { x: 796, y: 130 }, mast: { x: 772, y: 190 }, sprout: { x: 770, y: 310 }, k: 0.8 },
  sand: { image: 'man_9.webp', station: { x: 790, y: 130 }, mast: { x: 748, y: 246 }, sprout: { x: 20, y: 420 }, k: 0.8 },
  night: { image: 'man_10.webp', station: { x: 790, y: 100 }, station2: { x: 790, y: 268 }, mast: { x: 768, y: 334 }, sprout: { x: 110, y: 30 }, k: 0.8 },
  pass: { image: 'man_11.webp', station: { x: 778, y: 54 }, station2: { x: 800, y: 178 }, mast: { x: 712, y: 50 }, sprout: { x: 110, y: 430 }, k: 0.8 },
  wreck: { image: 'man_12.webp', station: { x: 790, y: 178 }, mast: { x: 708, y: 66 }, sprout: { x: 60, y: 70 }, k: 0.8 },
  bay: { image: 'man_13.webp', station: { x: 792, y: 118 }, mast: { x: 712, y: 196 }, sprout: { x: 20, y: 60 }, k: 0.8 },
  river: { image: 'man_14.webp', station: { x: 792, y: 306 }, mast: { x: 716, y: 330 }, sprout: { x: 110, y: 420 }, k: 0.8 },
  bridge: { image: 'man_15.webp', station: { x: 792, y: 126 }, mast: { x: 750, y: 236 }, sprout: { x: 40, y: 420 }, k: 0.8 },
  station: { image: 'man_16.webp', station: { x: 792, y: 140 }, mast: { x: 716, y: 218 }, sprout: { x: 400, y: 420 }, k: 0.8 },
  alley: { image: 'man_17.webp', station: { x: 792, y: 174 }, mast: { x: 712, y: 232 }, sprout: { x: 110, y: 430 }, k: 0.8 },
  hospital: { image: 'man_18.webp', station: { x: 792, y: 266 }, mast: { x: 716, y: 300 }, sprout: { x: 400, y: 430 }, k: 0.8 },
  banks: { image: 'man_19.webp', station: { x: 792, y: 54 }, station2: { x: 792, y: 230 }, mast: { x: 712, y: 20 }, sprout: { x: 60, y: 415 }, k: 0.8 },
  tower: { image: 'man_20.webp', station: { x: 792, y: 166 }, mast: { x: 756, y: 278 }, sprout: { x: 30, y: 400 }, k: 0.8 },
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
  private hull!: Sprite; private hullGlow!: Sprite; private at = { x: 0, y: 0, dir: 0, go: 0 }; private turn = 0; private frame = -1; private foamT = 0;
  private rotor?: Container; private lamp?: Sprite; private blade?: Sprite; private spin = 0; private sweep = -1; private ready = 1;
  private t = 0; private wink = 0; private rippleT = 0;

  constructor(private o: MapInput, private plan: MapPlan, image: Texture) {
    const W = o.width + BLEED.x * 2, H = o.height + BLEED.y * 2, X = -BLEED.x, Y = -BLEED.y;
    const bg = new Sprite(image); bg.width = W; bg.height = H; bg.position.set(X, Y);
    this.root.addChild(bg);
    // màn hình dài hoặc vuông hơn bản đồ: nối thêm mép soi gương bốn phía cho khỏi hở
    const mirror = (sx: number, sy: number, x: number, y: number) => { const e = new Sprite(image); e.width = W; e.height = H; e.scale.set(e.scale.x * sx, e.scale.y * sy); e.position.set(x, y); this.root.addChildAt(e, 0); };
    mirror(-1, 1, X, Y); mirror(-1, 1, X + W * 2, Y); mirror(1, -1, X, Y); mirror(1, -1, X, Y + H * 2);
    // tối dần ra ngoài mép tranh cho khuất chỗ soi gương
    const shade = new Graphics();
    for (let i = 0; i < 40; i++) for (const s of [-1, 1]) shade.rect(s < 0 ? X - 160 : X + W - 12 + i * 1.5, Y - H, 172 - i * 1.5, H * 3).fill({ color: 0x08090c, alpha: 0.028 });
    this.root.addChild(shade);
    const a = atlas('tram'), fx = atlas('fx');
    this.slot = o.slotAlt.findIndex(s => s);
    if (this.slot >= 0) {
      const b = this.barge = new Container();
      this.hull = new Sprite(); this.hullGlow = new Sprite(); this.hullGlow.blendMode = 'add'; this.hullGlow.alpha = 0.4; b.addChild(this.hull, this.hullGlow);
      this.setBarge({ ...o.slots[this.slot], dir: 0, go: 0 }, true);
      this.root.addChild(b);
    }
    this.root.addChild(this.bits.normal, this.bits.add);
    const s = this.station;
    const sh = fx.sprite('bong', false, s); sh.scale.set(2.5, 1.2); sh.position.set(0, 12); sh.alpha = 0.8;
    a.sprite('tram', false, s);
    this.stationLight = a.sprite('tram.den', true, s); this.stationLight.blendMode = 'add';
    s.position.copyFrom(plan.station); s.scale.set(plan.k ?? 1);
    if (plan.station2) {
      const o2 = new Container(), sh2 = fx.sprite('bong', false, o2); sh2.scale.set(2.5, 1.2); sh2.position.set(0, 12); sh2.alpha = 0.8;
      a.sprite('tram', false, o2); o2.position.copyFrom(plan.station2); o2.scale.set(plan.k ?? 1);
      this.standing.push({ view: o2, y: plan.station2.y + 14 });
    }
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
  setBarge(at: { x: number; y: number; dir: number; go: number }, instant = false) {
    if (!this.barge) return;
    this.at = at;
    if (instant) { this.barge.position.set(at.x, at.y); this.turn = at.dir; this.steer(); }
  }
  /** Mũi xà lan quay từ từ theo dòng kênh: chọn ảnh dựng sẵn gần góc nhất. */
  private steer() {
    const X = atlas('xalan'), G = X.meta.goc as number[], d = this.turn * 180 / Math.PI; let k = 0;
    for (let i = 1; i < G.length; i++) if (Math.abs(G[i] - d) < Math.abs(G[k] - d)) k = i;
    if (k === this.frame) return;
    this.frame = k; X.set(this.hull, `g${k}`); X.set(this.hullGlow, `g${k}.den`, true);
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
      // bám sát chỗ luật chơi báo, dập dềnh nhẹ; đang trôi thì đuôi kéo vệt nước, mũi rẽ sóng
      const b = this.barge, k = Math.min(1, dt * 10), q = this.at;
      b.x += (q.x - b.x) * k; b.y += (q.y + Math.sin(this.t * 1.5) * 0.7 - b.y) * k;
      this.turn += (q.dir - this.turn) * Math.min(1, dt * 2.5); this.steer();
      this.foamT -= dt;
      if (this.foamT <= 0 && dt > 0) {
        this.foamT = q.go ? 0.07 : 0.6;
        const c = Math.cos(this.turn), s = Math.sin(this.turn), r = Math.random, foam = (along: number, side: number, o: { life: number; push: number; from: number; to: number; alpha: number; rot?: number }) =>
          this.bits.put('xalan', 'bot', b.x + c * along - s * side, b.y + s * along + side + 10, false, { life: o.life, vx: c * o.push, vy: s * o.push + Math.sign(side) * (q.go ? 5 : 2), rot: this.turn + (o.rot ?? 0), from: o.from, to: o.to, alpha: o.alpha, fadeIn: 0.25, ky: 1 });
        if (q.go) {
          foam(-q.go * (56 + r() * 10), (r() - 0.5) * 26, { life: 2.2, push: -q.go * 5, from: 0.5, to: 1.5, alpha: 0.75 });
          this.bits.put('xalan', 'bot', b.x - q.go * c * 58, b.y - q.go * s * 58 + 10 + (r() - 0.5) * 14, false, { life: 1.4, vx: -q.go * c * 5, vy: -q.go * s * 5, rot: this.turn, from: 0.6, to: 1.8, alpha: 0.42, fadeIn: 0.2, ky: 1.5 });
          const side = r() < 0.5 ? -15 : 17; foam(q.go * (48 + r() * 8), side, { life: 1, push: -q.go * 16, from: 0.35, to: 0.8, alpha: 0.85, rot: q.go * Math.sign(side) * -0.35 });
        } else foam((r() - 0.5) * 90, 17, { life: 1.8, push: 0, from: 0.3, to: 0.6, alpha: 0.3 });
      }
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
