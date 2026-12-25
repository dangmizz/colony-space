// Tháp Drone (drone đậu trên giá, bay đi thả bom rồi về) và Barrack (cửa mở khi lính ra).

import { Container, Sprite } from 'pixi.js';
import { atlas } from './atlas';
import { glowAt } from './fx';
import { SpriteTower } from './tower';

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

interface Drone { c: Container; body: Sprite; bomb: Sprite; shadow: Sprite; pad: [number, number]; from: { x: number; y: number }; to: { x: number; y: number }; t: number; flight: number; ph: number; last: boolean }

/** Đèn thân nhịp nhẹ, dùng chung cho hai tháp không có đầu xoay. */
abstract class PadTower extends SpriteTower {
  protected lights(dt: number) {
    this.clock += dt;
    this.power += ((this.anim?.k === 'drop' ? 0 : 1) - this.power) * Math.min(1, dt * 12);
    this.baseLight.alpha = (0.32 + 0.2 * Math.sin(this.clock * 2.1)) * this.power;
  }
}

export class SpriteDroneTower extends PadTower {
  readonly air = new Container();
  private drones: Drone[] = [];
  private bombs: { s: Sprite; x: number; y0: number; y1: number; t: number; T: number }[] = [];
  /** Dạng cấp 4 đổi số drone: nhiều thì nhỏ lại, ít thì to ra. */
  private count = 0;
  private key = '1';
  /** Drone của Bầy Đàn đậu trong ô thì nhỏ, bay ra thì to lên. 0 = giữ nguyên cỡ. */
  private parked = 0;

  constructor(level = 1, form = '') {
    super(level, form);
    this.root.addChild(this.body, this.beam, this.bits.normal, this.bits.add);
    this.setLevel(level);
  }
  protected setLevel(level: number) {
    this.level = level;
    const a = atlas('drone'), n = this.key = this.look(k => k in a.meta.cap), own = n.startsWith('4');
    a.set(this.base, `${n}.than`); a.set(this.baseLight, `${n}.than.den`, true);
    for (const d of this.drones) { d.c.destroy({ children: true }); d.shadow.destroy(); }
    const pads = a.meta.cap[String(n)].cho as [number, number][], list = Array.from({ length: this.count || pads.length }, (_, i): [number, number] => { const p = pads[i % pads.length], r = Math.floor(i / pads.length); return [p[0] + (r % 2 ? 7 : 0) * r, p[1] - r * 9]; });
    this.parked = own ? 1 / (a.meta.cap[n].bay ?? 1) : 0;
    const size = own || !this.count ? 1 : this.count > 4 ? 0.62 : 1.35;
    this.drones = list.map((pad, i) => {
      const shadow = atlas('fx').sprite('bong', false, this.air); shadow.scale.set(0.17, 0.08); shadow.alpha = 0;
      const c = new Container(); this.air.addChild(c);
      const bomb = a.sprite(`${n}.bom`, false, c), body = a.sprite(`${n}.drone`, false, c);
      bomb.position.set(0, a.meta.cap[n].bomY ?? 5.6); c.scale.set(size);
      return { c, body, bomb, shadow, pad, from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, t: -1, flight: 0.9, ph: i * 2.1, last: true };
    });
    this.place(0);
  }

  setForm(drones: number) { if (drones !== this.count) { this.count = drones; this.setLevel(this.level); } }

  /** Cả đội bay cùng lúc, mỗi con một quả rồi về: dùng ở màn mở khoá tháp. */
  fire(at = { x: 90, y: 0 }, flight = 0.9) {
    this.drones.forEach((_, i) => this.bomb(i, { x: at.x + (i - (this.drones.length - 1) / 2) * 16, y: at.y + (i % 2) * 6 }, flight + (i % 4) * 0.05, true));
    return { x: 0, y: -30 };
  }
  /** Drone thứ i bay tới thả một quả, `flight` giây sau thì trúng. Quả cuối thì bay về, chưa phải thì lơ lửng chờ lệnh kế. */
  bomb(i: number, at: { x: number; y: number }, flight: number, last: boolean) {
    const d = this.drones[i];
    if (!d) return;
    if (d.t < 0) glowAt(this.bits, d.pad[0], d.pad[1], 14, 0.2, 0xffb347, 0.6);
    d.from = { x: d.c.x, y: d.c.y }; d.to = { x: at.x, y: at.y - 52 }; d.t = 0; d.flight = flight; d.last = last; d.bomb.visible = true;
  }
  home() { for (const d of this.drones) d.last = true; }

