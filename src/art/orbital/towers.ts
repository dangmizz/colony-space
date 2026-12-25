// Năm tháp Orbital, mỗi tháp 3 cấp (cấp 4 rẽ nhánh làm sau).
//   Pulse  = Súng Máy   · hổ phách  · đạn năng lượng liên thanh
//   Mortar = Tháp Pháo  · cam lửa   · đạn cầu vồng, nổ diện rộng
//   Arc    = Tesla      · tím       · sét nhảy mục tiêu
//   Cryo   = Frozen     · bạc hà    · phun băng làm chậm
//   Rail   = Laser Gun  · hồng đỏ   · tia xuyên thẳng
// Gốc toạ độ = tâm ô tháp. Cùng kiểu TowerArt với bộ hình cũ, nên thay bằng một dòng ở registry.ts.

import { Container, Graphics } from 'pixi.js';
import type { TowerArt } from '../types';
import { Particles, smokePuff } from './fx';
import { antenna, block, bolt, cham, column, GUN, glow, glowEllipse, headPoint, headPose, O, plate, plinth, strip, strokePath, TAN, tube } from './kit';

const addG = () => { const g = new Graphics(); g.blendMode = 'add'; return g; };

abstract class OrbitalTower implements TowerArt {
  readonly root = new Container();
  aim = 0;
  protected t = Math.random() * 10;
  protected body = new Graphics();
  protected bodyGlow = addG();
  protected head = new Container();
  protected parts = new Particles();
  protected pose = headPose(0);
  constructor(protected level: number, protected pivotY: number) {
    this.head.y = pivotY;
    this.root.addChild(this.body, this.bodyGlow, this.head, this.parts.root);
  }
  abstract fire(): { x: number; y: number };
  protected turn(maxTilt = 0.5) {
    this.pose = headPose(this.aim, maxTilt);
    this.head.scale.x = this.pose.flip;
    this.head.rotation = this.pose.rot;
  }
  protected toRoot(lx: number, ly: number) { return headPoint(0, this.pivotY, this.pose, lx, ly); }
  update(dt: number) { this.t += dt; this.parts.update(dt); }
}

// ======================================================================
// PULSE — Súng Máy
// ======================================================================
export class PulseArt extends OrbitalTower {
  private rear = new Container();
  private front = new Container();
  private flash = addG();
  private heatG = addG();
  private recoil = 0;
  private flashLife = 0;
  private side = 1;
  private heat = 0;
  private L: number;

