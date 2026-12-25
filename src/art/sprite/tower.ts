// Tháp bằng ảnh. TurretTower: thân, đầu 4 hướng (lật gương ra hướng trái), lớp đèn (Súng Máy, Frozen).
// Tháp Drone và Barrack ở pads.ts dùng chung phần rơi xuống, nâng cấp, tháo dỡ trong SpriteTower.
// Tám trạng thái: rơi xuống, nghỉ, bám mục tiêu, bắn giật, Nóng Nòng, nâng cấp, bị tắt, tháo dỡ.

import { ColorMatrixFilter, Container, Sprite } from 'pixi.js';
import conf from '../../data/thu1a.json';
import type { TowerArt } from '../types';
import { atlas, HeadMeta, TowerMeta } from './atlas';
import { Bits, dust, glowAt, quality, ring, smoke, sparks } from './fx';

const S = conf.states;
const DEG = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const outBack = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

interface Facing { head: string; flip: 1 | -1; angle: number }

/** Phần chung: thân và đèn, cột sáng, rơi xuống, nâng cấp, tháo dỡ. */
export abstract class SpriteTower implements TowerArt {
  readonly root = new Container();
  aim = 0.5;
  tracking = false;
  disabled = false;
  protected body = new Container();
  protected base = new Sprite(); protected baseLight = new Sprite();
  protected beam: Sprite;
  protected bits = new Bits();
  protected clock = Math.random() * 9;
  protected power = 1;
  protected anim: { k: 'drop' | 'upgrade' | 'sell'; t: number; next?: number; form?: string; mark?: number; T: number } | null = null;
  private white = new ColorMatrixFilter();

  constructor(public level = 1, protected form = '') {
    this.baseLight.blendMode = 'add';
    this.beam = atlas('fx').sprite('cot'); this.beam.blendMode = 'add'; this.beam.tint = 0xffc070; this.beam.visible = false;
    this.body.addChild(this.base, this.baseLight);
  }
  protected abstract setLevel(level: number): void;
  /** Tên bộ ảnh theo cấp: '1'..'3', '4a', '4b'; thiếu ảnh dạng thì dùng cấp 3. */
  protected look(has: (k: string) => boolean) { const k = `4${this.form}`; return this.level > 3 && has(k) ? k : String(Math.min(this.level, 3)); }
  /** Phần trên tháp cách chỗ của nó dy điểm (lúc rơi, lúc gập). */
  protected headOffset(_dy: number) {}
  protected get headY() { return -30; }
  abstract fire(at?: { x: number; y: number }, flight?: number): { x: number; y: number };
  abstract update(dt: number): void;

  drop(seconds = S.drop) { this.anim = { k: 'drop', t: 0, T: seconds }; this.power = 0; }
  upgrade(level: number, form = '') { this.anim = { k: 'upgrade', t: 0, next: level, form, T: S.upgrade }; }
  sell() { this.anim = { k: 'sell', t: 0, T: S.sell }; }
  /** Đang rơi hoặc đang tháo thì không bắn; nâng cấp vẫn bắn. */
  get canFire() { return !this.disabled && this.anim?.k !== 'drop' && this.anim?.k !== 'sell'; }
  get gone() { return this.anim?.k === 'sell' && this.anim.t >= this.anim.T; }

