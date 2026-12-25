// Nền bản đồ vẽ bằng mã. Bộ đồ nghề chung (đất, đường, ô tháp, ruộng muối, trạm) và hai bản đồ:
// "saltflat" (màn 1, Bãi Đáp Số 1) và "canal" (màn 2, Kênh Cạn).
// Phần tĩnh vẽ một lần; chi tiết sống (nước lấp lánh, robot lau nhà, đèn...) cập nhật mỗi khung.

import { Container, Graphics, Text } from 'pixi.js';
import type { Path } from '../core/path';
import { ink, P, rng } from './palette';
import type { MapArt } from './types';

export interface MapInput {
  width: number; height: number;
  paths: Path[]; roadWidth: number;
  slots: { x: number; y: number }[];
  /** Vị trí thứ hai của ô xà lan (nếu có), theo thứ tự ô. */
  slotAlt: ({ x: number; y: number } | null)[];
  seed?: number;
}

type Live = (dt: number, t: number) => void;

class MapKit {
  readonly root = new Container();
  readonly over = new Container();
  readonly lives: Live[] = [];
  readonly taps: { x: number; y: number; r: number; fn: () => void }[] = [];
  readonly R: () => number;
  stationLamp = new Graphics();
  beaconOn = false;
  beam = new Graphics();

  constructor(readonly o: MapInput, extraAvoid: { x: number; y: number; r: number }[] = []) {
    this.R = rng(o.seed ?? 84);
    this.avoid = extraAvoid;
  }
  avoid: { x: number; y: number; r: number }[];

  /** Điểm (x, y) có cách đường, ô tháp và vùng cấm ít nhất r không. */
  clear(x: number, y: number, r: number) {
    const o = this.o;
    if (x < -10 || y < -10 || x > o.width + 10 || y > o.height + 10) return false;
    for (const p of o.paths) if (p.nearest(x, y).dist < o.roadWidth / 2 + r + 4) return false;
    for (const s of [...o.slots, ...o.slotAlt.filter(Boolean) as { x: number; y: number }[]]) if (Math.hypot(s.x - x, (s.y - y) * 1.6) < 30 + r) return false;
    for (const a of this.avoid) if (Math.hypot(a.x - x, a.y - y) < a.r + r) return false;
    return true;
  }