  private place(dt: number) {
    for (const d of this.drones) {
      const hover = Math.sin(this.clock * 5 + d.ph);
      if (d.t < 0) {
        d.c.position.set(d.pad[0], d.pad[1] + hover * 0.5 + this.body.y);
        d.c.rotation = 0; d.shadow.alpha = 0; if (this.parked) d.c.scale.set(this.parked);
        continue;
      }
      const was = d.t, out = d.flight * 0.68;
      d.t += dt;
      let x: number, y: number, lean: number;
      if (d.t < out) { const u = smooth(clamp(d.t / out)); x = d.from.x + (d.to.x - d.from.x) * u; y = d.from.y + (d.to.y - d.from.y) * u - Math.sin(u * Math.PI) * Math.min(12, Math.hypot(d.to.x - d.from.x, d.to.y - d.from.y) * 0.15); lean = Math.sin(u * Math.PI) * Math.sign(d.to.x - d.from.x) * 0.28; }
      else if (!d.last) { x = d.to.x; y = d.to.y; lean = 0; if (d.t > d.flight + 1.5) d.last = true; }
      else {
        const u = smooth(clamp((d.t - out - 0.08) / 0.8)); x = d.to.x + (d.pad[0] - d.to.x) * u; y = d.to.y + (d.pad[1] - d.to.y) * u - Math.sin(u * Math.PI) * 14; lean = Math.sin(u * Math.PI) * Math.sign(d.pad[0] - d.to.x) * 0.22;
        if (u >= 1) { d.t = -1; d.bomb.visible = true; }
      }
      if (was < out && d.t >= out) {
        d.bomb.visible = false;
        const s = atlas('drone').sprite(`${this.key}.bom`, false, this.air);
        this.bombs.push({ s, x: d.to.x, y0: d.to.y + 6, y1: d.to.y + 48, t: 0, T: d.flight - out });
      }
      d.c.position.set(x, y + hover * 0.8); d.c.rotation = lean;
      if (this.parked) { const near = clamp(Math.hypot(x - d.pad[0], y - d.pad[1]) / 40); d.c.scale.set(this.parked + (1 - this.parked) * near); }
      d.shadow.position.set(x, y + 52); d.shadow.alpha = 0.55;
    }
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]; b.t += dt; const u = b.t / b.T;
      b.s.position.set(b.x, b.y0 + (b.y1 - b.y0) * u * u); b.s.rotation += dt * 3;
      if (u >= 1) { b.s.destroy(); this.bombs.splice(i, 1); }
    }
  }

  update(dt: number) {
    this.lights(dt);
    this.runAnim(dt);
    this.air.alpha = this.body.visible ? this.body.alpha : 0;
    this.place(dt);
    this.bits.update(dt);
  }
}

export class SpriteBarrack extends PadTower {
  private door = 0;
  private shown = '';
  constructor(level = 1, form = '') {
    super(level, form);
    this.root.addChild(this.body, this.beam, this.bits.normal, this.bits.add);
    this.setLevel(level);
  }
  protected setLevel(level: number) { this.level = level; this.shown = ''; this.draw(); }
  private draw() {
    const n = `${this.look(k => `${k}.dong` in atlas('barrack').meta.frames)}.${this.door > 0 ? 'mo' : 'dong'}`;
    if (n === this.shown) return;
    this.shown = n;
    atlas('barrack').set(this.base, n); atlas('barrack').set(this.baseLight, `${n}.den`, true);
  }
  open() { if (this.door <= 0) glowAt(this.bits, 6, -14, 20, 0.3, 0x7fe4ff, 0.6); this.door = 1; }
  fire() { this.open(); return { x: 0, y: -14 }; }
  update(dt: number) {
    this.door = Math.max(0, this.door - dt);
    this.lights(dt);
    this.draw();
    this.runAnim(dt);
    this.bits.update(dt);
  }
}