  constructor(level = 1) {
    super(level, -25);
    const g = this.body, gl = this.bodyGlow;
    plinth(g, gl, { rx: 22, ry: 10, h: 9, panels: 7 });
    column(g, -9, -18, 8, 3.6, GUN);
    g.ellipse(0, -18, 11, 4.6).fill(O.tan).stroke({ width: 1.2, color: O.line });
    g.ellipse(0, -18.6, 8, 3).fill(O.tanHi);
    if (level >= 2) for (const sx of [-1, 1]) block(g, sx * 15 - 3, -16, 6, 7, 2, TAN, 1.5);

    this.L = level === 1 ? 17 : level === 2 ? 19 : 22;
    const L = this.L;
    // nòng sau (khuất)
    const r = new Graphics();
    tube(r, 3, -4, L, 2.3, O.gunLo, O.gun, O.gunDeep);
    r.roundRect(3 + L - 4, -6.8, 5, 5.6, 1).fill(O.gunDeep).stroke({ width: 1, color: O.line });
    this.rear.addChild(r);

    const h = new Graphics(), hg = addG();
    block(h, -17, -4, 5, 8, 3, GUN, 1.5);                 // nắp sau
    block(h, -14, -6, 21, 12, 5, TAN, 3);                // thân đầu
    h.poly(cham(-11, -0.5, 15, 5, 1.5)).fill(O.gunLo);
    strip(h, -9, 1, 9, 2.2, O.amber, O.amberHi, hg);
    h.circle(4, -2.5, 1.6).fill(O.gunDeep);
    plate(h, [-13, -11, -2, -11, 0, -8, -14, -8], O.tanHi);
    antenna(h, hg, -10, -11, 7);
    antenna(h, hg, -6, -11, 5);
    if (level >= 2) {
      block(h, -12, -17, 9, 5, 2, TAN, 1.5);           // ụ phát phụ
      strip(h, -10, -14.5, 5, 1.8, O.amber, O.amberHi, hg);
      block(h, -13, 5, 12, 5, 1.5, GUN, 1.5);          // hộp năng lượng dưới
      strip(h, -11, 7, 8, 1.6, O.amber, O.amberHi, hg);
    }
    if (level >= 3) {
      plate(h, [-16, -6, -14, -9, -6, -9, -6, 7, -16, 7], O.tanLo, false);
      for (let i = 0; i < 3; i++) strip(h, -14.5 + i * 2.8, -5, 1.4, 9, O.amber, O.amberHi, hg);
    }

    // nòng trước
    const f = new Graphics();
    tube(f, 3, 2, L, 2.6, O.gun, O.gunHi, O.gunDeep);
    f.roundRect(3 + L - 4, -1, 5, 6, 1).fill(O.gunLo).stroke({ width: 1, color: O.line });
    if (level >= 3) {
      // ống tản nhiệt có khe sáng
      block(f, 6, -6.5, L * 0.55, 11, 2, GUN, 2);
      for (let i = 0; i < 4; i++) this.heatG.roundRect(8 + i * (L * 0.12), -4.5, 1.6, 8, 0.8).fill(O.amber);
    }
    glow(hg, 3 + L, 2, 4, O.pulse, 0.6, 3);
    glow(hg, 3 + L, -4, 3.4, O.pulse, 0.4, 3);
    this.front.addChild(f, this.heatG, this.flash);
    this.head.addChild(this.rear, h, hg, this.front);
  }

  fire() {
    this.recoil = 1; this.flashLife = 0.05; this.side = -this.side;
    this.heat = Math.min(1, this.heat + 0.04);
    const y = this.side > 0 ? 2 : -4;
    const tip = 3 + this.L + 1;
    this.flash.clear();
    glow(this.flash, tip, y, 8, O.pulse, 0.9);
    this.flash.poly([tip, y - 3, tip + 9, y, tip, y + 3]).fill(O.pulseHi);
    this.flash.poly([tip + 1, y, tip + 4, y - 5, tip + 3, y]).fill(O.pulseHi);
    this.flash.poly([tip + 1, y, tip + 4, y + 5, tip + 3, y]).fill(O.pulseHi);
    this.turn();
    return this.toRoot(tip * this.pose.reach, y);
  }

  update(dt: number) {
    super.update(dt);
    this.turn();
    this.recoil = Math.max(0, this.recoil - dt * 16);
    const k = this.pose.reach;
    for (const b of [this.rear, this.front]) { b.scale.x = k; b.x = -this.recoil * 2.5; }
    this.flashLife -= dt;
    this.flash.visible = this.flashLife > 0;
    this.heat = Math.max(0, this.heat - dt * 0.25);
    this.heatG.alpha = this.level >= 3 ? 0.25 + this.heat * 0.75 : 0;
    this.bodyGlow.alpha = 0.85 + Math.sin(this.t * 2) * 0.15;
  }
}

// ======================================================================
// MORTAR — Tháp Pháo
// ======================================================================
export class MortarArt extends OrbitalTower {
  private tube = new Container();
  private mouthGlow = addG();
  private flash = addG();
  private recoil = 0;
  private charge = 0;
  private readonly angle = -0.95;
  private len: number;
  private r: number;