  protected runAnim(dt: number) {
    const a = this.anim, b = this.body;
    let glow = 0;
    this.beam.visible = false;
    b.scale.set(1); b.alpha = 1; b.y = 0; b.visible = true;
    if (!a) { this.setGlow(0); return; }
    a.t += dt;
    const T = a.T;
    if (a.k === 'drop') {
      const u = clamp(a.t / (T * 0.55)), h = clamp((a.t - T * 0.3) / (T * 0.5));
      b.y = -190 * (1 - u * u);
      this.showBeam(0.6 * (1 - u), 0.7);
      if (u >= 1 && !a.mark) { a.mark = 1; dust(this.bits, 0, 4); }
      this.headOffset(-120 * (1 - h * h));
      if (h >= 1 && a.mark === 1) { a.mark = 2; sparks(this.bits, 0, this.headY + 6, 10, 110); glowAt(this.bits, 0, this.headY, 40, 0.25); }
      const sq = clamp((a.t - T * 0.55) / 0.12); if (u >= 1 && sq < 1) b.scale.set(1 + 0.08 * Math.sin(sq * Math.PI), 1 - 0.1 * Math.sin(sq * Math.PI));
      if (a.t >= T) this.anim = null;
    } else if (a.k === 'upgrade') {
      const half = T * 0.45;
      this.showBeam(clamp(a.t / 0.1) * clamp((T - a.t) / 0.2), 1);
      if (a.t < half) { glow = (a.t / half) ** 2; if (Math.random() < dt * 40 * quality.amount) this.rise(); }
      else {
        if (!a.mark) { a.mark = 1; this.form = a.form!; this.setLevel(a.next!); ring(this.bits, 0, 2, 52, 0.45, 0xffc070); sparks(this.bits, 0, -30, 14, 170); }
        const u = clamp((a.t - half) / (T - half)); b.scale.set(0.86 + 0.14 * outBack(u)); glow = 1 - clamp(u * 1.6);
      }
      if (a.t >= T) this.anim = null;
    } else {
      const u = clamp(a.t / T), fold = clamp(u / 0.35), fly = clamp((u - 0.3) / 0.7);
      if (!a.mark) { a.mark = 1; dust(this.bits, 0, 4); }
      b.scale.set(1 - 0.25 * fold - 0.35 * fly, 1 - 0.32 * fold - 0.2 * fly);
      this.headOffset(fold * 9);
      b.y = -230 * fly * fly; b.alpha = 1 - clamp((fly - 0.6) / 0.4); glow = 0.6 * fly;
      this.showBeam(clamp(u * 5) * clamp((1 - u) * 3), 0.8);
      if (u >= 1) b.visible = false;
    }
    this.setGlow(glow);
  }
  private rise() { this.bits.put('fx', 'quang', (Math.random() - 0.5) * 40, 4 + Math.random() * 6, true, { life: 0.45, vy: -110 - Math.random() * 80, from: 0.1, to: 0.05, ky: 4, tint: 0xffc070 }); }
  private showBeam(alpha: number, w: number) {
    this.beam.visible = alpha > 0.01; this.beam.alpha = alpha * 0.75;
    this.beam.scale.set(1.5 * w / 3, 8 / 3); this.beam.y = 6 - 62 * 8 / 3;
  }
  private setGlow(g: number) {
    if (g < 0.01) { if (this.body.filters) this.body.filters = null as any; return; }
    const k = 1 - g * 0.6;
    this.white.matrix = [k, 0, 0, 0, g * 0.95, 0, k, 0, 0, g * 0.86, 0, 0, k, 0, g * 0.68, 0, 0, 0, 1, 0];
    if (!this.body.filters) this.body.filters = [this.white];
  }
}

/** Tháp có đầu xoay: Súng Máy (sungmay), Frozen (frozen), Laser Gun (laser). */
export class TurretTower extends SpriteTower {
  heat = 0;
  /** Tên trạng thái đang chạy, để trang thử hiện ra. */
  state = 'nghỉ';
  private twist = new Container();   // xoay bù quanh cổ
  private mirror = new Container();  // lật gương
  private head = new Sprite(); private headLight = new Sprite(); private headHeat = new Sprite();
  private flash: Sprite;
  private meta!: TowerMeta;
  private key = '1';
  private faces: Facing[] = [];
  private face!: Facing;
  private shown = 0.5;
  private recoil = 0; private flashT = 0; private since = 99; private burst = 0; private barrel = 0;
  private steamT = 0; private droop = 0; private zapT = 0;