  ground(base = P.sand) {
    const { width: W, height: H } = this.o, R = this.R;
    const g = new Graphics();
    g.rect(-400, -300, W + 800, H + 600).fill(base);
    for (let i = 0; i < 34; i++) {
      const x = R() * W, y = R() * H, r = 25 + R() * 60;
      g.ellipse(x, y, r * 1.6, r * 0.7).fill({ color: R() < 0.5 ? P.sandHi : P.sandLo, alpha: 0.4 });
    }
    const cracks = new Graphics();
    for (let i = 0; i < 30; i++) {
      let x = R() * W, y = R() * H;
      cracks.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (R() - 0.5) * 26; y += (R() - 0.5) * 14; cracks.lineTo(x, y); }
    }
    cracks.stroke({ width: 1.4, color: P.sandDeep, alpha: 0.5, cap: 'round', join: 'round' });
    this.root.addChild(g, cracks);
  }

  /** Ruộng muối tự xếp ô trong một vùng, bỏ qua ô nào chạm đường hay ô tháp. */
  saltField(zone: { x: number; y: number; w: number; h: number }, cellW = 52, cellH = 32) {
    const R = this.R;
    const g = new Graphics();
    const glints = new Container();
    const cells: { x: number; y: number; w: number; h: number }[] = [];
    for (let y = zone.y; y + cellH <= zone.y + zone.h; y += cellH) {
      for (let x = zone.x; x + cellW <= zone.x + zone.w; x += cellW) {
        const jx = (R() - 0.5) * 4, jy = (R() - 0.5) * 3;
        const c = { x: x + jx, y: y + jy, w: cellW - 3 + (R() - 0.5) * 6, h: cellH - 3 };
        const r = Math.max(c.w, c.h) / 2;
        if (!this.clear(c.x + c.w / 2, c.y + c.h / 2, r * 0.85)) continue;
        cells.push(c);
      }
    }
    // bờ đất của từng ô (vẽ trước để các ô liền nhau trông như một ruộng)
    for (const c of cells) g.roundRect(c.x - 3, c.y - 3, c.w + 6, c.h + 6, 6).fill(P.sandDeep);
    for (const c of cells) g.roundRect(c.x - 3, c.y - 3, c.w + 6, c.h + 6, 6).stroke(ink(1.6, 0.8));
    for (const c of cells) {
      const { x, y, w, h } = c;
      const kind = R();
      if (kind < 0.42) {
        g.roundRect(x, y, w, h, 4).fill(P.brine).stroke(ink(1.4));
        g.roundRect(x + 2, y + 2, w - 4, 3, 1.5).fill({ color: P.brineLo, alpha: 0.6 });
        for (let i = 0; i < 3; i++) g.ellipse(x + 6 + R() * (w - 12), y + 6 + R() * (h - 10), 4 + R() * 6, 1.4 + R()).fill({ color: P.salt, alpha: 0.75 });
        const gl = new Graphics();
        gl.poly([0, -3, 1, -1, 3, 0, 1, 1, 0, 3, -1, 1, -3, 0, -1, -1]).fill(0xffffff);
        gl.position.set(x + 8 + R() * (w - 16), y + 6 + R() * (h - 12));
        glints.addChild(gl);
        const ph = R() * 10;
        this.lives.push((_dt, t) => { gl.alpha = Math.max(0, Math.sin(t * 1.7 + ph)) ** 6; });
      } else if (kind < 0.8) {
        g.roundRect(x, y, w, h, 4).fill(P.saltShade).stroke(ink(1.4));
        g.roundRect(x + 2, y + 2, w - 4, h - 6, 3).fill(P.salt);
        for (let i = 0; i < 4; i++) {
          const sx = x + 5 + R() * (w - 12), sy = y + 5 + R() * (h - 10);
          g.moveTo(sx, sy).lineTo(sx + 3 + R() * 4, sy + R() * 2).stroke({ width: 1, color: P.saltLo, alpha: 0.7 });
        }
      } else {
        g.roundRect(x, y, w, h, 4).fill(P.saltShade).stroke(ink(1.4));
        const n = Math.max(1, Math.floor(w / 18));
        for (let i = 0; i < n; i++) {
          const px = x + (i + 0.5) * (w / n), py = y + h * 0.75, pw = 7 + R() * 2, ph = 9 + R() * 3;
          g.poly([px - pw, py, px, py - ph, px + pw, py]).fill(P.salt);
          g.poly([px, py - ph, px + pw, py, px + 1, py]).fill(P.saltLo);
          g.poly([px - pw, py, px, py - ph, px + pw, py]).stroke(ink(1.4));
        }
      }
    }
    this.root.addChild(g, glints);
    return cells;
  }

  scatter(count: number, avoidZones: { x: number; y: number; w: number; h: number }[] = []) {
    const { width: W, height: H } = this.o, R = this.R;
    const g = new Graphics();
    const inZone = (x: number, y: number) => avoidZones.some(z => x > z.x - 6 && x < z.x + z.w + 6 && y > z.y - 6 && y < z.y + z.h + 6);
    for (let i = 0; i < count; i++) {
      const x = R() * W, y = R() * H;
      if (!this.clear(x, y, 2) || inZone(x, y)) continue;
      if (R() < 0.6) {
        const c = R() < 0.3 ? P.leafLo : P.sandDeep;
        for (const a of [-0.5, 0, 0.5]) g.moveTo(x, y).lineTo(x + Math.sin(a) * 6, y - Math.cos(a) * 7);
        g.stroke({ width: 1.6, color: c, cap: 'round' });
      } else {
        const r = 1.5 + R() * 2.5;
        g.ellipse(x, y, r * 1.3, r).fill(P.sandDeep).stroke(ink(1.2, 0.7));
        g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.5, r * 0.3).fill(P.sandHi);
      }
    }
    this.root.addChild(g);
  }

  road() {
    const o = this.o, R = this.R, w = o.roadWidth;
    const c = new Container();
    const layers: [number, number, number][] = [[w + 12, P.sandLo, 1], [w + 4, P.ink, 1], [w, P.asphalt, 1], [w - 14, P.asphaltHi, 0.35]];
    for (const [width, color, alpha] of layers) {
      const g = new Graphics();
      for (const p of o.paths) {
        g.moveTo(p.pts[0].x, p.pts[0].y);
        for (const q of p.pts.slice(1)) g.lineTo(q.x, q.y);
      }
      g.stroke({ width, color, alpha, join: 'round', cap: 'butt' });
      c.addChild(g);
    }
    const paint = new Graphics();
    const wear = new Graphics();
    o.paths.forEach((p, pi) => {
      // đoạn chung của hai đường chỉ vẽ vạch một lần
      for (let d = 10; d < p.length; d += 26) {
        const a = p.at(d), b = p.at(d + 12);
        if (pi > 0 && o.paths.slice(0, pi).some(q => q.nearest(a.x, a.y).dist < 2)) continue;
        if (R() < 0.22) continue;
        paint.moveTo(a.x, a.y).lineTo(b.x, b.y);
      }
      for (let i = 0; i < 10; i++) {
        const q = p.at(R() * p.length), off = (R() - 0.5) * w * 0.7;
        let x = q.x + q.nx * off, y = q.y + q.ny * off;
        wear.moveTo(x, y);
        for (let k = 0; k < 3; k++) { x += (R() - 0.5) * 12; y += (R() - 0.5) * 12; wear.lineTo(x, y); }
      }
    });
    paint.stroke({ width: 2.6, color: P.paint, alpha: 0.85, cap: 'butt' });
    wear.stroke({ width: 1.3, color: P.ink, alpha: 0.45, cap: 'round', join: 'round' });
    o.paths.forEach(p => {
      for (let i = 0; i < 4; i++) {
        const q = p.at(R() * p.length), off = (R() - 0.5) * w * 0.5;
        const x = q.x + q.nx * off, y = q.y + q.ny * off, r = 3 + R() * 3;
        wear.ellipse(x, y, r * 1.5, r).fill(P.asphaltLo).stroke(ink(1.4, 0.8));
        wear.ellipse(x + 0.5, y + 0.8, r, r * 0.5).fill(P.sandLo);
      }
      for (let i = 0; i < 10; i++) {
        const q = p.at(R() * p.length), side = R() < 0.5 ? -1 : 1;
        const x = q.x + q.nx * side * (w / 2 - 2), y = q.y + q.ny * side * (w / 2 - 2);
        const rx = 8 + R() * 14;
        wear.ellipse(x, y, rx, 3 + R() * 3).fill({ color: P.sand, alpha: 0.95 });
        wear.ellipse(x - rx * 0.3, y - 1, rx * 0.5, 1.2).fill({ color: P.sandHi, alpha: 0.9 });
      }
    });
    c.addChild(paint, wear);
    this.root.addChild(c);
  }

  /** Mũi tên chỉ hướng địch vào ở đầu mỗi đường. */
  entryArrows() {
    for (const p of this.o.paths) {
      const a = p.at(34);
      const g = new Graphics();
      g.poly([-7, -9, 6, 0, -7, 9, -3, 0]).fill({ color: 0xd8463a, alpha: 0.9 }).stroke(ink(1.6));
      g.position.set(a.x, a.y);
      g.rotation = Math.atan2(a.dy, a.dx);
      this.root.addChild(g);
      const base = { x: a.x, y: a.y };
      this.lives.push((_dt, t) => { g.x = base.x + a.dx * Math.sin(t * 4) * 3; g.y = base.y + a.dy * Math.sin(t * 4) * 3; });
    }
  }

  slotPads() {
    const all = [...this.o.slots];
    for (const s of all) this.root.addChild(slotPad(s.x, s.y, this.lives));
  }

  /** Trạm ở cuối đường: khoang đổ bộ đã hạ cánh, tấm pin, cột tín hiệu (sáng lên khi thắng). */
  station(x: number, y: number, label: string) {
    const c = new Container();
    c.position.set(x, y);
    const g = new Graphics();
    g.ellipse(4, 18, 46, 13).fill({ color: P.ink, alpha: 0.25 });
    g.roundRect(-30, 6, 64, 14, 6).fill(P.concreteLo).stroke(ink(2.5));
    g.roundRect(-30, 0, 64, 12, 6).fill(P.concrete).stroke(ink(2.5));
    // tấm pin mặt trời
    g.poly([16, -8, 40, -14, 44, 4, 20, 10]).fill(0x2b5d8a).stroke(ink(2));
    for (const k of [0.33, 0.66]) g.moveTo(16 + 24 * k, -8 - 6 * k).lineTo(20 + 24 * k, 10 - 6 * k);
    g.moveTo(18, 1).lineTo(42, -5).stroke({ width: 1, color: 0x7fb6e0 });
    // khoang đổ bộ
    g.roundRect(-22, -34, 30, 42, 12).fill(P.armorShade).stroke(ink(2.5));
    g.roundRect(-22, -38, 30, 16, 10).fill(P.armor).stroke(ink(2.5));
    g.rect(-22, -22, 30, 4).fill(P.accent);
    g.roundRect(-14, -14, 14, 18, 3).fill(P.steelLo).stroke(ink(2));
    g.roundRect(-12, -12, 10, 14, 2).fill(P.accent);
    for (const sx of [-26, 10]) g.poly([sx, 0, sx + 4, -8, sx + 7, 0]).fill(P.steel).stroke(ink(1.6));
    // cột tín hiệu
    g.moveTo(-34, 8).lineTo(-34, -56).stroke({ width: 5, color: P.ink, cap: 'round' });
    g.moveTo(-34, 8).lineTo(-34, -56).stroke({ width: 2.6, color: P.steelHi, cap: 'round' });
    for (let k = 0; k < 4; k++) g.moveTo(-38, -10 - k * 12).lineTo(-30, -16 - k * 12).stroke({ width: 1.4, color: P.ink });
    g.circle(-34, -60, 6).fill(P.steelLo).stroke(ink(2));
    const t = new Text({ text: label, style: { fontFamily: 'system-ui, sans-serif', fontSize: 7, fontWeight: '800', fill: P.ink } });
    t.anchor.set(0.5); t.position.set(-7, -30); t.resolution = 4;
    this.stationLamp.circle(-34, -60, 4).fill(0xff8c5e);
    this.stationLamp.alpha = 0.3;
    this.beam.poly([-38, -62, -30, -62, -14, -400, -54, -400]).fill({ color: 0xffd9a0, alpha: 0.35 });
    this.beam.visible = false;
    c.addChild(g, t, this.stationLamp, this.beam);
    this.root.addChild(c);
    this.lives.push((_dt, t) => {
      if (this.beaconOn) { this.stationLamp.alpha = 1; this.beam.visible = true; this.beam.alpha = 0.6 + Math.sin(t * 3) * 0.3; }
      else this.stationLamp.alpha = Math.sin(t * 2) > 0.7 ? 0.8 : 0.3;
    });
    return c;
  }

  label(text: string, x: number, y: number, size = 5.5, color = P.ink) {
    const t = new Text({ text, style: { fontFamily: 'system-ui, sans-serif', fontSize: size, fontWeight: '800', fill: color, align: 'center', lineHeight: size + 0.5 } });
    t.anchor.set(0.5, 0); t.position.set(x, y); t.resolution = 4;
    return t;
  }
}