  constructor(level = 1) {
    super(level, -20);
    const g = this.body, gl = this.bodyGlow;
    // trụ chống bốn góc
    for (const sx of [-1, 1]) {
      g.poly([sx * 18, -12, sx * 28, -4, sx * 28, 4, sx * 18, 6]).fill(sx < 0 ? O.tanHi : O.tanLo).stroke({ width: 1.2, color: O.line });
      g.poly([sx * 18, -12, sx * 28, -4, sx * 25, -6, sx * 17, -12]).fill(O.tanHi);
    }
    plinth(g, gl, { rx: 23, ry: 10.5, h: 8, panels: 6 });
    for (const sx of [-1, 1]) {
      block(g, sx * 26 - 4, -6, 8, 10, 3, TAN, 2);
      strip(g, sx * 26 - 1.2, -3, 2.4, 5, O.amber, O.amberHi, gl);
    }
    column(g, -8, -14, 12, 5, GUN);

    this.len = level >= 3 ? 26 : 24;
    this.r = level >= 3 ? 8.5 : level === 2 ? 7.8 : 7.2;
    const h = new Graphics(), hg = addG();
    // giá đỡ hai bên (phần sau, khuất)
    plate(h, [-10, -4, 6, -4, 10, 6, -12, 8], O.tanLo, false);
    if (level >= 2) {
      // ổ nạp tự động: hộp đạn phía sau
      block(h, -21, -10, 10, 16, 3, GUN, 2);
      for (let i = 0; i < 3; i++) {
        h.roundRect(-19.5 + i * 3, -16, 2.4, 7, 1.2).fill(O.tan).stroke({ width: 0.8, color: O.line });
        h.roundRect(-19.5 + i * 3, -17.5, 2.4, 2.6, 1.2).fill(O.mortar);
      }
      strip(h, -19, 0, 6, 1.8, O.amber, O.amberHi, hg);
    }

    const tb = new Graphics();
    const R = this.r, Ln = this.len;
    tb.roundRect(-8, -R, Ln + 8, R * 2, 3).fill(O.tan);
    tb.rect(-7, -R + 1.2, Ln + 6, R * 0.55).fill(O.tanHi);
    tb.rect(-7, R * 0.35, Ln + 6, R * 0.6).fill({ color: O.tanLo, alpha: 0.9 });
    tb.roundRect(-8, -R, Ln + 8, R * 2, 3).stroke({ width: 1.3, color: O.line });
    // đai thép
    const bands = level >= 3 ? [-5, -1.5, 2, 5.5, Ln - 6] : [0, Ln - 6];
    for (const x of bands) {
      tb.rect(x, -R - 0.8, 2.6, R * 2 + 1.6).fill(O.gunLo).stroke({ width: 0.8, color: O.line });
    }
    if (level >= 3) for (const y of [-R * 0.45, R * 0.15]) strip(tb, 8, y, 8, 1.8, O.amber, O.amberHi, this.mouthGlow);
    // miệng nòng: vành thép + lòng tối
    tb.ellipse(Ln, 0, 3.4, R + 1).fill(O.gun).stroke({ width: 1.2, color: O.line });
    tb.ellipse(Ln + 0.4, 0, 2.2, R - 1.2).fill(O.gunDeep);
    tb.ellipse(Ln + 0.2, R * 0.25, 1.4, R * 0.5).fill(O.mortar);
    this.tube.addChild(tb, this.mouthGlow, this.flash);
    this.tube.rotation = this.angle;
    glowEllipse(this.mouthGlow, Ln + 1, 0, 6, R + 3, O.mortar, 0.55);

    // giá đỡ trước + trục
    const fr = new Graphics();
    plate(fr, [-8, -2, 8, -2, 12, 8, -10, 9], O.tan);
    fr.circle(0, 1, 4).fill(O.gun).stroke({ width: 1.1, color: O.line });
    fr.circle(0, 1, 1.8).fill(O.amber);
    glow(hg, 0, 1, 4, O.amber, 0.5, 3);
    this.head.addChild(h, this.tube, fr, hg);
  }

  private tipLocal(extra = 3) {
    const d = this.len + extra - this.recoil * 6;
    return { x: Math.cos(this.angle) * d, y: Math.sin(this.angle) * d };
  }

