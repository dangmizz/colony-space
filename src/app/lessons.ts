// Thẻ dạy cơ chế: một sân khấu nhỏ tự chạy lặp, cho thấy cơ chế làm gì trước khi người chơi gặp nó.
// Chữ và màn nào có thẻ nào nằm ở src/data/tutorial.json (lessons, cards). Sân khấu rộng 364, cao 146, gốc ở giữa.

import { Container, Graphics, Sprite } from 'pixi.js';
import { Art } from '../art/registry';
import type { ActorArt, TowerArt } from '../art/types';
import { atlas } from '../art/sprite/atlas';
import { beamHit, Bits, dust, frostHit, sparks } from '../art/sprite/fx';
import { Path } from '../core/path';
import { C, txt } from './draw';

interface Foe { a: ActorArt; road: number; d0: number; d: number; v: number; off?: number; lx: number }
interface Gun { t: TowerArt; x: number; y: number; r: number; cool: number; on: boolean; type: string }
export interface LessonView { view: Container; update(dt: number): void }

const VOLT = 0xb98cff;

class Mini implements LessonView {
  readonly view = new Container();
  readonly ground = new Graphics(); readonly mid = new Container(); readonly over = new Graphics(); readonly shots = new Graphics(); readonly bits = new Bits(); readonly top = new Container();
  foes: Foe[] = []; guns: Gun[] = []; roads: Path[] = [];
  t = 0; was = 0; loop = 6;
  /** Tốc độ địch ở nhịp này; địch có đang thấy được không. */
  pace: (f: Foe) => number = f => f.v;
  seen: (f: Foe) => boolean = () => true;
  tick: (dt: number) => void = () => {};
  reset: () => void = () => {};
  private finger = new Graphics();

