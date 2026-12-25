// Trang soát bộ tháp Orbital: 5 tháp × 3 cấp bắn vào drone mục tiêu, kèm cột "cỡ thật trong trận".
// Mở bằng `npm run dev` rồi vào /preview-towers.html. Không nằm trong bản cài của game.

import { Application, Container, Graphics, Text } from 'pixi.js';
import type { FxArt, TowerArt } from '../types';
import { blastFx, frostStreamFx, iceHitFx, lightningFx, railBeamFx, railHitFx, shellFx, shockHitFx, sparkHitFx, tracerFx } from './fx';
import { glow, O } from './kit';
import { ORBITAL_TOWERS, OrbitalId } from './towers';

const W = 1600, H = 1000;
const ALL: OrbitalId[] = ['pulse', 'mortar', 'arc', 'cryo', 'rail'];
// ?only=mortar: chỉ một hàng, phóng to để soát chi tiết.
const ONLY = new URLSearchParams(location.search).get('only') as OrbitalId | null;
const IDS: OrbitalId[] = ONLY && ALL.includes(ONLY) ? [ONLY] : ALL;
const Z = ONLY ? 2 : 1;
const RATE: Record<OrbitalId, number> = { pulse: 0.16, mortar: 2.2, arc: 1.2, cryo: 1.0, rail: 1.7 };

const txt = (s: string, size: number, color: number, weight = '700', spacing = 2) => {
  const t = new Text({ text: s, style: { fontFamily: 'Rajdhani, "Segoe UI", system-ui, sans-serif', fontSize: size, fill: color, fontWeight: weight as '700', letterSpacing: spacing } });
  t.resolution = 2;
  return t;
};

/** Sàn kim loại tối có ô, vạch cảnh báo, giống nền bảng tham khảo. */
function floor(w: number, h: number, seed: number) {
  const g = new Graphics();
  g.rect(0, 0, w, h).fill(0x23262c);
  const s = 46;
  for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
    const k = ((x * 7 + y * 13 + seed * 31) % 5) / 5;
    g.rect(x + 1, y + 1, s - 2, s - 2).fill({ color: k > 0.6 ? 0x2a2e35 : 0x262a30 });
    g.moveTo(x, y).lineTo(x + s, y).stroke({ width: 1, color: 0x1a1c21 });
    g.moveTo(x, y).lineTo(x, y + s).stroke({ width: 1, color: 0x1a1c21 });
  }
  for (let i = 0; i < 4; i++) g.poly([w - 70 + i * 14, h, w - 62 + i * 14, h, w - 52 + i * 14, h - 10, w - 60 + i * 14, h - 10]).fill({ color: 0xb8862e, alpha: 0.5 });
  return g;
}

class Drone {
  readonly root = new Container();
  private body = new Graphics();
  private flash = new Graphics();
  private t = Math.random() * 6;
  private hitT = 0;
  constructor(public bx: number, public by: number) {
    this.root.addChild(new Graphics().ellipse(0, 0, 12, 4).fill({ color: 0x000000, alpha: 0.35 }));
    const b = this.body;
    b.poly([-12, -4, -6, -12, 6, -12, 12, -4, 6, 2, -6, 2]).fill(0x2b2e35).stroke({ width: 1.2, color: O.line });
    b.poly([-6, -12, 6, -12, 4, -8, -4, -8]).fill(0x454a55);
    b.poly([-16, -10, -11, -8, -11, -2, -17, -4]).fill(0x383c45).stroke({ width: 1, color: O.line });
    b.poly([16, -10, 11, -8, 11, -2, 17, -4]).fill(0x22252b).stroke({ width: 1, color: O.line });
    for (const x of [-7, -2, 3, 7]) b.moveTo(x, 2).lineTo(x * 1.3, 7).stroke({ width: 1.4, color: 0x1a1c21 });
    b.rect(-4, -5, 8, 3).fill(0x120c0e);
    b.circle(-2, -3.6, 1.3).fill(0xff3344).circle(2, -3.6, 1.3).fill(0xff3344);
    glow(this.flash, 0, -4, 6, 0xff3344, 0.5, 3);
    this.flash.blendMode = 'add';
    this.root.addChild(b, this.flash);
    this.root.position.set(bx, by);
  }
  get center() { return { x: this.root.x, y: this.root.y + this.body.y - 5 }; }
  hit() { this.hitT = 0.1; }
  update(dt: number) {
    this.t += dt;
    this.body.y = -8 + Math.sin(this.t * 3) * 2;
    this.flash.y = this.body.y;
    this.hitT = Math.max(0, this.hitT - dt);
    this.body.tint = this.hitT > 0 ? 0xffffff : 0xffffff;
    this.body.alpha = 1;
    this.flash.alpha = this.hitT > 0 ? 1 : 0.5;
  }
}