  fire() {
    this.recoil = 1; this.charge = 1;
    this.turn(0.25);
    const tl = this.tipLocal();
    const p = this.toRoot(tl.x, tl.y);
    for (let i = 0; i < 5; i++) smokePuff(this.parts, p.x, p.y, 0x8a8079, 4 + Math.random() * 2, -18);
    this.flash.clear();
    glow(this.flash, this.len + 6, 0, 14, O.mortar, 1);
    this.flash.poly([this.len + 2, -this.r, this.len + 18, 0, this.len + 2, this.r]).fill({ color: O.mortarHi, alpha: 0.9 });
    return p;
  }

  update(dt: number) {
    super.update(dt);
    this.turn(0.25);
    this.recoil = Math.max(0, this.recoil - dt * 3);
    this.charge = Math.max(0, this.charge - dt * 6);
    this.tube.x = -Math.cos(this.angle) * this.recoil * 5;
    this.tube.y = -Math.sin(this.angle) * this.recoil * 5;
    this.head.y = this.pivotY + this.recoil * 1.5;
    this.flash.alpha = this.charge;
    this.mouthGlow.alpha = 0.6 + Math.sin(this.t * 3) * 0.25 + this.recoil * 0.4;
  }
}

// ======================================================================
// ARC — Tesla
// ======================================================================
export class ArcArt extends OrbitalTower {
  private idleArc = addG();
  private orb = addG();
  private tips: { x: number; y: number }[];
  private orbY: number;
  private pulse = 0;
  private arcT = 0;

