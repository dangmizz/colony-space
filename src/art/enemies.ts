// Địch Thép Hoang vùng Đồng Bằng Muối: vuông vức, vỏ tím gỉ, mắt đỏ. Không bao giờ dùng trắng hay cam.
// Bọ Gỉ (cơ bản), Chuột Máy (nhanh, thấp), Xe Ủi (giáp, to, chậm). Chết thì vỡ thành linh kiện.

import { Container, Graphics } from 'pixi.js';
import { ink, P } from './palette';
import { HitCold, iceCrust } from './parts';
import type { ActorArt, FxArt } from './types';

abstract class RobotBase implements ActorArt {
  readonly root = new Container();
  protected flip = new Container();
  protected body = new Container();
  protected fx: HitCold;
  protected ice: Graphics;
  protected t = Math.random() * 10;
  protected atkT = 0;
  facing = 1;
  moving = true;

  constructor(iceW: number, iceH: number, shadowW: number) {
    const shadow = new Graphics();
    shadow.ellipse(0, 1, shadowW, shadowW * 0.33).fill({ color: P.ink, alpha: 0.28 });
    this.root.addChild(this.flip);
    this.flip.addChild(shadow, this.body);
    this.fx = new HitCold([this.body]);
    this.ice = iceCrust(iceW, iceH);
  }
  attack() { this.atkT = 0.3; }
  hit() { this.fx.hit(); }
  setCold(on: boolean) { this.fx.setCold(on); this.ice.visible = on; }
  update(dt: number) {
    // Đang lạnh thì cử động chậm lại.
    const k = this.fx.isCold ? 0.6 : 1;
    this.t += dt * k;
    this.atkT = Math.max(0, this.atkT - dt);
    this.flip.scale.x = this.facing < 0 ? -1 : 1;
    this.animate(dt);
    // đòn cắn/húc: nhào tới trước
    const a = this.atkT > 0 ? Math.sin((1 - this.atkT / 0.3) * Math.PI) : 0;
    this.body.x = a * 3;
    this.fx.update(dt);
  }
  protected abstract animate(dt: number): void;
}

export class BoGiArt extends RobotBase {
  private legs: Container[] = [];
  private eyeGlow = new Graphics();

  constructor() {
    super(24, 22, 14);
    const legXs = [-7, 0, 7];
    for (const front of [false, true]) {
      for (const x of legXs) {
        const leg = new Container();
        const g = new Graphics();
        g.moveTo(0, 0).lineTo(3.5, 2.5).lineTo(4, 5.5).stroke({ width: 4.6, color: P.ink, cap: 'round', join: 'round' });
        g.moveTo(0, 0).lineTo(3.5, 2.5).lineTo(4, 5.5).stroke({ width: 2.2, color: front ? P.steelHi : P.steel, cap: 'round', join: 'round' });
        leg.addChild(g);
        leg.position.set(x + (front ? 1 : -1), front ? -6 : -8);
        this.legs.push(leg);
        if (!front) this.body.addChild(leg);
      }
    }
    const g = new Graphics();
    g.roundRect(-12, -14, 22, 11, 2.5).fill(P.robotLo).stroke(ink(2.5));
    g.roundRect(-12, -20, 22, 10, 2.5).fill(P.robot).stroke(ink(2.5));
    g.moveTo(-1, -19.5).lineTo(-1, -10.5).stroke(ink(1.6));
    g.roundRect(-10, -18.5, 7, 2, 1).fill(P.robotHi);
    g.roundRect(1, -18.5, 7, 2, 1).fill(P.robotHi);
    g.poly([-9, -12, -5, -13, -4, -8, -8, -7]).fill(P.rust);
    g.poly([4, -14, 8, -13, 7, -9, 3, -10]).fill(P.rust);
    for (const x of [-9, -3, 3]) g.circle(x, -6.5, 1).fill(P.ink);
    g.roundRect(7, -16, 9, 11, 2).fill(P.robotLo).stroke(ink(2.5));
    g.roundRect(9.5, -13.5, 5.5, 5, 1.2).fill(P.eye).stroke(ink(1.4));
    g.rect(10.5, -12.8, 2, 1.6).fill(P.eyeHi);
    g.moveTo(8, -16).lineTo(6, -22).lineTo(9, -24).stroke(ink(1.6));
    g.circle(9, -24.5, 1.6).fill(P.eye).stroke(ink(1));
    this.eyeGlow.roundRect(8.5, -14.5, 7.5, 7, 2).fill({ color: P.eye, alpha: 0.5 });
    this.body.addChild(g, this.eyeGlow);
    this.fx.track(this.body, g);
    for (const leg of this.legs.slice(3)) this.body.addChild(leg);
    this.body.addChild(this.ice);
  }