  constructor() {
    this.mid.sortableChildren = true; this.shots.blendMode = 'add';
    this.finger.circle(0, 0, 7).fill({ color: 0xffffff, alpha: 0.9 }).circle(0, 0, 12).stroke({ width: 3, color: C.accent }); this.finger.visible = false;
    this.view.addChild(this.ground, this.mid, this.bits.normal, this.over, this.shots, this.bits.add, this.top, this.finger);
  }
  road(pts: [number, number][], r = 22) { this.roads.push(new Path(pts, r)); return this; }
  pave(alpha: (i: number) => number = () => 1, w = 26) {
    const g = this.ground; g.clear();
    for (const [ww, col] of [[w + 6, 0x24211f], [w, 0x8f8985]]) this.roads.forEach((p, i) => { g.moveTo(p.pts[0].x, p.pts[0].y); for (const q of p.pts) g.lineTo(q.x, q.y); g.stroke({ width: ww, color: col, alpha: alpha(i), join: 'round', cap: 'round' }); });
  }
  foe(id: string, road: number, d0: number, v: number, scale = 1.15) { const a = Art.actor('enemy.' + id); a.moving = true; a.root.scale.set(scale); this.mid.addChild(a.root); const f: Foe = { a, road, d0, d: d0, v, lx: 0 }; this.foes.push(f); return f; }
  gun(type: string, x: number, y: number, r: number, level = 1): Gun { const t = Art.tower(type, level); t.root.position.set(x, y); t.root.zIndex = y; t.root.scale.set(0.92); this.mid.addChild(t.root); if (t.air) { t.air.position.set(x, y); this.top.addChild(t.air); } const g = { t, x, y, r, cool: 0.3, on: true, type }; this.guns.push(g); return g; }
  prop(name: string, x: number, y: number, k = 1, sheet = 'vatthe'): Sprite { const s = atlas(sheet).sprite(name, false, this.mid); s.scale.set(s.scale.x * k); s.position.set(x, y); s.zIndex = y; return s; }
  actor(id: string, x: number, y: number, k = 1.15) { const a = Art.actor(id); a.root.scale.set(k); a.root.position.set(x, y); a.root.zIndex = y; a.moving = false; this.mid.addChild(a.root); this.extra.push(a); return a; }
  private extra: ActorArt[] = [];
  label(s: string, x: number, y: number, color: number = C.armor, size = 12) { const t = txt(s, size, color); t.position.set(x, y); this.top.addChild(t); return t; }
  at(x: number) { return this.was < x && this.t >= x; }
  /** Ngón tay chạm vào (x, y) quanh giây `s`. */
  tapAt(s: number, x: number, y: number) { const u = this.t - (s - 0.6), f = this.finger; if (u < 0 || u > 1) return; f.visible = true; f.position.set(x + 10 * Math.max(0, 1 - u / 0.5), y + 16 * Math.max(0, 1 - u / 0.5)); f.alpha = Math.min(1, u * 4, (1 - u) * 5); f.scale.set(u > 0.5 && u < 0.7 ? 0.75 : 1); }
  arrows(road: number, from: number, to: number, color: number, speed: number, gap: number) {
    const p = this.roads[road], g = this.over;
    for (let d = from + (this.t * speed) % gap; d < to; d += gap) { const q = p.at(d); g.moveTo(q.x - q.dx * 5 + q.nx * 6, q.y - q.dy * 5 + q.ny * 6).lineTo(q.x + q.dx * 3, q.y + q.dy * 3).lineTo(q.x - q.dx * 5 - q.nx * 6, q.y - q.dy * 5 - q.ny * 6).stroke({ width: 2.6, color, alpha: 0.9 }); }
  }
  update(dt: number) {
    this.was = this.t; this.t += dt;
    if (this.t >= this.loop) { this.t = 0; this.was = -1; for (const f of this.foes) { f.d = f.d0; f.a.root.visible = true; } this.reset(); }
    this.over.clear(); this.finger.visible = false; this.shots.alpha = Math.max(0, this.shots.alpha - dt * 6);
    this.tick(dt);
    for (const f of this.foes) {
      const p = this.roads[f.road]; f.d += this.pace(f) * dt;
      const q = p.at(Math.max(0, f.d)); f.a.root.position.set(q.x, q.y + (f.off ?? 0)); f.a.root.zIndex = q.y;
      f.a.root.visible = f.d > 0 && f.d < p.length; if (Math.abs(q.dx) > 0.1) f.a.facing = q.dx > 0 ? 1 : -1; f.a.update(dt);
    }
    for (const g of this.guns) {
      this.over.ellipse(g.x, g.y, g.r, g.r * 0.7).stroke({ width: 1.5, color: C.accent, alpha: g.on ? 0.5 : 0.15 });
      const e = g.on ? this.foes.filter(f => f.a.root.visible && this.seen(f) && Math.hypot(f.a.root.x - g.x, (f.a.root.y - g.y) / 0.7) < g.r).sort((a, b) => b.d - a.d)[0] : undefined;
      g.cool -= dt; if (e) { const ex = e.a.root.x, ey = e.a.root.y - 10; g.t.aim = Math.atan2((ey - g.y) / 0.7, ex - g.x); g.t.tracking = true; if (g.cool <= 0) { g.cool = g.type === 'machinegun' ? 0.28 : 0.75; this.shoot(g, e); } } else g.t.tracking = false;
      g.t.update(dt);
    }
    for (const a of this.extra) a.update(dt);
    this.bits.update(dt);
  }
  shoot(g: Gun, e: Foe) {
    const m = g.t.fire(), x = e.a.root.x, y = e.a.root.y - 10, col = g.type === 'tesla' ? VOLT : g.type === 'machinegun' ? 0xffc36a : C.laser;
    this.shots.clear(); this.shots.alpha = 1; this.zap(g.x + m.x * 0.92, g.y + m.y * 0.92, x, y, col, g.type === 'tesla'); e.a.hit();
    if (g.type === 'machinegun') sparks(this.bits, x, y, 3, 60); else beamHit(this.bits, x, y);
  }
  zap(x1: number, y1: number, x2: number, y2: number, col: number, jag = false) {
    for (const [w, a, c] of [[5, 0.45, col], [1.8, 1, 0xffffff]]) { const s = this.shots.moveTo(x1, y1); if (jag) for (let i = 1; i < 6; i++) s.lineTo(x1 + (x2 - x1) * i / 6 + (Math.random() - 0.5) * 8, y1 + (y2 - y1) * i / 6 + (Math.random() - 0.5) * 9); s.lineTo(x2, y2).stroke({ width: w, color: c, alpha: a }); }
  }
}

const cloud = (m: Mini, x: number, y: number) => { const g = new Graphics(); for (const [dx, dy, r] of [[-30, 2, 24], [0, -4, 32], [30, 2, 25], [-10, 10, 24], [16, 10, 24]]) g.ellipse(x + dx, y + dy, r, r * 0.72).fill({ color: 0xc9dedb, alpha: 0.42 }); m.top.addChild(g); return g; };