  constructor(level = 1) {
    super(level, 0);
    const g = this.body, gl = this.bodyGlow;
    g.ellipse(2, 3, 24, 9).fill({ color: 0x000000, alpha: 0.35 });
    // chân ba chạc
    for (const [x0, x1, c] of [[-6, -20, O.tanHi], [6, 20, O.tanLo]] as const) {
      g.poly([x0, -10, x1, 2, x1 * 0.95, 6, x0 * 0.6, 2]).fill(c).stroke({ width: 1.2, color: O.line });
      g.poly([x1 - 3, 1, x1 + 3, 1, x1 + 3, 6, x1 - 3, 6]).fill(O.gunLo).stroke({ width: 1, color: O.line });
    }
    g.poly([-5, -6, 5, -6, 6, 9, -6, 9]).fill(O.tan).stroke({ width: 1.2, color: O.line });
    g.poly([-4, 2, 4, 2, 4.5, 9, -4.5, 9]).fill(O.gunLo);
    strip(g, -1.5, 3, 3, 4, O.amber, O.amberHi, gl);
    if (level >= 2) {
      // cuộn phụ hai bên chân
      for (const sx of [-1, 1]) {
        const cx = sx * 15;
        g.rect(cx - 4, -14, 8, 12).fill(O.gunLo).stroke({ width: 1, color: O.line });
        for (let i = 0; i < 5; i++) g.ellipse(cx, -12.5 + i * 2.4, 4.6, 1.5).fill(i % 2 ? O.copper : O.copperHi).stroke({ width: 0.7, color: O.copperLo });
        g.ellipse(cx, -14, 4, 1.6).fill(O.gun).stroke({ width: 1, color: O.line });
        g.circle(cx, -16, 1.4).fill(O.arc);
        glow(gl, cx, -16, 4, O.arc, 0.6, 3);
      }
    }
    // cột thân thon
    g.poly([-7, -8, 7, -8, 5, -30, -5, -30]).fill(O.tan).stroke({ width: 1.2, color: O.line });
    g.poly([-7, -8, -3, -8, -2, -30, -5, -30]).fill(O.tanHi);
    g.poly([3.5, -8, 7, -8, 5, -30, 2.5, -30]).fill(O.tanLo);
    g.poly([-2, -10, 2, -10, 1.6, -28, -1.6, -28]).fill(O.gunLo);
    strip(g, -0.9, -26, 1.8, 14, O.amber, O.amberHi, gl);
    if (level >= 3) {
      // dàn tụ điện phía trước
      block(g, -9, -20, 18, 11, 3, GUN, 2);
      for (let i = 0; i < 4; i++) strip(g, -7 + i * 4, -18, 2.4, 7, O.arc, O.arcHi, gl);
    }
    // cuộn đồng chính (nằm ngang)
    const cy = -35;
    g.roundRect(-11, cy - 5, 22, 10, 3).fill(O.gunLo).stroke({ width: 1.2, color: O.line });
    for (let i = 0; i < 8; i++) {
      const x = -9 + i * 2.6;
      g.roundRect(x, cy - 5.6, 2.2, 11.2, 1).fill(i % 2 ? O.copper : O.copperHi);
      g.rect(x + 1.6, cy - 5, 0.6, 10).fill(O.copperLo);
    }
    g.roundRect(-13, cy - 6, 3, 12, 1).fill(O.gun).stroke({ width: 1, color: O.line });
    g.roundRect(10, cy - 6, 3, 12, 1).fill(O.gun).stroke({ width: 1, color: O.line });
    // hai càng chữ U
    const top = level >= 3 ? -66 : level === 2 ? -63 : -60;
    const spread = level >= 2 ? 12 : 10.5;
    for (const sx of [-1, 1]) {
      const c = sx < 0 ? O.tanHi : O.tan;
      const pts = [sx * 6, cy - 4, sx * 13, cy - 8, sx * (spread + 3), top + 6, sx * (spread - 2), top + 4, sx * (spread - 2.5), cy - 12, sx * 3, cy - 6];
      g.poly(pts).fill(c).stroke({ width: 1.2, color: O.line });
      g.poly([sx * 12, cy - 10, sx * (spread + 2.4), top + 8, sx * (spread + 0.6), top + 8, sx * 10.5, cy - 11]).fill(sx < 0 ? O.tan : O.tanLo);
      // đầu tinh thể
      const tx = sx * (spread + 0.5), ty = top + 1;
      g.poly([tx - 2.6, ty + 3, tx - 2.6, ty - 3, tx, ty - 6, tx + 2.6, ty - 3, tx + 2.6, ty + 3]).fill(O.arc).stroke({ width: 1.1, color: O.line });
      g.poly([tx - 2.6, ty - 3, tx, ty - 6, tx, ty + 3, tx - 2.6, ty + 3]).fill(O.arcHi);
      glow(gl, tx, ty - 1, 9, O.arc, 0.7);
    }
    this.tips = [{ x: -(spread + 0.5), y: top - 2 }, { x: spread + 0.5, y: top - 2 }];
    this.orbY = top + 4;
    this.root.addChild(this.orb, this.idleArc);
  }

  fire() { this.pulse = 1; return { x: 0, y: this.orbY }; }

  update(dt: number) {
    super.update(dt);
    this.pulse = Math.max(0, this.pulse - dt * 4);
    this.orb.clear();
    const a = 0.35 + Math.sin(this.t * 6) * 0.1 + this.pulse * 0.6;
    glow(this.orb, 0, this.orbY, 7 + this.pulse * 8, O.arc, a);
    this.orb.circle(0, this.orbY, 1.8 + this.pulse * 2).fill({ color: 0xffffff, alpha: 0.6 + this.pulse * 0.4 });
    // sét nhỏ giữa hai càng
    this.arcT -= dt;
    if (this.arcT <= 0) {
      this.arcT = this.pulse > 0 ? 0.03 : 0.08 + Math.random() * 0.3;
      this.idleArc.clear();
      const [p, q] = this.tips;
      const show = this.pulse > 0 || Math.random() < 0.55;
      if (show) {
        for (const s of [p, q]) {
          const path = bolt(s.x, s.y, 0, this.orbY, 2.5, 4);
          strokePath(this.idleArc, path, { width: 2.6, color: O.arc, alpha: 0.5 });
          strokePath(this.idleArc, path, { width: 0.9, color: 0xffffff, alpha: 0.9 });
        }
      }
    }
    this.bodyGlow.alpha = 0.8 + Math.sin(this.t * 4) * 0.2 + this.pulse * 0.3;
  }
}