  protected animate() {
    const s = this.moving ? 16 : 3;
    this.legs.forEach((leg, i) => {
      const ph = (i % 3) * 2.1 + (i >= 3 ? Math.PI : 0);
      leg.rotation = Math.sin(this.t * s + ph) * (this.moving ? 0.45 : 0.08);
    });
    this.body.y = this.moving ? -Math.abs(Math.sin(this.t * s)) * 1.2 : 0;
    this.body.rotation = this.moving ? Math.sin(this.t * s * 0.5) * 0.03 : 0;
    this.eyeGlow.alpha = 0.4 + Math.sin(this.t * 6) * 0.3;
  }
}

export class ChuotMayArt extends RobotBase {
  private wheels: Container[] = [];
  private tail = new Graphics();
  private ears = new Container();

  constructor() {
    super(22, 16, 13);
    this.body.addChild(this.tail);
    for (const x of [-8, 6]) {
      const w = new Container();
      const g = new Graphics();
      g.circle(0, 0, 3.6).fill(P.steelLo).stroke(ink(1.8));
      g.moveTo(-2.4, 0).lineTo(2.4, 0).moveTo(0, -2.4).lineTo(0, 2.4).stroke({ width: 1.2, color: P.steelHi });
      w.addChild(g);
      w.position.set(x, -3.5);
      this.wheels.push(w);
      this.body.addChild(w);
    }
    const g = new Graphics();
    // thân dài thấp, mũi nhọn phía trước
    g.poly([-13, -6, -13, -13, -6, -16, 6, -16, 13, -11, 16, -8, 13, -5]).fill(P.robotLo).stroke(ink(2.4));
    g.poly([-13, -13, -6, -16, 6, -16, 13, -11, 4, -11, -6, -11]).fill(P.robot).stroke(ink(2));
    g.roundRect(-9, -15, 9, 2, 1).fill(P.robotHi);
    g.poly([-4, -9, 2, -10, 3, -6, -3, -6]).fill(P.rust);
    // mắt đỏ dài ở mũi
    g.roundRect(8, -11, 6, 3.2, 1.2).fill(P.eye).stroke(ink(1.2));
    g.rect(9, -10.5, 2, 1.2).fill(P.eyeHi);
    this.body.addChild(g);
    this.fx.track(this.body, g);
    // tai là hai đĩa ăng-ten
    const e = new Graphics();
    for (const x of [-5, 1]) {
      e.moveTo(x, -16).lineTo(x - 1, -19).stroke(ink(1.4));
      e.ellipse(x - 1.5, -21, 3, 2.4).fill(P.robotHi).stroke(ink(1.6));
    }
    this.ears.addChild(e);
    this.body.addChild(this.ears, this.ice);
  }

  protected animate() {
    for (const w of this.wheels) w.rotation = this.moving ? this.t * 18 : 0;
    this.body.y = this.moving ? Math.sin(this.t * 30) * 0.5 : 0;
    this.ears.y = this.moving ? Math.sin(this.t * 15) * 0.8 : 0;
    const sw = Math.sin(this.t * (this.moving ? 14 : 3)) * 3;
    this.tail.clear();
    this.tail.moveTo(-12, -8).quadraticCurveTo(-19, -6 + sw, -23, -10 - sw).stroke({ width: 3.6, color: P.ink, cap: 'round' });
    this.tail.moveTo(-12, -8).quadraticCurveTo(-19, -6 + sw, -23, -10 - sw).stroke({ width: 1.6, color: P.steelHi, cap: 'round' });
  }
}

export class XeUiArt extends RobotBase {
  private tread = new Graphics();
  private blade = new Container();
  private smokeC = new Container();
  private puffs: { g: Graphics; life: number }[] = [];
  private smokeT = 0;

  constructor() {
    super(34, 34, 20);
    const g = new Graphics();
    // xích
    g.roundRect(-17, -10, 32, 11, 5).fill(P.steelLo).stroke(ink(2.4));
    for (const x of [-11, -3, 5]) g.circle(x, -4.5, 3).fill(P.steel).stroke(ink(1.4));
    this.body.addChild(g);
    this.body.addChild(this.tread);
    // thân
    const b = new Graphics();
    b.roundRect(-16, -27, 28, 18, 3).fill(P.robotLo).stroke(ink(2.5));
    b.roundRect(-16, -33, 28, 9, 3).fill(P.robot).stroke(ink(2.5));
    b.roundRect(-13, -31.5, 10, 2.2, 1).fill(P.robotHi);
    // tấm giáp đinh tán
    b.roundRect(-13, -23, 13, 11, 2).fill(P.robot).stroke(ink(1.8));
    for (const [x, y] of [[-11, -21], [-2, -21], [-11, -14], [-2, -14]]) b.circle(x, y, 1).fill(P.ink);
    b.poly([2, -22, 9, -24, 10, -16, 4, -14]).fill(P.rust);
    // buồng lái + khe mắt đỏ
    b.roundRect(-3, -40, 13, 9, 2).fill(P.robotLo).stroke(ink(2.2));
    b.roundRect(0, -37.5, 9, 3, 1).fill(P.eye).stroke(ink(1.2));
    b.rect(1, -37, 3, 1.2).fill(P.eyeHi);
    // ống xả
    b.roundRect(-14, -42, 4, 10, 1.5).fill(P.steel).stroke(ink(1.6));
    this.body.addChild(b);
    this.fx.track(this.body, b);
    // lưỡi ủi
    const bl = new Graphics();
    bl.moveTo(10, -18).lineTo(16, -14).stroke({ width: 4, color: P.ink, cap: 'round' });
    bl.poly([15, -26, 21, -24, 22, 0, 16, 2]).fill(0x8e96a3).stroke(ink(2.4));
    bl.poly([16, -24, 19, -23, 19.5, -2, 16.5, -1]).fill(0xb3bac4);
    for (const y of [-20, -12, -4]) bl.circle(18, y, 1).fill(P.ink);
    this.blade.addChild(bl);
    this.body.addChild(this.blade, this.ice, this.smokeC);
  }