  constructor(level = 1, private kind: 'sungmay' | 'frozen' | 'laser' | 'laserbeam' | 'shockwave' | 'tesla' = 'sungmay', form = '') {
    super(level, form);
    const fx = atlas('fx');
    for (const s of [this.headLight, this.headHeat]) s.blendMode = 'add';
    this.headHeat.tint = 0xff4a12;
    this.mirror.addChild(this.head, this.headHeat, this.headLight);
    this.flash = fx.sprite('chop0'); this.flash.blendMode = 'add'; this.flash.visible = false;
    this.twist.addChild(this.mirror);
    this.body.addChild(this.twist);
    this.root.addChild(this.body, this.beam, this.bits.normal, this.bits.add, this.flash);
    this.setLevel(level);
  }

  protected setLevel(level: number) {
    const a = atlas(this.kind);
    this.level = level; this.key = this.look(k => k in a.meta.cap);
    this.meta = a.meta.cap[this.key];
    a.set(this.base, `${this.key}.than`); a.set(this.baseLight, `${this.key}.than.den`, true);
    this.twist.position.set(...this.meta.pivot);
    this.faces = [];
    for (const [head, m] of Object.entries(this.meta.dau) as [string, HeadMeta][]) {
      this.faces.push({ head, flip: 1, angle: m.goc * DEG });
      if (Math.abs(m.goc) !== 90) this.faces.push({ head, flip: -1, angle: wrap(Math.PI - m.goc * DEG) });
    }
    this.twist.visible = this.faces.length > 0; // Trường Tĩnh Lặng không có đầu xoay
    if (this.faces.length) this.pickFace(true);
  }

  private pickFace(force = false) {
    let best = this.faces[0], bd = 9;
    for (const f of this.faces) {
      const same = !force && this.face && f.head === this.face.head && f.flip === this.face.flip;
      const d = Math.abs(wrap(this.shown - f.angle)) - (same ? 7 * DEG : 0); // giữ hướng cũ một chút, khỏi nhấp nháy ở ranh giới
      if (d < bd) { bd = d; best = f; }
    }
    if (!force && this.face === best) return;
    this.face = best;
    const a = atlas(this.kind), n = `${this.key}.${best.head}`;
    a.set(this.head, n); a.set(this.headLight, `${n}.den`, true);
    if (this.kind === 'sungmay') a.set(this.headHeat, `${n}.nong`, true);
    this.mirror.scale.x = best.flip;
  }

  muzzle(i = 0) {
    const m = this.meta.dau[this.face.head].nong[i % this.meta.dau[this.face.head].nong.length], r = this.twist.rotation, x = m[0] * this.face.flip, y = m[1];
    return { x: this.meta.pivot[0] + x * Math.cos(r) - y * Math.sin(r), y: this.meta.pivot[1] + x * Math.sin(r) + y * Math.cos(r) };
  }
  /** Điểm giữa đầu tháp, dùng để tính góc nhắm. */
  get aimPoint() { return { x: this.meta.pivot[0], y: this.meta.pivot[1] - 8 }; }