function slotPad(x: number, y: number, lives: Live[]) {
  // bãi đáp cho tháp thả từ quỹ đạo: đế bê tông tròn, vạch cam, đèn hiệu
  const c = new Container();
  c.position.set(x, y);
  const g = new Graphics();
  g.ellipse(0, 3, 26, 11).fill({ color: P.ink, alpha: 0.2 });
  g.ellipse(0, 1, 25, 11).fill(P.concreteLo).stroke(ink(2.2));
  g.ellipse(0, -1, 25, 10.5).fill(P.concrete).stroke(ink(2.2));
  g.ellipse(0, -1, 17, 7).stroke({ width: 1.6, color: P.concreteLo });
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const cx = Math.cos(a) * 20, cy = -1 + Math.sin(a) * 8.4;
    g.poly([cx - Math.cos(a) * 5 - Math.sin(a) * 3, cy - Math.sin(a) * 2 + Math.cos(a) * 1.3,
      cx, cy, cx - Math.cos(a) * 5 + Math.sin(a) * 3, cy - Math.sin(a) * 2 - Math.cos(a) * 1.3]).fill(P.accent).stroke(ink(1.2));
  }
  g.circle(0, -1, 3).fill(P.steel).stroke(ink(1.4));
  const lamp = new Graphics();
  lamp.circle(0, -1, 1.8).fill(P.accentHi);
  lamp.circle(0, -1, 5).fill({ color: P.accent, alpha: 0.3 });
  c.addChild(g, lamp);
  const ph = x * 0.01;
  lives.push((_dt, t) => { lamp.alpha = Math.sin(t * 4 + ph) > 0 ? 1 : 0.25; });
  return c;
}