// ======================================================================
// CRYO — Frozen
// ======================================================================
export class CryoArt extends OrbitalTower {
  private noz = new Container();
  private nozGlow = addG();
  private pulse = 0;
  private vaporT = 0;
  private L: number;
  private nozY: number[];

  constructor(level = 1) {
    super(level, -26);
    const g = this.body, gl = this.bodyGlow;
    plinth(g, gl, { rx: 21, ry: 10, h: 9, panels: 7 });
    column(g, -9, -19, 9, 4, GUN);
    g.ellipse(0, -19, 12, 5).fill(O.tan).stroke({ width: 1.2, color: O.line });
    g.ellipse(0, -19.6, 9, 3.4).fill(O.tanHi);

    const h = new Graphics(), hg = addG();
    // hai bình nitơ phía sau
    const tank = (x: number, y: number, dark: boolean) => {
      const w = 7, hh = 14;
      h.roundRect(x, y, w, hh, 3.5).fill(dark ? 0x5fa894 : O.cryoTank).stroke({ width: 1.2, color: O.line });
      h.roundRect(x + 1.2, y + 2, 1.8, hh - 4, 1).fill({ color: 0xffffff, alpha: dark ? 0.25 : 0.55 });
      h.roundRect(x - 0.5, y - 1.5, w + 1, 3.4, 1.4).fill(O.gun).stroke({ width: 1, color: O.line });
      h.roundRect(x - 0.5, y + hh - 2, w + 1, 3.4, 1.4).fill(O.gun).stroke({ width: 1, color: O.line });
      glowEllipse(hg, x + w / 2, y + hh / 2, w * 0.7, hh * 0.45, O.cryo, dark ? 0.15 : 0.3);
    };
    tank(-14, -21, true);
    tank(-19, -18, false);
    block(h, -12, -6, 19, 12, 5, TAN, 3);
    h.poly(cham(-9, 0, 12, 4.5, 1.5)).fill(O.gunLo);
    strip(h, -7, 1.2, 8, 2, O.amber, O.amberHi, hg);
    plate(h, [-11, -11, 2, -11, 5, -7, -12, -7], O.tanHi);
    // biểu tượng bông tuyết nhỏ trên giáp
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      h.moveTo(-2 + Math.cos(a) * 2.2, -3 + Math.sin(a) * 2.2).lineTo(-2 - Math.cos(a) * 2.2, -3 - Math.sin(a) * 2.2).stroke({ width: 0.9, color: 0x3f8f7c });
    }
    if (level >= 3) {
      // lưới tản lạnh
      block(h, -13, 6, 16, 8, 2, GUN, 1.5);
      for (let i = 0; i < 5; i++) strip(h, -11 + i * 3, 7.5, 1.4, 5, O.cryo, O.cryoHi, hg);
    }
    if (level >= 2) {
      // ống dẫn từ bình tới vòi
      for (const [y0, y1] of [[-14, -4], [-9, 3]] as const) {
        h.moveTo(-12, y0).bezierCurveTo(-2, y0 - 6, 4, y1 - 2, 8, y1).stroke({ width: 3, color: O.line });
        h.moveTo(-12, y0).bezierCurveTo(-2, y0 - 6, 4, y1 - 2, 8, y1).stroke({ width: 1.6, color: O.cryo });
      }
    }