  fire(): { x: number; y: number } {
    if (!this.faces.length && (this.kind === 'shockwave' || this.kind === 'tesla')) {
      const [x, y] = this.meta.pivot; this.since = 0; this.recoil = 1;
      glowAt(this.bits, x, y, 24 + this.level * 4, 0.22, 0xb07aff, 0.9);
      if (this.kind === 'shockwave') { atlas('fx4').set(this.flash, 'cham'); this.flash.scale.set(0.42, 0.3); this.flashT = 0.12; this.flash.position.set(0, 2); this.flash.rotation = 0; dust(this.bits, 0, 6); }
      return { x, y };
    }
    if (!this.faces.length) { this.since = 0; this.recoil = 1; return { x: this.meta.pivot[0], y: this.meta.pivot[1] }; }
    // Cảnh trận cũ đặt góc rồi bắn ngay: quay thẳng tới hướng đó.
    if (Math.abs(wrap(this.aim - this.shown)) > 0.35) { this.shown = this.aim; this.pose(); }
    this.barrel = (this.barrel + 1) % 12; this.recoil = 1; this.flashT = S.flash; this.since = 0;
    const m = this.muzzle(this.barrel), k = [0.5, 0.56, 0.68, 0.8][this.level - 1] ?? 0.6;
    if (this.kind === 'laserbeam') { glowAt(this.bits, m.x, m.y, 13 + this.level * 2, 0.12, 0x2bf5a6, 0.5); this.recoil = 0; this.flashT = 0; return m; }
    if (this.kind === 'laser') {
      atlas('fx3').set(this.flash, 'chop'); this.flash.scale.set(0.2 + this.level * 0.03); this.flashT = 0.16;
      this.flash.position.set(m.x, m.y); this.flash.rotation = this.shown;
      glowAt(this.bits, m.x, m.y, 22 + this.level * 4, 0.2, 0x2bf5a6, 0.85);
      return m;
    }
    if (this.kind === 'frozen') {
      atlas('fx2').set(this.flash, 'phun'); this.flash.scale.set(0.24, 0.26); this.flashT = 0.12;
      this.flash.position.set(m.x, m.y); this.flash.rotation = this.shown;
      glowAt(this.bits, m.x, m.y, 20, 0.14, 0x7fe4ff, 0.75);
      this.bits.put('fx2', 'may', m.x, m.y, false, { life: 0.5, from: 0.15, to: 0.35, alpha: 0.35, vx: Math.cos(this.shown) * 22, vy: Math.sin(this.shown) * 16 });
      return m;
    }
    atlas('fx').set(this.flash, `chop${Math.floor(Math.random() * 3)}`);
    this.flash.scale.set(this.flash.scale.x * k * (0.85 + Math.random() * 0.3), this.flash.scale.y * k);
    // Phòng Không chĩa nòng lên trời nên lửa cũng hắt lên
    this.flash.position.set(m.x, m.y); this.flash.rotation = this.key === '4b' ? Math.atan2(Math.sin(this.shown) - 1, Math.cos(this.shown)) : this.shown;
    glowAt(this.bits, m.x, m.y, 15 + this.level * 3, 0.09, 0xffb347, 0.75);
    if (Math.random() < 0.22) smoke(this.bits, m.x, m.y - 1, { size: 4, light: true, spread: 1, up: 10 });
    return m;
  }

  drop(seconds?: number) { super.drop(seconds); this.heat = 0; }
  protected headOffset(dy: number) { this.twist.y += this.anim?.k === 'drop' ? this.meta.pivot[1] + dy - this.twist.y : dy; }
  protected get headY() { return this.meta.pivot[1]; }

  private pose() {
    if (!this.faces.length) return;
    this.pickFace();
    const over = wrap(this.shown - this.face.angle);
    this.twist.rotation = clamp(over, -S.maxTwist * DEG, S.maxTwist * DEG) * S.twistShown + this.droop * 0.2 * this.face.flip;
  }