// ---------------- đạo cụ ----------------

function prop(kit: MapKit, kind: string, x: number, y: number, label = '') {
  const c = new Container();
  c.position.set(x, y);
  const g = new Graphics();
  c.addChild(g);
  kit.avoid.push({ x, y, r: 18 });
  switch (kind) {
    case 'kmpost': {
      g.ellipse(0, 2, 9, 3.5).fill({ color: P.ink, alpha: 0.25 });
      g.roundRect(-6, -18, 12, 20, 2).fill(P.concreteHi).stroke(ink(2));
      g.roundRect(-6, -24, 12, 10, 6).fill(0xd8463a).stroke(ink(2));
      g.rect(-6, -14, 12, 2).fill(P.ink);
      c.addChild(kit.label(label, 0, -11));
      c.rotation = 0.12;
      break;
    }
    case 'sprout': {
      // cây mạ xanh mọc cạnh vũng nước: điều An nhìn thấy đầu tiên khi mở cửa khoang
      g.ellipse(0, 2, 15, 6).fill(P.brineLo).stroke(ink(1.6));
      g.ellipse(-2, 1, 10, 3.5).fill(P.brine);
      g.ellipse(-4, 0.5, 3, 1).fill(P.brineHi);
      const leaves = new Container();
      const lg = new Graphics();
      for (const [a, h] of [[-0.45, 11], [-0.15, 14], [0.2, 13], [0.5, 10]]) {
        const tx = Math.sin(a) * h, ty = -Math.cos(a) * h;
        lg.moveTo(0, 0).quadraticCurveTo(tx * 0.2, ty * 0.6, tx, ty).stroke({ width: 4.2, color: P.ink, cap: 'round' });
        lg.moveTo(0, 0).quadraticCurveTo(tx * 0.2, ty * 0.6, tx, ty).stroke({ width: 2.2, color: P.leafHi, cap: 'round' });
      }
      leaves.addChild(lg);
      leaves.position.set(4, 0);
      c.addChild(leaves);
      kit.lives.push((_dt, t) => { leaves.rotation = Math.sin(t * 1.6 + x) * 0.07; });
      break;
    }
    case 'vending': {
      g.ellipse(2, 3, 14, 4).fill({ color: P.ink, alpha: 0.25 });
      g.poly([-9, -26, 7, -26, 11, -22, 11, 2, -9, 2]).fill(0x3f8f9a).stroke(ink(2));
      g.rect(-9, -26, 16, 28).fill(0x55a9b3).stroke(ink(2));
      g.rect(-6, -22, 10, 12).fill(0x9fd8de).stroke(ink(1.4));
      for (let i = 0; i < 3; i++) g.rect(-5 + i * 3.2, -20, 2.2, 3).fill([P.accentLo, P.bio, P.sandLo][i]);
      g.rect(-6, -6, 10, 4).fill(P.steelLo);
      const lamp = new Graphics();
      lamp.circle(5, -8, 1.6).fill(P.bio);
      c.addChild(lamp);
      c.rotation = -0.06;
      kit.lives.push((_dt, t) => { lamp.alpha = Math.sin(t * 3 + 1) > 0 ? 1 : 0.2; });
      // chạm: rơi ra một lon nước, lăn ra đất
      const can = new Graphics();
      can.roundRect(-2, -3, 4, 6, 1).fill(0xd8463a).stroke(ink(1.2));
      can.visible = false;
      c.addChild(can);
      let ct = 0;
      kit.taps.push({ x, y: y - 12, r: 18, fn: () => { ct = 1; can.visible = true; } });
      kit.lives.push(dt => {
        if (ct <= 0) return;
        ct -= dt * 0.6;
        const k = 1 - ct;
        can.position.set(-1 + k * 14, -4 + Math.min(1, k * 3) * 6);
        can.rotation = k * 8;
        if (ct <= 0) can.visible = false;
      });
      break;
    }
    case 'tire':
      g.ellipse(0, 0, 8, 4).fill(P.steelLo).stroke(ink(1.8));
      g.ellipse(0, -0.5, 3.5, 1.6).fill(P.sandLo);
      break;
    case 'barrier':
      g.poly([-14, -6, 12, -8, 14, 2, -12, 4]).fill(P.concrete).stroke(ink(2));
      g.poly([-14, -6, 12, -8, 12, -11, -14, -9]).fill(P.concreteHi).stroke(ink(2));
      g.poly([-6, -10, -1, -10.5, -3, 3.4, -8, 3.6]).fill(0xd8463a);
      g.poly([4, -11, 8, -11.3, 7, 2.6, 3, 3]).fill(0xd8463a);
      g.poly([-14, -6, 12, -8, 14, 2, -12, 4]).stroke(ink(2));
      break;
    case 'satellite': {
      // vệ tinh rơi cắm xuống đất, tấm pin gãy, thỉnh thoảng toé lửa; chạm thì toé mạnh
      g.ellipse(0, 4, 26, 8).fill({ color: P.sandDeep, alpha: 0.8 }).stroke(ink(1.6, 0.6));
      g.poly([-26, -6, -8, -12, -6, -2, -24, 4]).fill(0x2b5d8a).stroke(ink(2));
      g.moveTo(-17, -9).lineTo(-15, 1).stroke({ width: 1, color: 0x7fb6e0 });
      g.roundRect(-8, -20, 18, 22, 4).fill(0xc9c2b2).stroke(ink(2.2));
      g.rect(-8, -12, 18, 3).fill(0x8a6c3c);
      g.ellipse(13, -22, 9, 5).fill(P.concreteHi).stroke(ink(2));
      g.moveTo(13, -22).lineTo(18, -30).stroke(ink(1.6));
      g.poly([10, -2, 22, 2, 26, -4, 14, -8]).fill(0x2b5d8a).stroke(ink(2));
      const spark = new Graphics();
      spark.poly([0, -4, 1.2, -1, 4, 0, 1.2, 1, 0, 4, -1.2, 1, -4, 0, -1.2, -1]).fill(P.flash).stroke({ width: 1, color: P.tracer });
      spark.position.set(10, -10);
      c.addChild(spark);
      let boost = 0;
      kit.taps.push({ x, y: y - 8, r: 24, fn: () => { boost = 1.2; } });
      kit.lives.push((dt, t) => {
        boost = Math.max(0, boost - dt);
        const on = boost > 0 ? Math.sin(t * 40) > 0 : Math.sin(t * 7) > 0.93;
        spark.visible = on;
        spark.scale.set(boost > 0 ? 1.8 : 1);
        spark.rotation = t * 5;
      });
      break;
    }
    case 'windsock': {
      g.moveTo(0, 2).lineTo(0, -30).stroke({ width: 4, color: P.ink, cap: 'round' });
      g.moveTo(0, 2).lineTo(0, -30).stroke({ width: 2, color: P.steelHi, cap: 'round' });
      const sock = new Graphics();
      sock.position.set(0, -29);
      c.addChild(sock);
      kit.lives.push((_dt, t) => {
        const w = Math.sin(t * 2.3) * 2;
        sock.clear();
        sock.poly([0, -3, 16, -2 + w, 16, 3 + w, 0, 4]).fill(P.accent).stroke(ink(1.6));
        sock.poly([5, -2.6, 10, -2.3 + w * 0.6, 10, 3.6 + w * 0.6, 5, 3.8]).fill(P.armor);
      });
      break;
    }
    case 'boat': {
      // thuyền tôn lật úp
      g.ellipse(0, 4, 24, 6).fill({ color: P.ink, alpha: 0.2 });
      g.poly([-22, 0, -16, -10, 16, -10, 24, 0, 16, 4, -16, 4]).fill(0x4f7f9a).stroke(ink(2.2));
      g.poly([-16, -10, 16, -10, 12, -6, -12, -6]).fill(0x6c9db8);
      g.moveTo(-10, -9).lineTo(-8, 3).moveTo(4, -9).lineTo(6, 3).stroke({ width: 1.2, color: P.ink, alpha: 0.6 });
      break;
    }
    case 'reeds': {
      const rc = new Container();
      const rg = new Graphics();
      for (let i = 0; i < 6; i++) {
        const bx = -9 + i * 3.6, h = 12 + (i % 3) * 5;
        rg.moveTo(bx, 0).lineTo(bx + 2, -h).stroke({ width: 3.6, color: P.ink, cap: 'round' });
        rg.moveTo(bx, 0).lineTo(bx + 2, -h).stroke({ width: 1.8, color: i % 2 ? P.leaf : P.leafLo, cap: 'round' });
        if (i % 2 === 0) rg.ellipse(bx + 2, -h - 2, 1.6, 3).fill(0x9a6b3a).stroke(ink(1));
      }
      rc.addChild(rg);
      c.addChild(rc);
      kit.lives.push((_dt, t) => { rc.skew.x = Math.sin(t * 1.4 + x * 0.05) * 0.08; });
      break;
    }
    case 'pump': {
      // trạm bơm cũ: bồn tròn, bánh xe quay chậm (vẫn còn chạy)
      g.ellipse(0, 6, 30, 9).fill({ color: P.ink, alpha: 0.22 });
      g.roundRect(-26, -26, 26, 32, 10).fill(0x7fa7b0).stroke(ink(2.2));
      g.ellipse(-13, -26, 13, 5).fill(0xa7cdd4).stroke(ink(2));
      g.rect(-26, -12, 26, 3).fill(P.accent);
      g.roundRect(0, -10, 24, 8, 3).fill(P.steel).stroke(ink(2));
      c.addChild(kit.label(label, -13, -8, 5, P.ink));
      const wheel = new Graphics();
      wheel.circle(0, 0, 9).fill(P.steelHi).stroke(ink(2));
      for (let k = 0; k < 4; k++) wheel.moveTo(0, 0).lineTo(Math.cos(k * Math.PI / 2) * 8, Math.sin(k * Math.PI / 2) * 8);
      wheel.stroke({ width: 2, color: P.ink });
      wheel.position.set(18, -14);
      c.addChild(wheel);
      kit.lives.push(dt => { wheel.rotation += dt * 0.8; });
      break;
    }
    case 'vacuum': {
      // robot lau nhà vẫn miệt mài chạy vòng trên ruộng muối
      const bot = new Container();
      const bg = new Graphics();
      bg.ellipse(0, 1.5, 9, 4).fill({ color: P.ink, alpha: 0.25 });
      bg.ellipse(0, -1, 8, 4.5).fill(0x3c4654).stroke(ink(1.8));
      bg.ellipse(0, -2, 5.5, 2.8).fill(0x58667a);
      const led = new Graphics();
      led.circle(3, -2.5, 1.2).fill(0x5fe36b);
      bot.addChild(bg, led);
      c.addChild(bot);
      c.removeChild(g);
      let a = 0, spin = 0;
      kit.taps.push({ x, y, r: 40, fn: () => { spin = 1.5; } });
      kit.lives.push((dt, t) => {
        spin = Math.max(0, spin - dt);
        a += dt * 0.5;
        bot.position.set(Math.cos(a) * 26, Math.sin(a * 2) * 9);
        bot.rotation = spin > 0 ? t * 20 : 0;
        led.alpha = spin > 0 ? (Math.sin(t * 30) > 0 ? 1 : 0) : 1;
      });
      break;
    }
  }
  kit.root.addChild(c);
  return c;
}