/** Mỗi cơ chế một sân khấu. */
export const LESSONS: Record<string, () => LessonView> = {
  slope() {
    const m = new Mini(); m.road([[-200, 54], [-20, -34], [200, 54]]); m.pave(); m.gun('machinegun', -104, -30, 92); m.loop = 6.4;
    for (let i = 0; i < 3; i++) m.foe('bogi', 0, 10 - i * 34, 46);
    m.pace = f => f.v * (f.d < 200 ? 0.8 : 2.3);
    m.tick = () => { m.arrows(0, 20, 185, 0x9fd4ee, 14, 26); m.arrows(0, 215, 400, 0xff9a3c, 70, 20); };
    m.label('leo: chậm', -52, 48, 0x9fd4ee); m.label('xuống: nhanh', 74, 48, 0xffb060); return m;
  },
  fog() {
    const m = new Mini(); m.road([[-200, 34], [200, 34]]); m.pave(); m.gun('lasergun', 20, -14, 108); m.loop = 8; cloud(m, 0, 30);
    const guard = m.actor('soldier', 26, 46), who = m.foe('bogi', 0, 60, 52), two = m.foe('bogi', 0, -160, 52);
    const tag = m.label('?', 0, 0, 0xffffff, 17), eye = m.label('lính soi', 26, 62, C.accent);
    const inFog = (f: Foe) => Math.abs(f.a.root.x) < 52; m.seen = f => !inFog(f) || guard.root.visible;
    m.tick = () => { const g = m.t > 3.9; guard.root.visible = eye.visible = g; if (m.at(3.9)) dust(m.bits, 26, 46); const h = [who, two].find(f => f.a.root.visible && inFog(f)); tag.visible = !!h && !g; if (h) tag.position.set(h.a.root.x, h.a.root.y - 40); };
    return m;
  },
  gate() {
    const m = new Mini(); m.road([[-200, 0], [-120, 0], [-60, -40], [60, -40], [120, 0], [200, 0]]).road([[-200, 0], [-120, 0], [-60, 42], [60, 42], [120, 0], [200, 0]]); m.loop = 7; let shut = false;
    m.gun('machinegun', 6, 4, 62); const gate = m.prop('cong0', -34, -30, 0.9);
    const draw = () => m.pave(i => shut && i === 0 ? 0.35 : 1); draw();
    const fs = [0, 1, 2, 3, 4, 5].map(i => m.foe('chuotmay', i % 2, 90 - i * 44, 62, 1.2));
    m.reset = () => { shut = false; atlas('vatthe').set(gate, 'cong0'); gate.scale.set(gate.scale.x * 0.9); draw(); fs.forEach((f, i) => f.road = i % 2); };
    m.tick = () => { m.tapAt(1.6, -34, -44); if (m.at(1.6)) { shut = true; atlas('vatthe').set(gate, 'cong1'); gate.scale.set(gate.scale.x * 0.9); draw(); dust(m.bits, -34, -30); } if (shut) { for (const f of fs) if (f.d < 80) f.road = 1; m.arrows(1, 70, 330, C.accent, 40, 34); } }; return m;
  },
  spore() {
    const m = new Mini(); m.road([[-200, 44], [200, 44]]); m.pave(); const g = m.gun('machinegun', 0, -8, 130); m.loop = 6.5;
    for (let i = 0; i < 5; i++) m.foe('baotu', 0, 150 - i * 52, 44, 1.3);
    const s = m.prop('bao', 0, 4, 1.15); s.zIndex = 60; const z = m.label('ngừng bắn', 0, -58, 0xc8ff4a);
    m.tick = () => { const on = m.t > 1.4 && m.t < 4; s.visible = z.visible = on; g.on = !on; m.tapAt(4, 0, -8); if (m.at(4)) { frostHit(m.bits, 0, -8); dust(m.bits, 0, 0); } }; m.tick(0); return m;
  },
  sand() {
    const m = new Mini(); m.road([[-200, 0], [-140, 0], [-80, -42], [30, -42], [90, 0], [200, 0]]).road([[-200, 0], [-140, 0], [-80, 42], [30, 42], [90, 0], [200, 0]]); m.loop = 8; m.gun('machinegun', 112, -24, 74); let open = 0;
    const sand = new Graphics(); m.view.addChildAt(sand, 1);
    const draw = () => { m.pave(); sand.clear(); const p = m.roads[1 - open]; for (let d = 95; d < 230; d += 8) { const q = p.at(d); sand.ellipse(q.x, q.y, 19, 15).fill(0xb98650); } }; draw();
    const fs = [0, 1, 2, 3, 4, 5].map(i => m.foe('bogi', i < 3 ? 0 : 1, 60 - i * 34 - (i > 2 ? 110 : 0), 58));
    const tag = m.label('', -20, 0, 0xffd27a, 13);
    m.reset = () => { open = 0; draw(); };
    m.tick = dt => { if (m.at(4)) { open = 1; draw(); } tag.text = m.t < 4 ? 'đợt 1–3' : 'đợt 4–6'; if (m.t > 3.4 && m.t < 4.6 && Math.random() < dt * 40) m.bits.put('fx', 'khoi', -190, (Math.random() - 0.5) * 130, false, { life: 1, vx: 420, from: 0.5, to: 1.4, alpha: 0.4, tint: 0xe8b77a, ky: 0.5 }); m.arrows(open, 70, 260, C.accent, 40, 34); }; void fs; return m;
  },
  lamp() {
    const m = new Mini(); m.road([[-200, 44], [200, 44]]); m.pave(); const g = m.gun('lasergun', 26, 0, 66); m.loop = 6.5; const lamp = m.prop('may0', -34, 4, 0.9);
    for (let i = 0; i < 5; i++) m.foe('bogi', 0, 130 - i * 60, 50);
    const dark = new Graphics(); m.top.addChildAt(dark, 0); const paint = (on: boolean) => { dark.clear().rect(-190, -80, 380, 160).fill({ color: 0x060a18, alpha: on ? 0.12 : 0.55 }); }; paint(false);
    m.reset = () => { g.r = 66; paint(false); atlas('vatthe').set(lamp, 'may0'); lamp.scale.set(lamp.scale.x * 0.9); };
    m.tick = dt => { m.tapAt(2.4, -34, -14); if (m.at(2.4)) { paint(true); atlas('vatthe').set(lamp, 'may1'); lamp.scale.set(lamp.scale.x * 0.9); } if (m.t > 2.4) { g.r = Math.min(124, g.r + dt * 160); m.over.ellipse(-34, 4, 130, 80).fill({ color: 0xffd27a, alpha: 0.12 }); } }; return m;
  },
  wind() {
    const m = new Mini(); m.road([[-200, 26], [200, 26]]); m.loop = 7; m.gun('lasergun', 0, 44, 120); let dir = 1;
    for (let i = 0; i < 4; i++) m.foe('dronekhien', 0, 60 - i * 46, 48, 1.3);
    const tag = m.label('', 0, -58, 0xffffff, 13);
    m.pace = f => f.v * (dir > 0 ? 1.9 : 0.55); m.reset = () => { dir = 1; };
    m.tick = dt => { dir = m.t < 3 ? 1 : -1; tag.text = dir > 0 ? 'gió xuôi: địch bay nhanh' : 'gió ngược: địch bay chậm'; if (Math.random() < dt * 26) m.bits.put('fx', 'vet', -dir * 190, (Math.random() - 0.5) * 120, true, { life: 0.9, vx: dir * 430, from: 0.16, to: 0.24, alpha: 0.4, ky: 0.4 }); }; return m;
  },
  crane() {
    const m = new Mini(); m.road([[-200, 0], [-130, 0], [-70, -42], [40, -42], [100, 0], [200, 0]]).road([[-200, 0], [-130, 0], [-70, 42], [40, 42], [100, 0], [200, 0]]); m.loop = 7; m.gun('machinegun', -14, 8, 62); let r = 0;
    const box = m.prop('thung', -60, 46, 0.8), cr = m.prop('cau', 134, 48, 0.72), draw = () => m.pave(i => i === r ? 1 : 0.35); draw();
    const fs = [0, 1, 2, 3, 4].map(i => m.foe('bogi', 0, 95 - i * 40, 58)), put = () => { box.position.set(-60, r ? -30 : 50); box.zIndex = box.y; };
    m.reset = () => { r = 0; fs.forEach(f => f.road = 0); put(); draw(); }; put();
    m.tick = dt => { cr.rotation *= Math.max(0, 1 - dt * 3); m.tapAt(1.7, 134, 10); if (m.at(1.7)) { r = 1; cr.rotation = -0.12; put(); draw(); dust(m.bits, -60, -30); for (const f of fs) if (f.d < 85) f.road = 1; } if (r) for (const f of fs) if (f.d < 60) f.road = 1; m.arrows(r, 70, 260, C.accent, 40, 34); }; return m;
  },
  stage() {
    const m = new Mini(); m.road([[-200, 46], [0, 46], [200, 46]]).road([[-120, -90], [0, 46], [200, 46]]); m.loop = 7; let open = false; m.gun('lasergun', 78, 2, 104);
    const snow = new Graphics(); m.view.addChildAt(snow, 1); const tag = m.label('', -96, -22, 0xffffff, 13);
    const draw = () => { m.pave(); snow.clear(); if (open) return; const p = m.roads[1]; for (let d = 0; d < 132; d += 8) { const q = p.at(d); snow.ellipse(q.x, q.y, 22, 17).fill(0xb4c7d8); } }; draw();
    for (let i = 0; i < 4; i++) m.foe('bogi', 0, 70 - i * 48, 46); const late = [0, 1, 2, 3].map(i => m.foe('soithep', 1, -170 - i * 36, 62, 1.1));
    m.reset = () => { open = false; draw(); }; m.seen = f => f.road === 0 || open;
    m.tick = () => { if (m.at(3)) { open = true; draw(); for (let d = 0; d < 130; d += 26) { const q = m.roads[1].at(d); dust(m.bits, q.x, q.y); } } tag.text = open ? 'đợt 8: mở!' : 'chưa mở'; for (const f of late) f.a.root.visible = f.a.root.visible && open; }; return m;
  },
  rail() {
    const m = new Mini(); m.road([[-200, 10], [200, 10]]); m.pave(); m.loop = 6; const cars = [0, 1, 2].map(() => m.prop('tauhoa', 0, 0, 0.75, 'vatthe4')), post = m.prop('bao0', 58, -20, 0.8, 'vatthe4'), rail = new Graphics(); m.view.addChildAt(rail, 1);
    for (const o of [-6, 6]) rail.moveTo(-160 + o, -82 - o * 0.6).lineTo(160 + o, 82 - o * 0.6).stroke({ width: 2.4, color: 0xaeb8c0 });
    const fs = [0, 1, 2, 3].map(i => m.foe('robotkhien', 0, 150 - i * 34, 26, 1.1)), man = m.actor('soldier', 18, 14); let hit = false;
    const set = (n: string) => { atlas('vatthe4').set(post, n); post.scale.set(post.scale.x * 0.8); }; m.reset = () => { hit = false; set('bao0'); man.root.position.set(18, 14); };
    m.tick = dt => {
      const warn = m.t > 1.4 && m.t < 3.6, u = (m.t - 3) * 620; if (m.at(1.4)) set('bao1');
      if (warn) m.over.moveTo(-160, -82).lineTo(160, 82).stroke({ width: 40, color: C.red, alpha: 0.2 + 0.12 * Math.sin(m.t * 12) });
      m.tapAt(2, 18, 0); if (m.t > 2 && man.root.x < 78) { man.moving = true; man.root.x += dt * 90; man.root.y += dt * 34; } else man.moving = false;
      cars.forEach((c, i) => { const q = u - i * 62 - 190; c.visible = m.t > 3 && q < 230; c.position.set(q * 0.89, q * 0.455); c.zIndex = c.y + 30; });
      if (!hit && m.t > 3.3) { hit = true; sparks(m.bits, 0, 0, 22, 190); dust(m.bits, 0, 6); } if (hit) for (const f of fs) if (Math.abs(f.a.root.x) < 40 || f.d < 0) f.d = -999;
    }; return m;
  },
  cars() {
    const m = new Mini(); m.road([[-330, 20], [330, 20]]); m.pave(); m.loop = 9; m.gun('machinegun', 0, -26, 120);
    [1, 2, 3, 4, 5].forEach((c, i) => m.foe('tau' + c, 0, 330 - i * 62, 26, 0.95));
    ['đầu tàu', 'giáp 50%', 'khiên', 'pháo', 'sửa chữa'].forEach((t, i) => { const l = m.label(t, 0, 58, i === 4 ? C.hp : C.armor, 12), f = m.foes[i], was = m.tick; m.tick = dt => { was(dt); l.x = f.a.root.x; l.visible = f.a.root.visible && Math.abs(l.x) < 160; }; }); return m;
  },
  alley() {
    const m = new Mini(); m.road([[-200, 0], [-70, 0], [-30, 46], [70, 46], [110, 0], [200, 0]]).road([[-200, 0], [200, 0]]); m.pave(i => i ? 0.75 : 1); m.loop = 8; const man = m.actor('soldier', -62, 4); const tag = m.label('', 20, -34, 0xffffff, 13);
    const fs = [0, 1, 2, 3, 4, 5].map(i => m.foe('bogi', 1, 110 - i * 44, 52)); const held = () => m.t > 3.4; m.reset = () => fs.forEach(f => f.road = 1);
    m.tick = () => { man.root.visible = held(); m.tapAt(3.4, -62, -6); if (m.at(3.4)) dust(m.bits, -62, 4); m.over.ellipse(-66, 2, 34, 22).stroke({ width: 2.4, color: held() ? C.hp : 0xff7a4a, alpha: 0.9 }); if (held()) for (const f of fs) if (f.d < 118) f.road = 0; tag.text = held() ? 'bịt hẻm: đi đường vòng' : 'hẻm trống: đi tắt'; }; return m;
  },
  rain() {
    const m = new Mini(); m.road([[-200, 40], [200, 40]]); m.pave(); m.loop = 7; const laser = m.gun('lasergun', -76, -8, 100), tes = m.gun('tesla', 66, -8, 92); m.foes = []; for (let i = 0; i < 6; i++) m.foe('bogi', 0, 210 - i * 44, 40);
    const tag = m.label('', 0, -60, 0xffffff, 13), was = m.shoot.bind(m), wet = () => m.t > 3; m.reset = () => { laser.r = 100; };
    m.shoot = (g, e) => { was(g, e); if (g === tes && wet()) { const o = m.foes.filter(f => f !== e && f.a.root.visible).sort((a, b) => Math.abs(a.a.root.x - e.a.root.x) - Math.abs(b.a.root.x - e.a.root.x))[0]; if (o) { m.zap(e.a.root.x, e.a.root.y - 10, o.a.root.x, o.a.root.y - 10, VOLT, true); o.a.hit(); } } };
    m.tick = dt => { tag.text = wet() ? 'mưa: sét nhảy thêm, laser bắn gần' : 'tạnh'; if (wet()) { laser.r = Math.max(74, laser.r - dt * 60); for (let n = dt * 46; n > Math.random(); n--) m.bits.put('fx', 'vet', Math.random() * 400 - 190, -84, true, { life: 0.32, vx: -50, vy: 480, rot: 1.67, from: 0.1, to: 0.14, alpha: 0.5, tint: 0xb8ff8a }); } }; return m;
  },
  banks() {
    const m = new Mini(); m.road([[-200, -46], [200, -46]]).road([[-200, 52], [200, 52]]); m.pave(); const w = new Graphics().rect(-190, -20, 380, 46).fill(0x123038); m.view.addChildAt(w, 0); m.loop = 8;
    const raft = m.prop('be', -90, 6, 0.8, 'vatthe4'), g = m.gun('machinegun', -90, 0, 78); raft.zIndex = -50; for (let i = 0; i < 4; i++) { m.foe('bogi', 0, 70 - i * 52, 44); m.foe('chuotmay', 1, 40 - i * 60, 50, 1.2); } const tag = m.label('', 0, 6, 0xffffff, 12);
    m.tick = () => { const u = Math.min(1, Math.max(0, (m.t - 3.4) / 1.4)), x = -90 + 180 * (0.5 - Math.cos(u * Math.PI) / 2); raft.x = g.x = x; g.t.root.x = x; tag.text = u ? '' : 'sau 3 đợt trôi sang →'; }; return m;
  },
  tower3() {
    const m = new Mini(); m.road([[-200, 58], [200, 58]]); m.pave(); m.loop = 9; const b = m.actor('enemy.tongquan', 0, 58, 0.76) as ActorArt & { setPhase?: (n: number) => void }; let p = 0; const tag = m.label('', -110, -46, 0xffffff, 13);
    m.tick = () => { const n = Math.floor(m.t / 3); if (n !== p) { p = n; sparks(m.bits, 0, -10, 22, 180); dust(m.bits, 0, 56); } b.setPhase?.(p); tag.text = ['1: giáp dày', '2: khiên', '3: Dị Thể'][p]; if (p === 1) m.over.ellipse(0, -2, 60, 66).fill({ color: 0x59b8ff, alpha: 0.12 }).stroke({ width: 2, color: 0x59b8ff, alpha: 0.7 }); if (m.at(7)) { for (const x of [-60, 60]) { dust(m.bits, x, 58); } } if (p === 2 && m.t > 7) for (const x of [-60, 60]) m.over.circle(x, 50, 7).fill({ color: C.accent, alpha: 0.9 }); }; return m;
  },
};