    this.L = level >= 2 ? 11 : 8;
    this.nozY = level >= 2 ? [-4, 3] : [-3, 3];
    const n = new Graphics();
    if (level === 1) tube(n, 5, 0, this.L - 2, 2.8, O.gunLo, O.gun, O.gunDeep); // vòi giữa (khuất)
    for (const y of this.nozY) {
      tube(n, 5, y, this.L, 3.2, O.gun, O.gunHi, O.gunDeep);
      n.roundRect(5 + this.L - 3, y - 4, 4, 8, 1.5).fill(O.tan).stroke({ width: 1, color: O.line });
      n.ellipse(5 + this.L + 1, y, 1.4, 3).fill(O.cryo);
      glow(this.nozGlow, 5 + this.L + 2, y, 5, O.cryo, 0.6, 3);
    }
    this.noz.addChild(n, this.nozGlow);
    this.head.addChild(h, hg, this.noz);
  }

  fire() {
    this.pulse = 1;
    this.turn(0.4);
    const y = this.nozY[0] / 2 + this.nozY[1] / 2;
    return this.toRoot((5 + this.L + 2) * this.pose.reach, y);
  }

  update(dt: number) {
    super.update(dt);
    this.turn(0.4);
    this.noz.scale.x = this.pose.reach;
    this.pulse = Math.max(0, this.pulse - dt * 3);
    this.nozGlow.alpha = 0.5 + Math.sin(this.t * 3) * 0.2 + this.pulse * 0.5;
    // hơi lạnh rỉ ra từ vòi
    this.vaporT -= dt;
    if (this.vaporT <= 0) {
      this.vaporT = 0.22;
      const p = this.toRoot((5 + this.L + 2) * this.pose.reach, this.nozY[1]);
      const m = new Graphics().circle(0, 0, 2.5).fill({ color: O.cryoHi, alpha: 0.45 });
      this.parts.add(m, p.x, p.y, { life: 0.9, vx: this.pose.flip * 6, vy: 8, grow: 2.2, drag: 1 });
    }
  }
}

// ======================================================================
// RAIL — Laser Gun
// ======================================================================
export class RailArt extends OrbitalTower {
  private gun = new Container();
  private rail = addG();
  private flash = addG();
  private lens?: Graphics;
  private charge = 0;
  private recoil = 0;
  private L: number;

  constructor(level = 1) {
    super(level, -16);
    const g = this.body, gl = this.bodyGlow;
    g.ellipse(2, 4, 30, 9).fill({ color: 0x000000, alpha: 0.35 });
    // đế trượt dài, hình thang
    g.poly([-27, 4, -21, 9, 21, 9, 27, 4, 22, -4, -22, -4]).fill(O.gunLo).stroke({ width: 1.2, color: O.line });
    g.poly([-24, 2, -19, 6, 19, 6, 24, 2, 20, -4, -20, -4]).fill(O.tan).stroke({ width: 1.1, color: O.line });
    g.poly([-20, -4, 20, -4, 16, -9, -16, -9]).fill(O.tanHi).stroke({ width: 1.1, color: O.line });
    g.poly([-24, 2, -19, 6, 19, 6, 24, 2]).fill(O.tanLo);
    for (const x of [-14, 6]) strip(g, x, 1.5, 8, 2, O.amber, O.amberHi, gl);
    g.poly(cham(-8, -13, 16, 6, 2)).fill(O.gun).stroke({ width: 1.1, color: O.line });
    g.ellipse(0, -13, 8, 3).fill(O.gunHi).stroke({ width: 1, color: O.line });

    this.L = level === 1 ? 26 : level === 2 ? 32 : 32;
    const L = this.L;
    const gg = new Graphics(), hg = addG();
    // khối sau
    block(gg, -18, -5, 16, 11, 4, TAN, 2.5);
    gg.poly(cham(-15, 0, 10, 4, 1.2)).fill(O.gunLo);
    strip(gg, -13, 1, 6, 1.8, O.amber, O.amberHi, hg);
    block(gg, -20, -3, 3, 7, 2, GUN, 1);
    // ray dưới (khuất) + rãnh + ray trên
    gg.poly([-3, 1, L, 1, L + 2, 4.5, -3, 4.5]).fill(O.tanLo).stroke({ width: 1.1, color: O.line });
    gg.rect(-3, -2.4, L, 3.4).fill(O.gunDeep);
    gg.poly([-3, -7, L - 2, -7, L + 3, -2.4, -3, -2.4]).fill(O.tan).stroke({ width: 1.1, color: O.line });
    gg.moveTo(-3, -7).lineTo(L - 2, -7).stroke({ width: 1, color: 0xffffff, alpha: 0.45 });
    gg.poly([-3, -9.5, L * 0.55, -9.5, L * 0.55 + 2, -7, -3, -7]).fill(O.tanHi).stroke({ width: 1, color: O.line });
    if (level >= 2) {
      // vây ray phía trên
      for (let i = 0; i < 3; i++) gg.poly([4 + i * 7, -9.5, 8 + i * 7, -13, 10 + i * 7, -13, 8 + i * 7, -9.5]).fill(O.gun).stroke({ width: 0.9, color: O.line });
    }
    this.rail.rect(-2, -1.6, L, 1.8).fill(O.rail);
    this.rail.rect(-2, -1.1, L, 0.8).fill(O.railHi);
    for (let i = 3; i >= 1; i--) this.rail.rect(-2, -1.6 - i, L, 1.8 + i * 2).fill({ color: O.rail, alpha: 0.12 });
    this.gun.addChild(gg, this.rail, hg);
    if (level >= 3) {
      // thấu kính đặc ở đầu nòng
      const lens = new Graphics();
      lens.ellipse(L + 1, -1, 3.4, 8.5).fill(O.gun).stroke({ width: 1.2, color: O.line });
      lens.ellipse(L + 1.6, -1, 2.2, 6.4).fill(O.rail);
      lens.ellipse(L + 2, -1, 1.2, 4).fill(O.railHi);
      lens.rect(L - 3, -9, 3, 16).fill(O.tan).stroke({ width: 1, color: O.line });
      this.lens = addG();
      glowEllipse(this.lens, L + 2, -1, 7, 11, O.rail, 0.6);
      this.gun.addChild(lens, this.lens);
    }
    this.gun.addChild(this.flash);
    this.head.addChild(this.gun);
  }