/** Đàn chim bay ngang qua thỉnh thoảng. */
function birds(kit: MapKit) {
  const c = new Container();
  const list: Graphics[] = [];
  for (let i = 0; i < 4; i++) { const b = new Graphics(); c.addChild(b); list.push(b); }
  kit.over.addChild(c);
  let x = -200;
  kit.lives.push((dt, t) => {
    x += dt * 60;
    if (x > kit.o.width + 300) x = -400 - Math.random() * 500;
    list.forEach((b, i) => {
      const f = Math.sin(t * 9 + i) * 3;
      b.clear();
      b.moveTo(-5, f).lineTo(0, 0).lineTo(5, f).stroke({ width: 2.2, color: P.ink, cap: 'round', join: 'round' });
      b.position.set(x - i * 16, 60 + i * 8 + Math.sin(t + i) * 4);
    });
  });
}

// ---------------- hai bản đồ ----------------

abstract class BaseMap implements MapArt {
  protected kit: MapKit;
  private t = 0;
  get root() { return this.kit.root; }
  get over() { return this.kit.over; }
  constructor(o: MapInput, avoid: { x: number; y: number; r: number }[] = []) { this.kit = new MapKit(o, avoid); }
  lightBeacon() { this.kit.beaconOn = true; }
  update(dt: number) { this.t += dt; for (const l of this.kit.lives) l(dt, this.t); }
  /** Chạm vào chi tiết bản đồ; trả về true nếu có chi tiết ở đó. */
  tap(x: number, y: number) {
    const h = this.kit.taps.find(p => Math.hypot(p.x - x, p.y - y) <= p.r);
    h?.fn();
    return !!h;
  }
}