type Cell = { id: OrbitalId; level: number; tower: TowerArt; scale: number; layer: Container; drones: Drone[]; cd: number };

async function boot() {
  const app = new Application();
  await app.init({ background: 0x15171b, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio || 1, 2), resizeTo: window });
  document.getElementById('app')!.appendChild(app.canvas);
  const stage = new Container();
  app.stage.addChild(stage);

  const title = txt('LAST BASTION · ORBITAL INDUSTRIAL', 26, 0xeadfcb, '700', 6);
  title.position.set(24, 14);
  const sub = txt('BỘ THÁP · 5 LOẠI × 3 CẤP · VẼ BẰNG MÃ (PIXI) · CỘT PHẢI = CỠ THẬT TRONG TRẬN', 12, 0x9aa1ac, '600', 3);
  sub.position.set(26, 46);
  stage.addChild(title, sub);

  const top = 70, rowH = ONLY ? 520 : 184, labelW = 150, cellW = 405, realW = 230;
  const heads = ['CẤP 1', 'CẤP 2', 'CẤP 3'];
  heads.forEach((h, i) => { const t = txt(h, 13, 0xcfc4b0, '700', 4); t.position.set(labelW + i * cellW + 16, top - 2); stage.addChild(t); });
  const rt = txt('CỠ THẬT (1×)', 13, 0xcfc4b0, '700', 4); rt.position.set(labelW + 3 * cellW + 16, top - 2); stage.addChild(rt);

  const cells: Cell[] = [];
  const fxs: { fx: FxArt; layer: Container }[] = [];
  const spawn = (layer: Container, fx: FxArt) => { layer.addChild(fx.root); fxs.push({ fx, layer }); };

  IDS.forEach((id, r) => {
    const def = ORBITAL_TOWERS[id];
    const y0 = top + 18 + r * rowH;
    // nhãn hàng
    const lab = new Graphics();
    lab.poly([0, 0, labelW - 14, 0, labelW - 6, 8, labelW - 6, rowH - 10, 0, rowH - 10]).fill(0x1d2025).stroke({ width: 1, color: 0x3a3f48 });
    lab.rect(14, 62, 26, 3).fill(def.color);
    lab.position.set(8, y0);
    const n = txt(def.name, 24, 0xeadfcb, '700', 3); n.position.set(22, y0 + 18);
    const v = txt(def.vi, 13, 0x9aa1ac, '600', 1); v.position.set(22, y0 + 48);
    stage.addChild(lab, n, v);

    for (let c = 0; c < 4; c++) {
      const isReal = c === 3;
      const x0 = labelW + c * cellW, w = isReal ? realW : cellW - 8;
      const cell = new Container();
      cell.position.set(x0, y0);
      const fl = floor(w, rowH - 10, r * 4 + c);
      const mask = new Graphics().rect(0, 0, w, rowH - 10).fill(0xffffff);
      const frame = new Graphics().rect(0, 0, w, rowH - 10).stroke({ width: 1, color: 0x3a3f48 });
      const layer = new Container();
      cell.addChild(fl, layer, mask, frame);
      layer.mask = mask;
      stage.addChild(cell);
      const level = isReal ? 3 : c + 1;
      const scale = isReal ? 1 : 2 * Z;
      const tower = def.make(level);
      tower.root.scale.set(scale);
      tower.root.position.set(isReal ? 60 : ONLY ? 150 : 110, rowH - 46 * Z);
      const drones = isReal
        ? [new Drone(160, rowH - 70), new Drone(190, rowH - 40)]
        : [new Drone(ONLY ? 330 : 290, rowH - 88 * Z), new Drone(ONLY ? 365 : 345, rowH - 52 * Z), new Drone(380, rowH - 110 * Z)];
      for (const d of drones) { if (!isReal) d.root.scale.set(1.6); layer.addChild(d.root); }
      layer.addChildAt(tower.root, 0);
      const lt = txt(isReal ? `${def.levels[2]} · 1×` : def.levels[c], 12, 0xb7ad99, '700', 2);
      lt.position.set(10, rowH - 30);
      cell.addChild(lt);
      cells.push({ id, level, tower, scale, layer, drones, cd: Math.random() * RATE[id] });
    }
  });

  const fit = () => { const k = Math.min(innerWidth / W, innerHeight / H); stage.scale.set(k); stage.x = (innerWidth - W * k) / 2; };
  fit(); addEventListener('resize', fit);

  const fireCell = (cell: Cell) => {
    const { tower, scale, layer, drones, id, level } = cell;
    const tgt = drones[0];
    const toStage = (p: { x: number; y: number }) => ({ x: tower.root.x + p.x * scale, y: tower.root.y + p.y * scale });
    const c = tgt.center;
    const m = toStage(tower.fire());
    const sk = scale / 2;
    if (id === 'pulse') {
      spawn(layer, tracerFx(m.x, m.y, c.x + (Math.random() - 0.5) * 6, c.y + (Math.random() - 0.5) * 6, O.pulse, () => { tgt.hit(); spawn(layer, sparkHitFx(c.x, c.y, O.pulse, Math.atan2(c.y - m.y, c.x - m.x) + Math.PI)); }, 0.08));
      if (level >= 2 && Math.random() < 0.5) { const d2 = drones[1]; const c2 = d2.center; spawn(layer, tracerFx(m.x, m.y, c2.x, c2.y, O.pulse, () => { d2.hit(); spawn(layer, sparkHitFx(c2.x, c2.y)); })); }
    } else if (id === 'mortar') {
      const gx = tgt.root.x, gy = tgt.root.y;
      spawn(layer, shellFx(m.x, m.y, gx, gy, 0.85, () => { drones.forEach(d => d.hit()); spawn(layer, blastFx(gx, gy, 34 * sk * (level >= 3 ? 1.4 : 1))); }));
    } else if (id === 'arc') {
      const chain = [m, c];
      const hops = level === 1 ? 0 : level === 2 ? 1 : 2;
      for (let i = 1; i <= hops && i < drones.length; i++) chain.push(drones[i].center);
      spawn(layer, lightningFx(chain));
      chain.slice(1).forEach((p, i) => { drones[i].hit(); spawn(layer, shockHitFx(p.x, p.y, 14 * sk)); });
    } else if (id === 'cryo') {
      const targets = level >= 2 ? [tgt, drones[1]] : [tgt];
      targets.forEach(d => { const p = d.center; spawn(layer, frostStreamFx(m.x, m.y, p.x, p.y, () => { d.hit(); spawn(layer, iceHitFx(p.x, p.y + 10 * sk, sk)); })); });
    } else if (id === 'rail') {
      const ang = Math.atan2(c.y - m.y, c.x - m.x);
      const far = { x: m.x + Math.cos(ang) * 600, y: m.y + Math.sin(ang) * 600 };
      spawn(layer, railBeamFx(m.x, m.y, far.x, far.y, O.rail, level >= 3 ? 0.35 : 0.25));
      tgt.hit(); spawn(layer, railHitFx(c.x, c.y, ang));
    }
  };

  // Phím 1: tháp quay vòng để soát dáng ở mọi hướng.
  let spin = false;
  addEventListener('keydown', e => { if (e.key === '1') spin = !spin; });
  let clock = 0;
  app.ticker.add(tk => {
    const dt = Math.min(0.05, tk.deltaMS / 1000);
    clock += dt;
    for (const cell of cells) {
      const { tower, scale, drones, id } = cell;
      drones.forEach(d => d.update(dt));
      const c = drones[0].center;
      // aim: hướng trên mặt đất (bỏ ép dẹt trục y khi đổi sang góc)
      const ty = tower.root.y + -20 * scale;
      const target = Math.atan2((c.y - ty) / 0.8, c.x - tower.root.x);
      tower.aim = spin ? clock * 1.2 : target;
      cell.cd -= dt;
      if (cell.cd <= 0) { cell.cd = RATE[id] * (cell.level === 3 && id === 'pulse' ? 0.7 : 1); fireCell(cell); }
      tower.update(dt);
    }
    for (let i = fxs.length - 1; i >= 0; i--) if (!fxs[i].fx.update(dt)) { fxs[i].fx.root.destroy({ children: true }); fxs.splice(i, 1); }
  });

}

boot();
