// Cơ chế riêng của từng bản đồ (màn 5 trở đi): dốc, sương, cổng, cát dời lối, đêm và đèn, gió, cẩu, ô khoá, bào tử.
// Mọi thứ đọc thẳng từ World; chạm vào vật nào thì trả về việc cần làm, cảnh trận lo phần hỏi giá và gửi lệnh.

import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { Art } from '../art/registry';
import { atlas } from '../art/sprite/atlas';
import { Bits, dust, smoke, sparks } from '../art/sprite/fx';
import type { Ctx } from '../core/data';
import { alleyHeld, Command, gateReady, slotLock, slotStage, World } from '../core/sim';
import { C, plain, txt } from './draw';
import { cut } from '../art/icons';

export interface MapAct { x: number; y: number; cmd: Command; cost: number; title: string; text: string; ask: boolean }
type P = { x: number; y: number };

const soft = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); return c; };

export class MapFx {
  /** Nằm trên mặt đất, dưới chân mọi người. */
  readonly ground = new Container();
  /** Trên đầu mọi người: sương, bụi cát, gió. */
  readonly sky = new Container();
  readonly bits = new Bits();
  private g = new Graphics(); private road = new Graphics(); private signs = new Container();
  private night?: { cv: HTMLCanvasElement; s: Sprite; key: string };
  private clouds: { s: Sprite; x: number; y: number; a: number }[] = [];
  private lamps: { s: Sprite; glow: Sprite; tag: Container; on: boolean }[] = [];
  private gates: { s: Sprite; key: string }[] = [];
  private spores = new Map<number, Sprite>();
  private crane?: Sprite; private craneT?: Text; private box?: Sprite; private flag?: Sprite;
  private lone: P[][] = [];
  private rails = new Graphics(); private posts: { s: Sprite; glow: Sprite; on: boolean }[] = []; private cars: Sprite[] = []; private carT = -1;
  private fences: { s: Sprite; stage: number }[] = []; private holes: { s: Sprite; stage: number }[] = [];
  private stageKey = -1; private shutG = new Graphics(); private wet = new Graphics(); private rainA = 0;
  private signKey = '?'; private roadKey = '?'; private t = 0;