/** Màn 1: Bãi Đáp Số 1. Ruộng muối hai bên quốc lộ chữ S, trạm đáp ở cuối. */
export class SaltFlatMap extends BaseMap {
  constructor(o: MapInput) {
    const end = o.paths[0].at(o.paths[0].length);
    const st = { x: Math.min(end.x + 44, o.width - 40), y: end.y };
    super(o, [{ x: st.x, y: st.y - 10, r: 52 }]);
    const k = this.kit;
    k.ground();
    // đạo cụ trước để ruộng muối né chúng
    const props: [string, number, number, string?][] = [
      ['satellite', 720, 250], ['vending', 760, 170], ['kmpost', 370, 116, 'QL1A\n84'], ['barrier', 540, 126],
      ['tire', 400, 180], ['windsock', 600, 300], ['sprout', 640, 420], ['tire', 210, 420], ['barrier', 120, 36],
    ];
    // ruộng muối: dải trên, khối trái, dải dưới phải
    for (const [kind, x, y] of props) k.avoid.push({ x, y, r: kind === 'satellite' ? 30 : 16 });
    const fields = [{ x: 140, y: 6, w: 420, h: 44 }, { x: 10, y: 104, w: 240, h: 340 }, { x: 650, y: 6, w: 150, h: 44 }, { x: 360, y: 396, w: 240, h: 50 }];
    for (const f of fields) k.saltField(f);
    k.scatter(70, fields);
    k.road();
    k.entryArrows();
    k.slotPads();
    for (const [kind, x, y, label] of props) prop(k, kind, x, y, label);
    prop(k, 'vacuum', 130, 260);
    k.station(st.x, st.y, 'TRẠM 84');
    birds(k);
  }
}