  update(dt: number) {
    this.clock += dt; this.since += dt;
    // ngắm: nghỉ thì lia nhẹ quanh hướng cũ
    const idle = !this.tracking && this.since > 1.2;
    const goal = this.disabled ? this.shown : idle ? this.aim + Math.sin(this.clock * 0.8) * 0.3 : this.aim;
    const diff = wrap(goal - this.shown), step = (idle ? 1.6 : S.turnSpeed) * dt;
    this.shown = wrap(this.shown + clamp(diff, -step, step));
    this.droop += ((this.disabled ? 1 : 0) - this.droop) * Math.min(1, dt * 7);
    this.power += ((this.disabled || this.anim?.k === 'drop' ? 0 : 1) - this.power) * Math.min(1, dt * 12);

    // bắn, giật, nóng nòng
    this.recoil = Math.max(0, this.recoil - dt / S.recoil);
    this.flashT -= dt; this.flash.visible = this.flashT > 0;
    this.burst = this.since < 0.6 ? this.burst + dt : 0;
    if (this.kind !== 'sungmay') this.heat = 0;
    else if (this.burst > S.heatAfter) this.heat = Math.min(1, this.heat + dt * 0.45);
    else if (this.since > 0.5) this.heat = Math.max(0, this.heat - dt * 0.35);
    this.steamT -= dt;
    if (this.heat > 0.2 && this.since > 0.4 && this.steamT <= 0 && this.faces.length) { this.steamT = 0.09; const m = this.muzzle(Math.random() < 0.5 ? 0 : 1); smoke(this.bits, m.x, m.y, { size: 6, light: true, spread: 2, up: 26 }); }

    this.pose();
    const kick = this.recoil * S.recoilPoints;
    this.twist.position.set(this.meta.pivot[0] - Math.cos(this.shown) * kick, this.meta.pivot[1] - Math.sin(this.shown) * kick * 0.8 + this.droop * 2);

    const breath = (0.32 + 0.2 * Math.sin(this.clock * 2.1)) * this.power;
    this.baseLight.alpha = this.faces.length ? breath : breath * 1.5 + this.recoil * 0.3; // khối băng thở sáng rõ hơn
    this.headLight.alpha = breath + this.recoil * 0.35 * this.power;
    if (this.power < 0.5) for (const s of [this.baseLight, this.headLight]) { s.blendMode = 'normal'; s.tint = 0x1c1714; s.alpha = 1 - this.power * 2; } // mất điện: che tối các khe đèn
    else for (const s of [this.baseLight, this.headLight]) { s.blendMode = 'add'; s.tint = 0xffffff; }
    this.headHeat.alpha = this.heat * (0.85 + 0.15 * Math.sin(this.clock * 28));
    this.headHeat.visible = this.heat > 0.02;
    const dim = 0.52 + 0.48 * this.power, g = Math.round(255 * dim);
    this.base.tint = this.head.tint = (g << 16) | (g << 8) | Math.min(255, g + (1 - this.power) * 14);

    if (this.disabled) {
      this.zapT -= dt;
      if (this.zapT <= 0) {
        this.zapT = 0.12 + Math.random() * 0.35;
        const x = (Math.random() - 0.5) * 24, y = -20 - Math.random() * 26;
        this.bits.put('fx', `tia${Math.floor(Math.random() * 3)}`, x, y, true, { life: 0.12, from: 0.3, to: 0.5, rot: Math.random() * 6, tint: 0xb9a0ff });
        glowAt(this.bits, x, y, 9, 0.1, 0xb07aff, 0.7);
      }
    }
    this.runAnim(dt);
    this.bits.update(dt);
    this.state = this.anim ? { drop: 'rơi xuống', upgrade: 'nâng cấp', sell: 'tháo dỡ' }[this.anim.k]
      : this.disabled ? 'bị tắt' : this.heat > 0.25 && this.since < 0.5 ? 'Nóng Nòng' : this.since < 0.4 ? 'bắn' : this.tracking ? 'bám mục tiêu' : 'nghỉ';
  }

}

export class SpriteMachineGun extends TurretTower { constructor(level = 1, form = '') { super(level, 'sungmay', form); } }
export class SpriteFrozen extends TurretTower { constructor(level = 1, form = '') { super(level, 'frozen', form); } }
export class SpriteLaserBeam extends TurretTower { constructor(level = 1, form = '') { super(level, 'laserbeam', form); } }
export class SpriteShockwave extends TurretTower { constructor(level = 1, form = '') { super(level, 'shockwave', form); } }
export class SpriteTesla extends TurretTower { constructor(level = 1, form = '') { super(level, 'tesla', form); } }
export class SpriteLaserGun extends TurretTower { constructor(level = 1, form = '') { super(level, 'laser', form); } }