  private tip() { return this.L + (this.level >= 3 ? 5 : 3); }

  fire() {
    this.charge = 1; this.recoil = 1;
    this.turn(0.35);
    const tip = this.tip();
    this.flash.clear();
    glow(this.flash, tip, -0.6, 12, O.rail, 1);
    this.flash.circle(tip, -0.6, 3).fill(0xffffff);
    return this.toRoot(tip * this.pose.reach, -0.6);
  }

  update(dt: number) {
    super.update(dt);
    this.turn(0.35);
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.charge = Math.max(0, this.charge - dt * 4);
    this.gun.scale.x = this.pose.reach;
    this.gun.x = -this.recoil * 3;
    this.flash.alpha = this.charge;
    this.rail.alpha = 0.55 + Math.sin(this.t * 5) * 0.15 + this.charge * 0.5;
    if (this.lens) this.lens.alpha = 0.6 + Math.sin(this.t * 3) * 0.2 + this.charge * 0.4;
  }
}

export const ORBITAL_TOWERS = {
  pulse: { make: (l: number) => new PulseArt(l), name: 'PULSE', vi: 'Súng Máy', color: O.pulse, levels: ['Base', 'Twin Emitters', 'Overclock'] },
  mortar: { make: (l: number) => new MortarArt(l), name: 'MORTAR', vi: 'Tháp Pháo', color: O.mortar, levels: ['Base', 'Auto Loader', 'Heavy Breech'] },
  arc: { make: (l: number) => new ArcArt(l), name: 'ARC', vi: 'Tesla', color: O.arc, levels: ['Conductor', 'Split Coil', 'Capacitor'] },
  cryo: { make: (l: number) => new CryoArt(l), name: 'CRYO', vi: 'Frozen', color: O.cryo, levels: ['Projector', 'Twin Nozzles', 'Rapid Quench'] },
  rail: { make: (l: number) => new RailArt(l), name: 'RAIL', vi: 'Laser Gun', color: O.rail, levels: ['Prism', 'Long Bore', 'Dense Lens'] },
} as const;
export type OrbitalId = keyof typeof ORBITAL_TOWERS;