/** Màn 2: Kênh Cạn. Hai lối vào nhập một, lòng kênh khô có xà lan chở ô tháp, trạm lọc nước ở cuối. */
export class CanalMap extends BaseMap {
  private barge = new Container();
  private bargeFrom = { x: 0, y: 0 };
  private bargeTo = { x: 0, y: 0 };
  private bargeT = 1;
  private bargeSlot: number;
  private bargeState = 0;

  constructor(o: MapInput) {
    const end = o.paths[0].at(o.paths[0].length);
    const st = { x: o.width - 36, y: end.y };
    super(o, [{ x: st.x, y: st.y - 10, r: 50 }]);
    const k = this.kit;
    k.ground(0xe2b679);
    // lòng kênh khô: bờ bê tông, đáy bùn nứt, một dòng nước nhỏ còn chảy
    const cy1 = 312, cy2 = 364, cx1 = 330;
    k.avoid.push({ x: 560, y: 338, r: 0 });
    const canal = new Graphics();
    canal.rect(cx1, cy1 - 6, o.width - cx1 + 20, cy2 - cy1 + 12).fill(P.concreteLo).stroke(ink(2.4));
    canal.rect(cx1, cy1 - 6, o.width - cx1 + 20, 5).fill(P.concreteHi);
    canal.rect(cx1 + 4, cy1, o.width - cx1 + 20, cy2 - cy1).fill(0x9c7a52).stroke(ink(1.8));
    for (let x = cx1 + 10; x < o.width; x += 22) canal.moveTo(x, cy1 + 4).lineTo(x + 8, cy1 + 16).lineTo(x + 2, cy2 - 4).stroke({ width: 1.2, color: 0x6f5436, alpha: 0.8 });
    canal.rect(cx1 + 4, cy1 + 20, o.width - cx1 + 20, 12).fill(P.brine);
    canal.rect(cx1 + 4, cy1 + 22, o.width - cx1 + 20, 3).fill({ color: P.brineHi, alpha: 0.6 });
    k.root.addChild(canal);
    // cửa cống cũ ở đầu kênh
    const gate = new Graphics();
    gate.roundRect(cx1 - 10, cy1 - 16, 16, cy2 - cy1 + 26, 3).fill(P.concrete).stroke(ink(2.2));
    gate.rect(cx1 - 8, cy1 + 2, 12, cy2 - cy1 - 8).fill(P.steel).stroke(ink(1.6));
    for (let yy = cy1 + 6; yy < cy2 - 8; yy += 6) gate.moveTo(cx1 - 8, yy).lineTo(cx1 + 4, yy).stroke({ width: 1, color: P.steelHi });
    k.root.addChild(gate);
    // nước chảy lấp lánh
    const flow = new Graphics();
    k.root.addChild(flow);
    k.lives.push((_dt, t) => {
      flow.clear();
      for (let x = cx1 + 10; x < o.width; x += 30) {
        const xx = x + ((t * 20) % 30);
        flow.moveTo(xx, cy1 + 25 + Math.sin(xx * 0.1) * 1.5).lineTo(xx + 8, cy1 + 25 + Math.sin(xx * 0.1) * 1.5);
      }
      flow.stroke({ width: 1.4, color: 0xffffff, alpha: 0.7, cap: 'round' });
    });

    const props: [string, number, number, string?][] = [
      ['pump', 740, 250, 'TRẠM\nLỌC'], ['reeds', 350, 395], ['reeds', 560, 400], ['reeds', 760, 410], ['boat', 470, 420],
      ['kmpost', 90, 130, 'KÊNH\n84'], ['tire', 40, 200], ['barrier', 220, 30], ['reeds', 120, 440], ['windsock', 400, 270],
      ['vending', 520, 140],
    ];
    for (const [kind, x, y] of props) k.avoid.push({ x, y, r: kind === 'pump' ? 34 : 16 });
    const fields = [{ x: 10, y: 6, w: 270, h: 46 }, { x: 330, y: 6, w: 250, h: 52 }, { x: 6, y: 410, w: 150, h: 40 }, { x: 200, y: 380, w: 130, h: 64 }];
    for (const f of fields) k.saltField(f, 48, 30);
    k.scatter(60, [...fields, { x: cx1 - 10, y: cy1 - 16, w: o.width, h: cy2 - cy1 + 32 }]);
    k.road();
    k.entryArrows();
    // ô tháp thường (bỏ ô xà lan: ô đó nằm trên xà lan)
    this.bargeSlot = o.slotAlt.findIndex(a => a);
    o.slots.forEach((s, i) => { if (i !== this.bargeSlot) k.root.addChild(slotPad(s.x, s.y, k.lives)); });
    // xà lan
    if (this.bargeSlot >= 0) {
      const b = new Graphics();
      b.ellipse(0, 6, 40, 8).fill({ color: P.brineLo, alpha: 0.6 });
      b.poly([-40, -4, 40, -4, 34, 8, -34, 8]).fill(0x6b4a3a).stroke(ink(2.4));
      b.rect(-38, -8, 76, 6).fill(0x8a5f45).stroke(ink(2));
      b.rect(-30, -6, 6, 3).fill(P.accent);
      b.rect(24, -6, 6, 3).fill(P.accent);
      for (const x of [-34, 34]) b.circle(x, -10, 2.5).fill(P.steel).stroke(ink(1.4));
      this.barge.addChild(b, slotPad(0, -4, k.lives));
      const s = o.slots[this.bargeSlot];
      this.barge.position.set(s.x, s.y + 4);
      this.bargeFrom = this.bargeTo = { x: s.x, y: s.y + 4 };
      k.root.addChild(this.barge);
      k.lives.push((dt, t) => {
        this.bargeT = Math.min(1, this.bargeT + dt / 1.6);
        const e = this.bargeT < 1 ? 0.5 - Math.cos(this.bargeT * Math.PI) / 2 : 1;
        this.barge.x = this.bargeFrom.x + (this.bargeTo.x - this.bargeFrom.x) * e;
        this.barge.y = this.bargeFrom.y + (this.bargeTo.y - this.bargeFrom.y) * e + Math.sin(t * 1.5) * 0.8;
      });
    }
    for (const [kind, x, y, label] of props) prop(k, kind, x, y, label);
    k.station(st.x, st.y, 'TRẠM 84');
    birds(k);
  }

  setBarge(state: number, instant = false) {
    if (this.bargeSlot < 0 || (state === this.bargeState && !instant)) return;
    this.bargeState = state;
    const p = state ? this.kit.o.slotAlt[this.bargeSlot]! : this.kit.o.slots[this.bargeSlot];
    this.bargeFrom = { x: this.barge.x, y: this.barge.y };
    this.bargeTo = { x: p.x, y: p.y + 4 };
    this.bargeT = instant ? 1 : 0;
    if (instant) this.barge.position.set(this.bargeTo.x, this.bargeTo.y);
  }

  /** Vị trí xà lan hiện tại (để tháp trên xà lan trôi theo). */
  bargePos() { return { x: this.barge.x, y: this.barge.y - 4 }; }
}