  constructor(private ctx: Ctx, private ents: Container, slotAt: (i: number) => P) {
    this.slotAt = slotAt;
    const L = ctx.level, vt = L.chapter && L.chapter > 1 ? atlas('vatthe') : null;
    // đoạn chỉ riêng lối ấy có, để tô khi lối bị đóng
    this.lone = ctx.paths.map((p, i) => {
      const out: P[] = [];
      for (let d = 0; d <= p.length; d += 7) { const q = p.at(d); if (ctx.paths.every((o, j) => j === i || !near(o, q, 26))) out.push({ x: q.x, y: q.y }); }
      return out;
    });
    if (L.night) {
      const cv = soft(250, 138, () => {}), s = new Sprite(Texture.from(cv)); s.position.set(-100, -50); s.width = 1000; s.height = 550;
      this.night = { cv, s, key: '?' };
      // màn hình rộng hơn nền: phủ tối cả phần rìa, không thì hiện dải sáng hai bên
      const rim = new Graphics(); for (const [x, y, w, h] of [[-700, -400, 600, 1250], [900, -400, 600, 1250], [-100, -400, 1000, 350], [-100, 500, 1000, 350]]) rim.rect(x, y, w, h).fill({ color: 0x040614, alpha: 0.52 });
      this.ground.addChild(s, rim);
    }
    this.ground.addChild(this.rails, this.road, this.shutG, this.g, this.signs);
    if (!vt) return;
    L.lamps?.forEach(l => {
      const s = vt.sprite('may0', false), glow = vt.sprite('may1.den', true, s); s.position.set(l.x, l.y); s.zIndex = l.y; glow.blendMode = 'add'; glow.scale.set(2); glow.visible = false; ents.addChild(s);
      this.lamps.push({ s, glow, tag: new Container(), on: false });
    });
    L.gates?.at.forEach(p => { const s = vt.sprite('cong0', false, ents); s.position.set(p.x, p.y + 10); s.zIndex = p.y + 10; this.gates.push({ s, key: 'cong0' }); });
    if (L.crane) {
      this.crane = vt.sprite('cau', false, ents); this.crane.position.copyFrom(this.craneAt()); this.crane.zIndex = this.crane.y;
      this.box = vt.sprite('thung', false, ents);
      this.craneT = txt('', 15); this.craneT.position.set(this.crane.x + 8, this.crane.y - 34); this.craneT.zIndex = 9000; ents.addChild(this.craneT);
    }
    if (L.wind && !L.ca?.mods.includes('gio')) { this.flag = vt.sprite('gio', false, ents); this.flag.position.set(500, 380); this.flag.zIndex = 380; }
    if (L.fog) {
      const tex = Texture.from(soft(128, 128, g => { for (const [x, y, r, a] of [[64, 64, 60, 0.75], [40, 56, 36, 0.4], [88, 60, 36, 0.4], [62, 84, 38, 0.4]]) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(205,226,222,${a})`); q.addColorStop(0.6, `rgba(190,214,212,${a * 0.6})`); q.addColorStop(1, 'rgba(180,206,206,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } }));
      for (const c of L.fog.clouds) for (let i = 0; i < 2; i++) { const s = new Sprite(tex); s.anchor.set(0.5); s.width = c.r * (2.5 - i * 0.4); s.height = c.r * (1.7 - i * 0.2); this.sky.addChild(s); this.clouds.push({ s, x: c.x, y: c.y, a: i * 2.4 + c.x }); }
    }
    const v4 = atlas('vatthe4');
    // ô nằm giữa sông: bè nổi đỡ bãi đáp
    if (L.map === 'banks') ctx.slots.forEach((s, i) => { if (!ctx.slotAlt[i] && Math.abs(s.y - 207) < 34) { const b = v4.sprite('be', false); b.position.set(s.x, s.y); this.ground.addChildAt(b, 0); } });
    if (L.rail) this.layRails();
    L.stages?.forEach((s, i) => {
      const pts = this.lone[s.path].filter(q => q.x > -20 && q.y > 14 && q.y < 440), a = pts[0], icy = L.chapter === 4;
      if (a && !icy) { const f = v4.sprite('rao', false, ents); f.position.set(a.x, a.y + 8); f.zIndex = a.y + 8; f.scale.set(f.scale.x * 1.35); this.fences.push({ s: f, stage: i }); }
      if (icy) { const h = v4.sprite('hobang', false); h.position.set(392, 20); h.visible = false; this.ground.addChildAt(h, 0); this.holes.push({ s: h, stage: i }); }
    });
    if (L.rain) this.sky.addChild(this.wet);
    this.sky.addChild(this.bits.normal, this.bits.add);
  }
  /** Đường ray chạy xéo qua sân, hai cột báo ở chỗ cắt đường. */
  private layRails() {
    const R = this.ctx.level.rail!, [x, y] = R.from, [tx, ty] = R.to, d = Math.hypot(tx - x, ty - y), dx = (tx - x) / d, dy = (ty - y) / d, g = this.rails, v4 = atlas('vatthe4');
    g.moveTo(x, y).lineTo(tx, ty).stroke({ width: 40, color: 0x2a2624, alpha: 0.5 });
    for (let s = 0; s < d; s += 13) { const cx = x + dx * s, cy = y + dy * s; g.moveTo(cx - 13, cy + 11).lineTo(cx + 13, cy - 11); } g.stroke({ width: 5, color: 0x4a372a });
    for (const o of [-9, 9]) { const ox = o * 0.75, oy = -o * 0.62; g.moveTo(x + ox, y + oy).lineTo(tx + ox, ty + oy).stroke({ width: 4, color: 0x26282c }).moveTo(x + ox, y + oy - 1.4).lineTo(tx + ox, ty + oy - 1.4).stroke({ width: 1.6, color: 0xb9c4cc }); }
    const cross: P[] = []; for (const p of this.ctx.paths) for (let s = 0; s < p.length; s += 4) { const q = p.at(s); if (Math.abs((q.x - x) * dy - (q.y - y) * dx) < 3 && !cross.some(c => Math.hypot(c.x - q.x, c.y - q.y) < 90)) cross.push({ x: q.x, y: q.y }); }
    for (const c of cross) {
      const s = v4.sprite('bao0', false, this.ents), glow = v4.sprite('bao1.den', true, s); s.position.set(c.x + 40, c.y - 24); s.zIndex = c.y - 24; glow.blendMode = 'add'; glow.scale.set(2); glow.visible = false; this.posts.push({ s, glow, on: false });
    }
    for (let i = 0; i < 4; i++) { const s = v4.sprite('tauhoa', false, this.ents); s.visible = false; this.cars.push(s); }
  }
  /** Tàu lao qua. */
  train() { this.carT = 0; }
  private moveTrain(w: World, dt: number) {
    const R = this.ctx.level.rail; if (!R) return;
    const [x, y] = R.from, [tx, ty] = R.to, d = Math.hypot(tx - x, ty - y), dx = (tx - x) / d, dy = (ty - y) / d, warn = !!w.map.railAt && w.map.railAt - w.time < R.warn;
    if (warn) {
      const a = 0.16 + 0.12 * Math.sin(this.t * 9), left = Math.max(0, w.map.railAt - w.time) / R.warn;
      this.g.moveTo(x, y).lineTo(tx, ty).stroke({ width: R.half * 2, color: C.red, alpha: a });
      this.g.moveTo(x, y).lineTo(x + (tx - x) * (1 - left), y + (ty - y) * (1 - left)).stroke({ width: 5, color: 0xffb0a0, alpha: 0.85 });
    }
    for (const p of this.posts) { const on = warn || this.carT >= 0; if (on !== p.on) { p.on = on; atlas('vatthe4').set(p.s, on ? 'bao1' : 'bao0'); p.glow.visible = on; } p.glow.alpha = 0.5 + 0.5 * Math.sin(this.t * 14); }
    if (this.carT < 0) return;
    this.carT += dt; const head = -80 + this.carT * 1500;
    this.cars.forEach((s, i) => { const q = head - i * 82; s.visible = q > -60 && q < d + 60; s.position.set(x + dx * q, y + dy * q); s.zIndex = s.y + 6; });
    if (dt > 0 && head < d) { const q = Math.max(0, head); smoke(this.bits, x + dx * q, y + dy * q, { n: 1, size: 14, light: true, spread: 16 }); sparks(this.bits, x + dx * q, y + dy * q, 2, 150); }
    if (head - 330 > d) { this.carT = -1; for (const s of this.cars) s.visible = false; }
  }
  /** Mặt trận chưa mở: đường còn vùi dưới tuyết hoặc bị chặn; mở rồi thì hiện ra. */
  private drawStages(w: World) {
    const L = this.ctx.level; if (!L.stages || this.stageKey === w.map.stage) return;
    const first = this.stageKey < 0; this.stageKey = w.map.stage;
    const g = this.shutG; g.clear();
    L.stages.forEach((s, i) => {
      if (i < w.map.stage) {
        if (!first && i === w.map.stage - 1) for (const q of this.lone[s.path]) if (Math.random() < 0.35) dust(this.bits, q.x, q.y);
        return;
      }
      const icy = L.chapter === 4, pts = this.lone[s.path], line = (width: number, color: number, alpha: number) => { for (const r of runs(pts)) fadeRoad(g, r, width, color, alpha); };
      if (icy) { line(L.roadWidth + 26, 0xa9bdd0, 0.55); line(L.roadWidth + 14, 0xb4c7d8, 0.96); pts.forEach((q, k) => { if (k % 5 === 2) { const a = Math.sin(k * 7.3) * 15; g.ellipse(q.x + a, q.y - a * 0.7, 17, 7).fill({ color: k % 2 ? 0xd4e2ee : 0x9db4c9, alpha: 0.5 }); } if (k % 9 === 4) g.moveTo(q.x - 12, q.y - 3).lineTo(q.x - 2, q.y + 2).lineTo(q.x + 6, q.y - 4).lineTo(q.x + 14, q.y + 1).stroke({ width: 1.6, color: 0x5f7b95, alpha: 0.7 }); }); }
      else { line(L.roadWidth + 4, 0x101116, 0.68); pts.forEach((q, k) => { if (k % 11 === 6) g.moveTo(q.x - 7, q.y - 5).lineTo(q.x + 7, q.y + 5).moveTo(q.x + 7, q.y - 5).lineTo(q.x - 7, q.y + 5).stroke({ width: 3.4, color: C.red, alpha: 0.6, cap: 'round' }); }); }
    });
    for (const f of this.fences) { if (f.s.visible && f.stage < w.map.stage && !first) { dust(this.bits, f.s.x, f.s.y); sparks(this.bits, f.s.x, f.s.y - 10, 14, 170); } f.s.visible = f.stage >= w.map.stage; }
    for (const h of this.holes) h.s.visible = h.stage < w.map.stage;
  }
  private slotAt: (i: number) => P;
  /** Tên lối theo chỗ đứng trên màn hình: trên, giữa, dưới. */
  roadName(i: number) {
    const y = this.lone.map(l => l.reduce((a, q) => a + q.y, 0) / Math.max(1, l.length)), r = y.filter(v => v < y[i]).length;
    return this.lone.length < 3 ? ['trên', 'dưới'][r] : ['trên', 'giữa', 'dưới'][r];
  }
  private craneAt(): P { const K = this.ctx.level.crane!; return { x: K.x - 6, y: K.y + 96 }; }

  /** Lối đang đóng (đếm từ 0), -1 nếu mọi lối đều mở. */
  shut(w: World) { const L = this.ctx.level; return L.gates ? w.map.closed : L.shift || L.crane ? 1 - w.map.route : -1; }

  /** Chạm vào vật của bản đồ. */
  tap(w: World, x: number, y: number): MapAct | null {
    const L = this.ctx.level;
    for (const s of w.map.spores) { const p = this.slotAt(s.slot); if (Math.abs(p.x - x) < 30 && y < p.y + 18 && y > p.y - 40) return { ...p, cmd: { c: 'clean', slot: s.slot }, cost: 0, title: '', text: '', ask: false }; }
    const lamp = (L.lamps ?? []).findIndex((l, i) => !w.map.lamps.includes(i) && Math.abs(l.x - x) < 26 && y < l.y + 14 && y > l.y - 56);
    if (lamp >= 0) { const l = L.lamps![lamp]; return { x: l.x, y: l.y, cmd: { c: 'lamp', i: lamp }, cost: l.cost, title: 'Máy phát điện', text: 'Bật đèn: tháp trong vùng sáng nhìn xa như ban ngày, tới hết trận.', ask: true }; }
    if (this.crane && L.crane) { const c = this.craneAt(), K = L.crane; if ((Math.abs(c.x - x) < 40 && y < c.y + 24 && y > c.y - 86) || (this.box && Math.abs(this.box.x - x) < 28 && Math.abs(this.box.y - 12 - y) < 26)) return { x: K.x, y: K.y, cmd: { c: 'crane' }, cost: 0, title: '', text: '', ask: false }; }
    const gate = (L.gates?.at ?? []).findIndex((p, i) => w.map.closed !== i && Math.hypot(p.x - x, p.y - 8 - y) < 27);
    if (gate >= 0) { const p = L.gates!.at[gate]; return { x: p.x, y: p.y, cmd: { c: 'gate', path: gate }, cost: 0, title: `Đóng cổng ${['trên', 'giữa', 'dưới'][gate]}`, text: gateReady(w) ? `Địch dồn sang hai lối còn lại. Đóng rồi thì ${L.gates!.every} đợt sau mới đổi được.` : `Cổng đang kẹt, đợt ${w.map.gateFrom + 1} mới đổi được.`, ask: true }; }
    return null;
  }
  /** Ô thuộc mặt trận chưa mở: đợt sẽ mở, 0 nếu dùng được. */
  opensAt(w: World, slot: number) { const n = slotStage(w, this.ctx, slot); return n ? this.ctx.level.stages![n - 1].wave : 0; }
  lockAct(w: World, slot: number): MapAct | null {
    const cost = slotLock(w, this.ctx, slot); if (!cost) return null;
    return { ...this.slotAt(slot), cmd: { c: 'unlock', slot }, cost, title: 'Ô khoá', text: 'Vị trí đẹp, với tới đường nhiều lần. Trả vàng để dọn mặt bằng.', ask: true };
  }

  /** Luồng gió, cát bay khi đổi lối. */
  gust(dir: number, tint: number, n = 46) { for (let i = 0; i < n; i++) this.bits.put('fx', 'khoi', 400 - dir * (460 + Math.random() * 500), Math.random() * 460, false, { life: 1.5 + Math.random() * 1.2, vx: dir * (420 + Math.random() * 300), vy: (Math.random() - 0.5) * 40, from: 0.6, to: 1.8, alpha: 0.24, tint, fadeIn: 0.2, ky: 0.4 }); }

  update(w: World, dt: number) {
    this.t += dt; const t = this.t, L = this.ctx.level, g = this.g; g.clear();
    if (this.night) this.drawNight(w);
    if (L.chapter && L.chapter > 1) this.drawSigns(w);
    this.drawStages(w); this.moveTrain(w, dt);
    if (L.alley) {
      const A = L.alley, held = alleyHeld(w, this.ctx), p = this.ctx.paths[1], a = 0.55 + 0.35 * Math.sin(t * 5);
      g.ellipse(A.x, A.y, A.r, A.r * 0.7).fill({ color: held ? C.hp : C.red, alpha: held ? 0.1 : 0.12 }).stroke({ width: 2.4, color: held ? C.hp : 0xff7a4a, alpha: held ? 0.75 : a });
      if (!held) for (const q of this.lone[1]) if (Math.floor(q.x + q.y + 1000 - t * 30) % 60 < 7) chevron(g, p, p.nearest(q.x, q.y).along, 0xff7a4a, 0.75, 8);
    }
    if (L.rain) {
      this.rainA += ((w.map.rain ? 1 : 0) - this.rainA) * Math.min(1, dt * 1.6);
      this.wet.clear(); if (this.rainA > 0.02) this.wet.rect(-400, -300, 1600, 1050).fill({ color: 0x0d2a16, alpha: 0.22 * this.rainA });
      if (w.map.rain) for (let n = dt * 90; n > Math.random(); n--) this.bits.put('fx', 'vet', Math.random() * 1000 - 60, -70, true, { life: 0.55, vx: -120, vy: 1000, rot: 1.69, from: 0.16, to: 0.22, alpha: 0.4, tint: 0xb8ff8a });
      if (w.map.rain) for (let n = dt * 26; n > Math.random(); n--) { const x = Math.random() * 800, y = Math.random() * 450; this.bits.put('fx', 'vong', x, y, true, { life: 0.4, from: 0.03, to: 0.2, ky: 0.5, tint: 0xb8ff8a, alpha: 0.35 }); }
    }
    // dốc: mũi tên nhỏ chạy theo chiều địch; dốc lên thì thưa và chậm, dốc xuống thì dày và nhanh
    for (const s of L.slopes ?? []) {
      const p = this.ctx.paths[s.path], fast = s.mult > 1, gap = fast ? 30 : 52, v = fast ? 46 : 12;
      for (let d = s.from + 14 + (t * v) % gap; d < s.to - 8; d += gap) chevron(g, p, d, fast ? 0xff9a3c : 0x9fc4d8, Math.min(1, (d - s.from) / 40, (s.to - d) / 40) * (fast ? 0.75 : 0.6), fast ? 9 : 8);
    }
    // lối đang mở ở màn cát và màn cẩu
    const shut = this.shut(w), key = `${shut}`;
    if (key !== this.roadKey) { this.roadKey = key; this.drawShut(shut); }
    if ((L.shift || L.crane) && w.wave.phase !== 'running') { const p = this.ctx.paths[w.map.route]; for (let d = 110 + (t * 40) % 60; d < p.length - 20; d += 60) chevron(g, p, d, C.accent, 0.5, 8); }
    this.gates.forEach((q, i) => {
      const k = w.map.closed === i ? 'cong1' : 'cong0', p = L.gates!.at[i];
      if (k !== q.key) { q.key = k; atlas('vatthe').set(q.s, k); }
      if (gateReady(w) && w.map.closed !== i) g.ellipse(p.x, p.y + 4, 26 + Math.sin(t * 3) * 2, 15).stroke({ width: 2, color: C.accent, alpha: 0.7 });
    });
    this.lamps.forEach((q, i) => {
      const l = L.lamps![i], on = w.map.lamps.includes(i);
      if (on !== q.on) { q.on = on; atlas('vatthe').set(q.s, on ? 'may1' : 'may0'); }
      q.glow.visible = on; q.glow.alpha = 0.55 + 0.2 * Math.sin(t * 5 + i);
      if (!on) g.ellipse(l.x, l.y + 4, 24 + Math.sin(t * 3) * 2, 13).stroke({ width: 2, color: C.gold, alpha: 0.75 });
    });
    if (this.crane && this.craneT) {
      const left = w.map.craneAt - w.time, c = this.craneAt();
      this.craneT.text = left > 0 ? `${Math.ceil(left)}` : ''; this.crane.tint = left > 0 ? 0xa09a94 : 0xffffff;
      this.crane.rotation *= Math.max(0, 1 - dt * 3);
      if (left <= 0) g.ellipse(c.x, c.y + 4, 36 + Math.sin(t * 3) * 2, 18).stroke({ width: 2, color: C.accent, alpha: 0.8 });
    }
    if (this.flag) { const d = w.map.wind || 1; this.flag.scale.x += (d / atlas('vatthe').meta.px - this.flag.scale.x) * Math.min(1, dt * 5); this.flag.rotation = Math.sin(t * 7) * 0.025; }
    if (L.wind && w.map.wind && dt > 0 && Math.random() < dt * 16) this.bits.put('fx', 'vet', 400 - w.map.wind * (430 + Math.random() * 100), Math.random() * 450, true, { life: 2.2, vx: w.map.wind * (330 + Math.random() * 160), vy: 6, from: 0.3, to: 0.42, alpha: 0.2, tint: 0xffffff, fadeIn: 0.3, ky: 0.35 });
    if (L.shift && dt > 0 && Math.random() < dt * 5) this.bits.put('fx', 'khoi', -60 + Math.random() * 700, Math.random() * 450, false, { life: 2.4, vx: 90, vy: -4, from: 0.5, to: 1.5, alpha: 0.12, tint: 0xe8b77a, fadeIn: 0.6, ky: 0.4 });
    for (const c of this.clouds) c.s.position.set(c.x + Math.sin(t * 0.35 + c.a) * 9, c.y - 8 + Math.cos(t * 0.28 + c.a) * 5), c.s.alpha = 0.62 + 0.08 * Math.sin(t * 0.6 + c.a);
    // bào tử phủ ô
    for (const s of w.map.spores) {
      let q = this.spores.get(s.slot); const p = this.slotAt(s.slot);
      if (!q) { q = atlas('vatthe').sprite('bao', false, this.ents); const d = atlas('vatthe').sprite('bao.den', true, q); d.blendMode = 'add'; d.scale.set(2); this.spores.set(s.slot, q); }
      const k = (1 + Math.sin(t * 4 + s.slot) * 0.04) * 1.25 / atlas('vatthe').meta.px; q.scale.set(k, k); q.position.set(p.x, p.y + 12); q.zIndex = p.y + 13;
      g.ellipse(p.x, p.y, 34 + Math.sin(t * 5) * 3, 21).stroke({ width: 2.4, color: 0xc8ff4a, alpha: 0.9 });
      if (Math.random() < dt * 5) this.bits.put('fx', 'quang', p.x + (Math.random() - 0.5) * 40, p.y - 6, true, { life: 1.1, vy: -22, from: 0.07, to: 0.02, tint: 0xc8ff4a, alpha: 0.9 });
    }
    for (const [slot, q] of this.spores) if (!w.map.spores.some(s => s.slot === slot)) { q.destroy({ children: true }); this.spores.delete(slot); }
    this.bits.update(dt);
  }
  swing() { if (this.crane) this.crane.rotation = 0.12; }

  /** Phần đường bị đóng: tô tối, cát lấp, hoặc thùng hàng chắn. */
  private drawShut(shut: number) {
    const g = this.road, L = this.ctx.level, pts = this.lone[shut] ?? []; g.clear();
    if (this.box) { const b = pts[Math.min(6, pts.length - 1)]; this.box.visible = !!b; if (b) { this.box.position.set(b.x, b.y + 14); this.box.zIndex = b.y + 14; } }
    const col = L.shift ? 0xb98650 : 0x17161a, W = L.shift ? L.roadWidth + 4 : L.roadWidth - 4;
    for (const r of runs(pts)) fadeRoad(g, r, W, col, L.shift ? 0.78 : 0.5);
    if (L.shift) pts.forEach((q, i) => { if (i % 3 === 0) { const a = Math.sin(i * 12.9) * 12; g.ellipse(q.x + a, q.y + a * 0.6, 24, 9).fill({ color: i % 2 ? 0xd3a064 : 0x9c6d3e, alpha: 0.35 }); } });
    else pts.forEach((q, i) => { if (i % 9 === 4) g.moveTo(q.x - 7, q.y - 5).lineTo(q.x + 7, q.y + 5).moveTo(q.x + 7, q.y - 5).lineTo(q.x - 7, q.y + 5).stroke({ width: 3.4, color: C.red, alpha: 0.8, cap: 'round' }); });
  }

  /** Ô khoá: nắp thép, ổ khoá, giá. */
  private drawSigns(w: World) {
    const list = this.ctx.slots.map((_, i) => slotLock(w, this.ctx, i)), lamps = (this.ctx.level.lamps ?? []).filter((_, i) => !w.map.lamps.includes(i)), stage = this.ctx.slots.map((_, i) => this.opensAt(w, i)), key = list.join() + lamps.length + stage.join();
    if (key === this.signKey) return;
    this.signKey = key; this.signs.removeChildren().forEach(c => c.destroy({ children: true }));
    const tag = (x: number, y: number, n: number) => { const p = plain(`${n}`, 12, C.gold, { fontWeight: '700' }); p.position.set(x, y); this.signs.addChild(new Graphics().poly(cut(p.width + 14, 17, 4, x, y)).fill({ color: 0x141316, alpha: 0.92 }).stroke({ width: 1.2, color: C.gold }), p); };
    stage.forEach((wave, i) => {
      if (!wave) return;
      const s = this.slotAt(i), p = plain(`Đợt ${wave}`, 12, C.muted, { fontWeight: '700' }); p.position.set(s.x, s.y);
      this.signs.addChild(new Graphics().ellipse(s.x, s.y, 32, 21).fill({ color: this.ctx.level.chapter === 4 ? 0x7f95aa : 0x0e0d10, alpha: this.ctx.level.chapter === 4 ? 0.92 : 0.82 }), new Graphics().poly(cut(p.width + 14, 18, 4, s.x, s.y)).fill({ color: 0x141316, alpha: 0.85 }), p);
    });
    list.forEach((cost, i) => {
      if (!cost || stage[i]) return;
      const s = this.slotAt(i), g = new Graphics();
      g.ellipse(s.x, s.y, 27, 17.5).fill({ color: 0x0e0d10, alpha: 0.72 }).stroke({ width: 2, color: 0x6b6259 });
      g.moveTo(s.x - 18, s.y - 11).lineTo(s.x + 18, s.y + 11).moveTo(s.x + 18, s.y - 11).lineTo(s.x - 18, s.y + 11).stroke({ width: 5, color: 0x5a5049, alpha: 0.9, cap: 'round' });
      const ic = Art.icon('lock', 24, C.gold); ic.position.set(s.x, s.y - 4); this.signs.addChild(g, ic); tag(s.x, s.y + 17, cost);
    });
    for (const l of lamps) tag(l.x, l.y + 14, l.cost);
  }

  /** Đêm: phủ tối cả sân, đục sáng quanh đèn đã bật và quanh trạm. */
  private drawNight(w: World) {
    const N = this.night!, key = w.map.lamps.join();
    if (key === N.key) return;
    N.key = key; const g = N.cv.getContext('2d')!, k = 0.25, sq = this.ctx.rules.groundSquash;
    g.globalCompositeOperation = 'copy'; g.fillStyle = 'rgba(4,6,20,.52)'; g.fillRect(0, 0, 250, 138);
    const hole = (x: number, y: number, r: number, a: number, op: GlobalCompositeOperation, col: string) => { g.save(); g.globalCompositeOperation = op; g.translate((x + 100) * k, (y + 50) * k); g.scale(1, sq); const q = g.createRadialGradient(0, 0, r * k * 0.55, 0, 0, r * k); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(-r * k, -r * k, r * k * 2, r * k * 2); g.restore(); };
    for (const i of w.map.lamps) { const l = this.ctx.level.lamps![i]; hole(l.x, l.y, l.r * 1.08, 1, 'destination-out', '0,0,0'); hole(l.x, l.y, l.r * 1.08, 0.2, 'source-over', '255,190,100'); }
    N.s.texture.source.update();
  }
}

/** Tách dãy điểm thành từng đoạn liền nhau. */
function runs(pts: P[]) {
  const out: P[][] = [];
  for (const q of pts) { const r = out[out.length - 1], l = r?.[r.length - 1]; if (l && Math.hypot(q.x - l.x, q.y - l.y) <= 20) r.push(q); else out.push([q]); }
  return out.filter(r => r.length > 1);
}
/** Tô mặt đường đang đóng: chồng nhiều lớp mỏng, lớp sau ngắn hơn lớp trước, nên hai đầu nhạt dần vào chỗ nhập đường chứ không cắt cụt. */
function fadeRoad(g: Graphics, pts: P[], width: number, color: number, alpha: number) {
  const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const len = at[at.length - 1], N = 24, step = Math.min(2.5, len / (N * 2.5)), a = 1 - Math.pow(1 - alpha, 1 / N);
  const mid = (d: number): P => { let i = 1; while (i < at.length - 1 && at[i] < d) i++; const t = (d - at[i - 1]) / Math.max(0.001, at[i] - at[i - 1]), p = pts[i - 1], q = pts[i]; return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }; };
  for (let n = 0; n < N; n++) {
    const from = n * step, to = len - n * step, s = mid(from), e = mid(to);
    g.moveTo(s.x, s.y); pts.forEach((q, i) => { if (at[i] > from && at[i] < to) g.lineTo(q.x, q.y); }); g.lineTo(e.x, e.y);
    g.stroke({ width, color, alpha: a, join: 'round', cap: 'butt' });
  }
}

type Path = Ctx['paths'][number];
function near(p: Path, q: P, r: number) { for (let d = 0; d <= p.length; d += 9) { const o = p.at(d); if (Math.hypot(o.x - q.x, o.y - q.y) < r) return true; } return false; }
function chevron(g: Graphics, p: Path, d: number, color: number, alpha: number, s: number) {
  const q = p.at(d), tx = q.ny, ty = -q.nx, f = p.at(Math.min(p.length, d + 4)), sg = (f.x - q.x) * tx + (f.y - q.y) * ty < 0 ? -1 : 1, X = tx * sg, Y = ty * sg;
  if (alpha <= 0) return;
  g.moveTo(q.x - X * s * 0.5 + q.nx * s, q.y - Y * s * 0.5 + q.ny * s).lineTo(q.x + X * s * 0.5, q.y + Y * s * 0.5).lineTo(q.x - X * s * 0.5 - q.nx * s, q.y - Y * s * 0.5 - q.ny * s).stroke({ width: 3.4, color, alpha, cap: 'round', join: 'round' });
}