  protected animate(dt: number) {
    this.body.y = this.moving ? Math.sin(this.t * 40) * 0.4 : 0;
    this.blade.y = this.moving ? Math.sin(this.t * 6) * 0.8 : 0;
    // vệt xích chạy
    this.tread.clear();
    const off = this.moving ? (this.t * 30) % 6 : 0;
    for (let x = -15 + off; x < 13; x += 6) this.tread.moveTo(x, 0).lineTo(x + 2, 0);
    this.tread.stroke({ width: 1.6, color: P.steelHi });
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.35;
      const p = new Graphics();
      p.circle(0, 0, 2.5).fill({ color: 0x6e6478, alpha: 0.8 });
      p.position.set(-12, -44);
      this.smokeC.addChild(p);
      this.puffs.push({ g: p, life: 1 });
    }
    for (const p of this.puffs) { p.life -= dt; p.g.y -= 14 * dt; p.g.x -= 4 * dt; p.g.alpha = p.life * 0.8; p.g.scale.set(1 + (1 - p.life) * 1.8); }
    this.puffs = this.puffs.filter(p => { if (p.life > 0) return true; p.g.destroy(); return false; });
  }
}

/** Mảnh vỡ robot: tự bay, rơi, nảy và mờ dần. size: 1 = cỡ Bọ Gỉ. */
export class RobotDebris implements FxArt {
  readonly root = new Container();
  private parts: { g: Graphics; vx: number; vy: number; vr: number; z: number; vz: number }[] = [];
  private life = 1.3;
  private puff = new Graphics();

  constructor(size = 1) {
    const mk = (draw: (g: Graphics) => void) => {
      const g = new Graphics();
      draw(g);
      g.scale.set(size);
      this.root.addChild(g);
      const a = Math.random() * Math.PI * 2;
      this.parts.push({ g, vx: Math.cos(a) * (25 + Math.random() * 30) * size, vy: Math.sin(a) * 10, vr: (Math.random() - 0.5) * 14, z: 10 * size, vz: 60 + Math.random() * 50 });
    };
    this.puff.circle(0, -10 * size, 14 * size).fill({ color: P.flash, alpha: 0.9 }).stroke({ width: 2.5, color: P.ink, alpha: 0.5 });
    this.root.addChild(this.puff);
    mk(g => g.roundRect(-6, -4, 11, 8, 2).fill(P.robot).stroke(ink(2)));
    mk(g => g.roundRect(-5, -4, 10, 8, 2).fill(P.robotLo).stroke(ink(2)));
    mk(g => { g.roundRect(-4.5, -5, 9, 10, 2).fill(P.robotLo).stroke(ink(2)); g.rect(-1.5, -2, 4, 3.5).fill(P.eye); });
    const bolts = size > 1.2 ? 5 : 3;
    for (let i = 0; i < bolts; i++) mk(g => { g.circle(0, 0, 2.2).fill(P.steelHi).stroke(ink(1.4)); g.rect(-0.4, -1.4, 0.8, 2.8).fill(P.ink); });
    mk(g => g.moveTo(-4, 0).lineTo(4, 0).stroke({ width: 3, color: P.steel, cap: 'round' }));
  }

  update(dt: number): boolean {
    this.life -= dt;
    const k = 1 - this.life / 1.3;
    this.puff.scale.set(0.6 + k * 1.6);
    this.puff.alpha = Math.max(0, 1 - k * 4);
    for (const p of this.parts) {
      p.vz -= 260 * dt;
      p.z += p.vz * dt;
      if (p.z < 0) { p.z = 0; p.vz = -p.vz * 0.35; p.vx *= 0.6; p.vr *= 0.6; }
      p.g.x += p.vx * dt;
      p.g.y += p.vy * dt;
      p.g.pivot.y = p.z / p.g.scale.y;
      p.g.rotation += p.vr * dt;
    }
    this.root.alpha = Math.min(1, this.life / 0.4);
    return this.life > 0;
  }
}
