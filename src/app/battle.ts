// Cảnh trận: vẽ World, giao diện trong trận, và xử lý chạm.

import { Container, Graphics, Text } from 'pixi.js';
import { Ctx, makeCtx } from '../core/data';
import {
  applyCommand, canCallWave, Command, createWorld, earlyBonus, GameEvent, sellValue, step, towerAt, towerRange, upgradeCost, World,
} from '../core/sim';
import { clearBattle, loadMeta, saveBattle, saveMeta } from '../save/save';
import { bar, Btn, C, drawBarrel, drawEnemy, drawHero, drawSoldier, drawTower, makeButton, txt } from './draw';
import type { Scene, Screen } from './screen';

type Sel =
  | { k: 'none' }
  | { k: 'slot'; slot: number; armed: string | null }
  | { k: 'tower'; slot: number; armed: 'upgrade' | 'sell' | null }
  | { k: 'rally'; slot: number }
  | { k: 'hero'; id: number }
  | { k: 'wave' };

interface Ptr { x: number; y: number; sx: number; sy: number; mode: 'tap' | 'heroDrag' | 'pan' | 'pinch'; heroId?: number; moved: boolean; ui?: Btn }
interface RingBtn { x: number; y: number; r: number; key: string }
interface Fx { g: Container; life: number; max: number; vx: number; vy: number; kind: 'spark' | 'ring' | 'line' | 'text' | 'dust'; r?: number }

interface TowerView { c: Container; body: Graphics; barrel: Graphics; shadow: Graphics; level: number; landed: boolean; recoil: number }
interface EnemyView { c: Container; body: Graphics; ice: Graphics; hp: Graphics }
interface UnitView { c: Container; body: Graphics; hp: Graphics; ring?: Graphics; label?: Text }

export interface BattleDeps { screen: Screen; toMenu: () => void; restart: () => void }

export class Battle implements Scene {
  readonly root = new Container();
  private ctx: Ctx;
  world: World;
  private worldC = new Container();
  private rangeG = new Graphics();
  private ents = new Container();
  private projG = new Graphics();
  private fxC = new Container();
  private overlay = new Container();
  private ringG = new Graphics();
  private ringC = new Container();
  private ui = new Container();
  private modalC = new Container();

  private towerViews = new Map<number, TowerView>();
  private enemyViews = new Map<number, EnemyView>();
  private heroViews = new Map<number, UnitView>();
  private soldierViews = new Map<number, UnitView>();
  private fx: Fx[] = [];
  private shake = 0;

  private sel: Sel = { k: 'none' };
  private ring: RingBtn[] = [];
  private ptrs = new Map<number, Ptr>();
  private pinch: { d0: number; z0: number; wx: number; wy: number } | null = null;
  private uiBtns: Btn[] = [];
  private modalBtns: Btn[] = [];

  private zoom = 1; private camX: number; private camY: number;
  private baseScale = 1;
  private acc = 0;
  paused = false;
  private speed: number;
  private ended = false;

  // HUD
  private livesT = txt('', 17); private goldT = txt('', 17); private waveT = txt('', 15);
  private hudTL = new Container(); private hudTR = new Container(); private hudBL = new Container();
  private speedLbl!: Text;
  private portraits: { c: Container; g: Graphics; t: Text; id: number }[] = [];
  private toastT = txt('', 16); private toastLife = 0;
  private bannerT = txt('', 30); private bannerLife = 0;
  private waveBtn = new Container(); private waveBtnG = new Graphics(); private waveTip = new Container();
  private heroDragG = new Graphics();

  private onHidden = () => { if (document.hidden) this.pauseAndSave(); };
  private onPageHide = () => this.pauseAndSave();

  constructor(private deps: BattleDeps, restored?: World) {
    this.ctx = makeCtx(restored?.levelId ?? 'level1');
    this.world = restored ?? createWorld(this.ctx, (Date.now() % 100000) | 0);
    this.world.events = [];
    this.camX = this.ctx.level.world.width / 2; this.camY = this.ctx.level.world.height / 2;
    const meta = loadMeta();
    this.speed = meta.settings.speed;
    if (!restored) { meta.plays++; saveMeta(meta); }

    this.drawMap();
    this.ents.sortableChildren = true;
    this.worldC.addChild(this.rangeG, this.ents, this.projG, this.fxC, this.overlay);
    this.overlay.addChild(this.heroDragG, this.ringG, this.ringC, this.waveBtn, this.waveTip);
    this.root.addChild(this.worldC, this.ui, this.modalC);
    this.buildWaveButton();
    this.buildHud();
    if (restored) { this.paused = true; this.showPause(); }

    document.addEventListener('visibilitychange', this.onHidden);
    window.addEventListener('pagehide', this.onPageHide);
  }

  destroy() {
    document.removeEventListener('visibilitychange', this.onHidden);
    window.removeEventListener('pagehide', this.onPageHide);
    this.root.destroy({ children: true });
  }

  // ---------------- bản đồ tĩnh ----------------

  private drawMap() {
    const L = this.ctx.level, P = this.ctx.path;
    const g = new Graphics();
    g.rect(-800, -600, L.world.width + 1600, L.world.height + 1200).fill(C.sand);
    // vài vệt muối và nước để mặt đất bớt trống
    const spots = [[90, 200, 70, 30], [700, 120, 60, 26], [140, 420, 80, 22], [520, 160, 40, 16], [760, 300, 50, 70]];
    for (const [x, y, rx, ry] of spots) g.ellipse(x, y, rx, ry).fill({ color: C.sandDark, alpha: 0.55 });
    g.ellipse(760, 440, 120, 50).fill({ color: C.teal, alpha: 0.85 }).stroke({ width: 3, color: C.ink, alpha: 0.4 });
    // đường
    const pts = P.pts;
    const line = (w: number, color: number) => {
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.stroke({ width: w, color, cap: 'round', join: 'round' });
    };
    line(L.path.roadWidth + 8, C.roadEdge);
    line(L.path.roadWidth, C.road);
    // vạch giữa đường kiểu quốc lộ
    for (let d = 20; d < P.length; d += 40) {
      const a = P.at(d), b = P.at(d + 16);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }
    g.stroke({ width: 3, color: 0xf3e2b8, alpha: 0.7 });
    // trạm ở cuối đường
    const end = P.at(P.length);
    g.roundRect(end.x - 6, end.y - 40, 64, 80, 10).fill(C.armor).stroke({ width: 3, color: C.ink });
    g.rect(end.x + 6, end.y - 28, 40, 12).fill(C.accent);
    g.circle(end.x + 26, end.y + 12, 10).fill(C.teal).stroke({ width: 2.5, color: C.ink });
    // ô tháp
    for (const s of this.ctx.slots) {
      g.ellipse(s.x, s.y + 4, 24, 15).fill({ color: C.ink, alpha: 0.18 });
      g.ellipse(s.x, s.y + 2, 22, 13).fill(0xb9b1a2).stroke({ width: 2.5, color: C.ink });
      g.rect(s.x - 8, s.y, 16, 4).fill({ color: C.accent, alpha: 0.8 });
    }
    this.worldC.addChild(g);
  }

  private buildWaveButton() {
    const p = this.ctx.path.at(60);
    this.waveBtn.position.set(p.x, p.y);
    this.waveBtn.addChild(this.waveBtnG);
  }

  // ---------------- HUD ----------------

  private buildHud() {
    const panel = new Graphics();
    panel.roundRect(0, 0, 250, 38, 12).fill({ color: C.ink, alpha: 0.78 });
    panel.circle(20, 19, 8).fill(C.accent).stroke({ width: 2, color: C.armor });
    panel.poly([96, 10, 105, 19, 96, 28, 87, 19]).fill(C.gold).stroke({ width: 2, color: C.ink });
    this.livesT.anchor.set(0, 0.5); this.livesT.position.set(34, 19);
    this.goldT.anchor.set(0, 0.5); this.goldT.position.set(112, 19);
    this.waveT.anchor.set(0, 0.5); this.waveT.position.set(172, 19);
    this.hudTL.addChild(panel, this.livesT, this.goldT, this.waveT);

    const pause = makeButton('II', 46, 46, C.ink, 18);
    pause.view.position.set(-23, 23);
    const spd = makeButton('1×', 58, 46, C.ink, 17);
    spd.view.position.set(-46 - 10 - 29, 23);
    this.speedLbl = spd.label;
    this.hudTR.addChild(pause.view, spd.view);

    this.uiBtns.push(
      { view: pause.view, hit: () => this.rectOf(pause.view, 46, 46), onTap: () => { this.paused = true; this.showPause(); } },
      { view: spd.view, hit: () => this.rectOf(spd.view, 58, 46), onTap: () => this.cycleSpeed() },
    );

    this.world.heroes.forEach((h, i) => {
      const c = new Container();
      const g = new Graphics();
      const t = txt(this.ctx.heroes[h.type].name, 13);
      t.position.set(0, 33);
      c.addChild(g, t);
      c.position.set(30 + i * 66, -46);
      this.hudBL.addChild(c);
      this.portraits.push({ c, g, t, id: h.id });
      this.uiBtns.push({ view: c, hit: () => this.rectOf(c, 60, 60), onTap: () => this.tapPortrait(h.id) });
    });

    this.toastT.alpha = 0; this.bannerT.alpha = 0;
    this.ui.addChild(this.hudTL, this.hudTR, this.hudBL, this.toastT, this.bannerT);
    this.updateSpeedLabel();
  }

  private rectOf(v: Container, w: number, h: number) {
    const p = v.getGlobalPosition();
    // Toạ độ toàn cục đã qua phép xoay của root; đổi về khung ngang.
    const s = this.deps.screen;
    const lp = s.rotated ? { x: p.y, y: window.innerWidth - p.x } : p;
    const k = s.ui;
    return { x: lp.x - (w * k) / 2, y: lp.y - (h * k) / 2, w: w * k, h: h * k };
  }

  layout() {
    const s = this.deps.screen;
    const W = this.ctx.level.world;
    this.baseScale = Math.min(s.LW / W.width, s.LH / W.height);
    this.applyCamera();
    const k = s.ui;
    this.hudTL.scale.set(k); this.hudTL.position.set(s.safe.l + 8, s.safe.t + 8);
    this.hudTR.scale.set(k); this.hudTR.position.set(s.LW - s.safe.r - 8, s.safe.t + 8);
    this.hudBL.scale.set(k); this.hudBL.position.set(s.safe.l + 8, s.LH - s.safe.b - 8);
    this.toastT.scale.set(k); this.toastT.position.set(s.LW / 2, s.safe.t + 30 * k);
    this.bannerT.scale.set(k); this.bannerT.position.set(s.LW / 2, s.LH * 0.32);
    this.layoutModal();
  }

  private applyCamera() {
    const s = this.deps.screen, W = this.ctx.level.world;
    const sc = this.baseScale * this.zoom;
    const halfW = s.LW / 2 / sc, halfH = s.LH / 2 / sc;
    // Khi phóng to, giữ khung nhìn trong bản đồ.
    this.camX = halfW * 2 >= W.width ? W.width / 2 : Math.max(halfW, Math.min(W.width - halfW, this.camX));
    this.camY = halfH * 2 >= W.height ? W.height / 2 : Math.max(halfH, Math.min(W.height - halfH, this.camY));
    this.worldC.scale.set(sc);
    this.worldC.position.set(s.LW / 2 - this.camX * sc, s.LH / 2 - this.camY * sc);
  }

  private toWorld(x: number, y: number) {
    const sc = this.worldC.scale.x;
    return { x: (x - this.worldC.x) / sc, y: (y - this.worldC.y) / sc };
  }

  private cycleSpeed() {
    const opts = this.ctx.rules.speedOptions;
    this.speed = opts[(opts.indexOf(this.speed) + 1) % opts.length] ?? 1;
    const m = loadMeta(); m.settings.speed = this.speed; saveMeta(m);
    this.updateSpeedLabel();
  }
  private updateSpeedLabel() { this.speedLbl.text = this.speed === 0.5 ? '½×' : `${this.speed}×`; }

  private toast(msg: string) { this.toastT.text = msg; this.toastLife = 1.6; }
  private banner(msg: string) { this.bannerT.text = msg; this.bannerLife = 1.4; }

  // ---------------- lệnh ----------------

  private cmd(c: Command): boolean {
    const r = applyCommand(this.world, this.ctx, c);
    if (!r.ok) { this.toast(r.reason); return false; }
    this.drainEvents();
    return true;
  }

  private tapPortrait(id: number) {
    const h = this.world.heroes.find(x => x.id === id)!;
    if (h.respawnAt > 0) { this.toast(`${this.ctx.heroes[h.type].name} đang hồi sức`); return; }
    this.sel = this.sel.k === 'hero' && this.sel.id === id ? { k: 'none' } : { k: 'hero', id };
  }

  // ---------------- chạm ----------------

  down(id: number, x: number, y: number) {
    const p: Ptr = { x, y, sx: x, sy: y, mode: 'tap', moved: false };
    if (this.modalBtns.length) { this.ptrs.set(id, p); return; }
    this.ptrs.set(id, p);
    if (this.ptrs.size === 2) {
      const [a, b] = [...this.ptrs.values()];
      for (const q of this.ptrs.values()) q.mode = 'pinch';
      const mid = this.toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
      this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: this.zoom, wx: mid.x, wy: mid.y };
      return;
    }
    const ui = this.hitUi(x, y);
    if (ui) { p.ui = ui; return; }
    const w = this.toWorld(x, y);
    const h = this.heroAt(w.x, w.y);
    if (h) { p.mode = 'heroDrag'; p.heroId = h; }
  }

  move(id: number, x: number, y: number) {
    const p = this.ptrs.get(id);
    if (!p) return;
    const dx = x - p.x, dy = y - p.y;
    p.x = x; p.y = y;
    if (Math.hypot(x - p.sx, y - p.sy) > 10) p.moved = true;
    if (p.mode === 'pinch' && this.pinch && this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.zoom = Math.max(1, Math.min(this.ctx.rules.maxZoom, this.pinch.z0 * d / this.pinch.d0));
      // giữ điểm giữa hai ngón cố định trên bản đồ
      const sc = this.baseScale * this.zoom, s = this.deps.screen;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.camX = this.pinch.wx - (mx - s.LW / 2) / sc;
      this.camY = this.pinch.wy - (my - s.LH / 2) / sc;
      this.applyCamera();
      return;
    }
    if (p.mode === 'tap' && p.moved && !p.ui && this.zoom > 1.01) p.mode = 'pan';
    if (p.mode === 'pan') {
      const sc = this.worldC.scale.x;
      this.camX -= dx / sc; this.camY -= dy / sc;
      this.applyCamera();
    }
  }

  up(id: number, x: number, y: number) {
    const p = this.ptrs.get(id);
    this.ptrs.delete(id);
    if (!p) return;
    if (this.modalBtns.length) {
      if (!p.moved) { const b = this.modalBtns.find(b => inRect(x, y, b.hit())); b?.onTap(); }
      return;
    }
    if (p.mode === 'pinch') { if (this.ptrs.size === 0) this.pinch = null; return; }
    this.heroDragG.clear();
    if (p.ui) { if (inRect(x, y, p.ui.hit())) p.ui.onTap(); return; }
    const w = this.toWorld(x, y);
    if (p.mode === 'heroDrag' && p.heroId) {
      if (p.moved) { this.cmd({ c: 'moveHero', hero: p.heroId, x: w.x, y: w.y }); this.sel = { k: 'none' }; }
      else this.sel = this.sel.k === 'hero' && this.sel.id === p.heroId ? { k: 'none' } : { k: 'hero', id: p.heroId };
      return;
    }
    if (p.mode === 'pan' || p.moved) return;
    this.tapWorld(w.x, w.y);
  }

  cancel(id: number) { this.ptrs.delete(id); this.heroDragG.clear(); if (this.ptrs.size < 2) this.pinch = null; }

  private hitUi(x: number, y: number): Btn | undefined {
    return this.uiBtns.find(b => b.view.visible && (!b.enabled || b.enabled()) && inRect(x, y, b.hit()));
  }

  private heroAt(x: number, y: number): number | 0 {
    for (const h of this.world.heroes) if (h.respawnAt === 0 && Math.hypot(h.x - x, h.y - 4 - y) < 22) return h.id;
    return 0;
  }

  private slotAt(x: number, y: number): number {
    return this.ctx.slots.findIndex(s => Math.hypot(s.x - x, (s.y - 8 - y) * 0.9) < 26);
  }

  private tapWorld(x: number, y: number) {
    // 1. nút trên vòng chọn
    const rb = this.ring.find(b => Math.hypot(b.x - x, b.y - y) <= b.r + 4);
    if (rb) { this.tapRing(rb.key); return; }
    // 2. nút gọi đợt
    if (this.waveBtn.visible && Math.hypot(this.waveBtn.x - x, this.waveBtn.y - y) < 26 * this.waveBtn.scale.x) {
      if (this.sel.k === 'wave') { this.sel = { k: 'none' }; this.cmd({ c: 'callWave' }); }
      else this.sel = { k: 'wave' };
      return;
    }
    // 3. chọn điểm tập kết
    if (this.sel.k === 'rally') {
      const slot = this.sel.slot;
      this.sel = { k: 'none' };
      this.cmd({ c: 'rally', slot, x, y });
      return;
    }
    const slot = this.slotAt(x, y);
    // 4. hero đang được chọn: chạm đất để đi tới
    if (this.sel.k === 'hero' && slot < 0) {
      const id = this.sel.id;
      this.sel = { k: 'none' };
      if (this.cmd({ c: 'moveHero', hero: id, x, y })) this.spawnMarker(x, y);
      return;
    }
    // 5. ô tháp
    if (slot >= 0) {
      const t = towerAt(this.world, slot);
      if (t) this.sel = this.sel.k === 'tower' && this.sel.slot === slot ? { k: 'none' } : { k: 'tower', slot, armed: null };
      else this.sel = this.sel.k === 'slot' && this.sel.slot === slot ? { k: 'none' } : { k: 'slot', slot, armed: null };
      return;
    }
    this.sel = { k: 'none' };
  }

  private tapRing(key: string) {
    const sel = this.sel;
    if (sel.k === 'slot') {
      if (sel.armed === key) {
        this.sel = { k: 'none' };
        this.cmd({ c: 'build', slot: sel.slot, type: key });
      } else {
        if (this.world.gold < this.ctx.towers[key].cost) { this.toast('Không đủ vàng'); return; }
        sel.armed = key;
      }
    } else if (sel.k === 'tower') {
      if (key === 'rally') { this.sel = { k: 'rally', slot: sel.slot }; return; }
      const k2 = key as 'upgrade' | 'sell';
      if (sel.armed === k2) {
        this.sel = { k: 'none' };
        this.cmd(k2 === 'upgrade' ? { c: 'upgrade', slot: sel.slot } : { c: 'sell', slot: sel.slot });
      } else {
        const t = towerAt(this.world, sel.slot);
        if (k2 === 'upgrade' && t && this.world.gold < upgradeCost(this.ctx, t)) { this.toast('Không đủ vàng'); return; }
        sel.armed = k2;
      }
    }
  }

  // ---------------- vòng lặp ----------------

  update(dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.1);
    const tick = this.ctx.dt;
    if (!this.paused && !this.ended) {
      this.acc += dt * this.speed;
      let n = 0;
      while (this.acc >= tick && n < 8) {
        step(this.world, this.ctx);
        this.drainEvents();
        this.acc -= tick; n++;
        if (this.world.result) break;
      }
      if (n === 8) this.acc = 0;
    }
    const alpha = this.paused || this.ended ? 1 : Math.min(1, this.acc / tick);
    this.sync(alpha);
    this.updateFx(this.paused ? 0 : dt);
    this.drawSelection();
    this.updateHud(dt);
    // rung màn hình
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 30);
      this.root.position.set((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    } else this.root.position.set(0, 0);
  }

  private drainEvents() {
    const evs = this.world.events;
    this.world.events = [];
    for (const e of evs) this.onEvent(e);
  }

  private onEvent(e: GameEvent) {
    switch (e.k) {
      case 'shot': {
        const t = this.world.towers.find(t => t.id === e.tower);
        if (!t) break;
        const v = this.towerViews.get(t.id);
        if (v) v.recoil = 0.09;
        if (t.type === 'machinegun') {
          const a = Math.atan2(e.ty - e.y, e.tx - e.x);
          this.lineFx(e.x + Math.cos(a) * 20, e.y - 12 + Math.sin(a) * 20, e.tx + (Math.random() - 0.5) * 4, e.ty - 4, C.accent, 2.2, 0.06);
        } else if (t.type === 'cannon') {
          this.sparkBurst(e.x, e.y - 14, 4, 0xffd27a, 50);
        }
        break;
      }
      case 'heroShot': this.lineFx(e.x + 10, e.y - 6, e.tx, e.ty - 4, C.red, 3, 0.1); break;
      case 'explode': {
        this.ringFx(e.x, e.y, e.r, C.accent);
        this.sparkBurst(e.x, e.y, 8, 0xd9b27a, 90);
        this.shake = Math.max(this.shake, 3);
        break;
      }
      case 'die': {
        this.sparkBurst(e.x, e.y, 7, C.robot, 110);
        this.sparkBurst(e.x, e.y, 3, 0x9aa1ab, 80);
        this.textFx(e.x, e.y - 18, `+${e.gold}`, C.gold, 13);
        break;
      }
      case 'leak': this.shake = Math.max(this.shake, 5); this.livesT.scale.set(1.5); break;
      case 'sell': {
        const s = this.ctx.slots[e.slot];
        this.textFx(s.x, s.y - 30, `+${e.refund}`, C.gold, 15);
        this.sparkBurst(s.x, s.y, 8, 0x8a8f98, 80);
        break;
      }
      case 'upgrade': {
        const s = this.ctx.slots[e.slot];
        this.ringFx(s.x, s.y - 10, 34, C.gold);
        break;
      }
      case 'waveStart': {
        this.banner(`Đợt ${e.wave}`);
        if (e.bonus > 0) this.toast(`Gọi sớm: +${e.bonus} vàng`);
        saveBattle(this.world);
        break;
      }
      case 'soldierDie': this.sparkBurst(e.x, e.y, 5, C.armor, 60); break;
      case 'heroDie': {
        const h = this.world.heroes.find(h => h.id === e.hero);
        if (h) this.toast(`${this.ctx.heroes[h.type].name} gục, ${this.ctx.heroes[h.type].respawnSeconds} giây sau quay lại`);
        if (this.sel.k === 'hero' && this.sel.id === e.hero) this.sel = { k: 'none' };
        break;
      }
      case 'end': this.finish(e.result); break;
    }
  }

  // ---------------- đồng bộ hình ----------------

  private sync(a: number) {
    const w = this.world;
    const tNow = w.time + (this.paused ? 0 : this.acc);
    const lerp = (p: number, c: number) => p + (c - p) * a;

    // tháp
    const seenT = new Set<number>();
    for (const t of w.towers) {
      seenT.add(t.id);
      let v = this.towerViews.get(t.id);
      const s = this.ctx.slots[t.slot];
      if (!v) {
        const c = new Container(), body = new Graphics(), barrel = new Graphics(), shadow = new Graphics();
        shadow.ellipse(0, 0, 22, 12).fill({ color: C.ink, alpha: 0.3 });
        shadow.position.set(s.x, s.y + 4);
        c.addChild(body, barrel);
        barrel.position.set(0, t.type === 'cannon' ? -12 : -12);
        drawTower(body, t.type, t.level);
        drawBarrel(barrel, t.type);
        this.ents.addChild(shadow, c);
        v = { c, body, barrel, shadow, level: t.level, landed: tNow >= t.activeAt, recoil: 0 };
        this.towerViews.set(t.id, v);
      }
      if (v.level !== t.level) { drawTower(v.body, t.type, t.level); v.level = t.level; }
      const drop = Math.max(0, t.activeAt - tNow) / this.ctx.rules.buildDropSeconds;
      v.c.position.set(s.x, s.y - drop * drop * 420);
      v.c.zIndex = s.y;
      v.shadow.scale.set(1 - drop * 0.6);
      v.shadow.alpha = 1 - drop * 0.5;
      if (!v.landed && drop <= 0) {
        v.landed = true;
        this.shake = Math.max(this.shake, 6);
        this.dustFx(s.x, s.y + 6);
        try { navigator.vibrate?.(18); } catch { /* iPhone không rung được từ web */ }
      }
      v.barrel.rotation = t.aim;
      v.recoil = Math.max(0, v.recoil - 1 / 60);
      v.barrel.x = -Math.cos(t.aim) * v.recoil * 40;
      v.barrel.y = -12 - Math.sin(t.aim) * v.recoil * 40;
    }
    for (const [id, v] of this.towerViews) if (!seenT.has(id)) { v.c.destroy({ children: true }); v.shadow.destroy(); this.towerViews.delete(id); }

    // địch
    const seenE = new Set<number>();
    for (const e of w.enemies) {
      if (e.hp <= 0) continue;
      seenE.add(e.id);
      const def = this.ctx.enemies[e.type];
      let v = this.enemyViews.get(e.id);
      if (!v) {
        const c = new Container(), body = new Graphics(), ice = new Graphics(), hp = new Graphics();
        drawEnemy(body, e.type, def.size);
        ice.roundRect(-def.size - 2, -def.size - 2, def.size * 2 + 4, def.size * 2 + 4, 4).fill({ color: C.ice, alpha: 0.45 });
        const sh = new Graphics(); sh.ellipse(0, def.size * 0.9, def.size * 1.1, def.size * 0.4).fill({ color: C.ink, alpha: 0.25 });
        c.addChild(sh, body, ice, hp);
        this.ents.addChild(c);
        v = { c, body, ice, hp };
        this.enemyViews.set(e.id, v);
      }
      const x = lerp(e.px, e.x), y = lerp(e.py, e.y);
      v.c.position.set(x, y);
      v.c.zIndex = y;
      const dir = x - e.px;
      if (Math.abs(dir) > 0.01) v.body.scale.x = dir >= 0 ? 1 : -1;
      v.body.alpha = e.flash > 0 ? 0.55 : 1;
      v.ice.visible = w.time < e.slowUntil;
      v.hp.clear();
      if (e.hp < e.maxHp) bar(v.hp, 0, -def.size - 9, Math.max(20, def.size * 2.2), e.hp / e.maxHp, e.hp / e.maxHp > 0.4 ? C.hp : C.red);
    }
    for (const [id, v] of this.enemyViews) if (!seenE.has(id)) { v.c.destroy({ children: true }); this.enemyViews.delete(id); }

    // lính
    const seenS = new Set<number>();
    for (const t of w.towers) for (const s of t.soldiers) {
      if (s.respawnAt > 0) continue;
      seenS.add(s.id);
      let v = this.soldierViews.get(s.id);
      if (!v) {
        const c = new Container(), body = new Graphics(), hp = new Graphics();
        drawSoldier(body); c.addChild(body, hp); this.ents.addChild(c);
        v = { c, body, hp }; this.soldierViews.set(s.id, v);
      }
      const x = lerp(s.px, s.x), y = lerp(s.py, s.y);
      v.c.position.set(x, y); v.c.zIndex = y;
      v.hp.clear();
      if (s.hp < s.maxHp) bar(v.hp, 0, -17, 16, s.hp / s.maxHp);
    }
    for (const [id, v] of this.soldierViews) if (!seenS.has(id)) { v.c.destroy({ children: true }); this.soldierViews.delete(id); }

    // hero
    w.heroes.forEach((h, i) => {
      let v = this.heroViews.get(h.id);
      if (!v) {
        const c = new Container(), body = new Graphics(), hp = new Graphics(), ring = new Graphics();
        drawHero(body, h.type);
        const label = txt('', 12);
        label.position.set(0, -34);
        c.addChild(ring, body, hp, label);
        this.ents.addChild(c);
        v = { c, body, hp, ring, label };
        this.heroViews.set(h.id, v);
      }
      const dead = h.respawnAt > 0;
      const st = this.ctx.heroStarts[i];
      const x = dead ? st.x : lerp(h.px, h.x), y = dead ? st.y : lerp(h.py, h.y);
      v.c.position.set(x, y); v.c.zIndex = y + 1;
      v.c.alpha = dead ? 0.35 : 1;
      v.body.scale.x = h.facing;
      v.hp.clear();
      if (!dead) bar(v.hp, 0, -24, 26, h.hp / h.maxHp);
      v.label!.text = dead ? `${Math.ceil(h.respawnAt - w.time)}` : '';
      const selected = this.sel.k === 'hero' && this.sel.id === h.id;
      v.ring!.clear();
      if (selected) v.ring!.ellipse(0, 10, 20, 9).stroke({ width: 3, color: C.accent });
      if (!dead && h.moving) {
        // cờ đích
        v.ring!.moveTo(h.ax - x, h.ay - y).lineTo(h.ax - x, h.ay - y - 16).stroke({ width: 2, color: C.ink });
        v.ring!.poly([h.ax - x, h.ay - y - 16, h.ax - x + 10, h.ay - y - 12, h.ax - x, h.ay - y - 8]).fill(C.accent);
      }
    });

    // đạn bay
    const g = this.projG;
    g.clear();
    for (const p of w.projectiles) {
      const t = Math.min(1, (p.t + (this.paused ? 0 : this.acc)) / p.flight);
      const x = p.sx + (p.tx - p.sx) * t, y = p.sy + (p.ty - p.sy) * t;
      if (p.kind === 'shell') {
        const z = 4 * 70 * t * (1 - t);
        g.ellipse(x, y + 4, 5, 2.5).fill({ color: C.ink, alpha: 0.25 });
        g.circle(x, y - z, 5.5).fill(0x30363f).stroke({ width: 2, color: C.ink });
      } else {
        const ang = Math.atan2(p.ty - p.sy, p.tx - p.sx);
        const cx = Math.cos(ang), sy = Math.sin(ang);
        g.poly([x + cx * 8, y + sy * 8, x - sy * 3, y + cx * 3, x - cx * 6, y - sy * 6, x + sy * 3, y - cx * 3])
          .fill(C.ice).stroke({ width: 1.5, color: C.ink });
      }
    }

    // nút gọi đợt
    const callable = canCallWave(w);
    this.waveBtn.visible = callable;
    this.waveBtn.scale.set(Math.max(1, 23 / (20 * this.worldC.scale.x)));
    if (callable) {
      const pulse = 1 + Math.sin(performance.now() / 180) * 0.08;
      const bg = this.waveBtnG;
      bg.clear();
      const frac = w.wave.phase === 'countdown' ? w.wave.countdown / this.ctx.rules.nextWaveDelay : 1;
      bg.circle(0, 0, 20 * pulse).fill(this.sel.k === 'wave' ? C.accent : C.ink).stroke({ width: 3, color: C.armor });
      if (w.wave.phase === 'countdown') bg.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac).stroke({ width: 3.5, color: C.gold });
      bg.poly([-7, -9, 3, 0, -7, 9]).fill(C.armor);
      bg.poly([1, -9, 11, 0, 1, 9]).fill(C.armor);
    }
    if (!callable && this.sel.k === 'wave') this.sel = { k: 'none' };
  }

  // ---------------- vòng chọn và tầm bắn ----------------

  private drawSelection() {
    const g = this.ringG, r = this.rangeG;
    g.clear(); r.clear();
    this.ringC.removeChildren().forEach(c => c.destroy({ children: true }));
    this.waveTip.removeChildren().forEach(c => c.destroy({ children: true }));
    this.ring = [];
    const sel = this.sel;
    const T = this.ctx.towers;
    // Nút vòng chọn tối thiểu ~46 điểm trên màn hình, kể cả khi bản đồ thu nhỏ.
    const k = Math.max(1, 23 / (20 * this.worldC.scale.x));

    const rangeCircle = (x: number, y: number, rad: number, color = C.armor) => {
      r.circle(x, y, rad).fill({ color, alpha: 0.13 }).stroke({ width: 2, color, alpha: 0.6 });
    };
    const btn = (x: number, y: number, key: string, armed: boolean, enabled: boolean, draw: (c: Container) => void, label: string) => {
      g.circle(x, y, 20 * k).fill(armed ? C.accent : C.ink).stroke({ width: 3, color: enabled ? C.armor : 0x6b7280 });
      const c = new Container(); c.position.set(x, y); c.scale.set(k); c.alpha = enabled ? 1 : 0.45;
      if (armed) {
        const ok = new Graphics(); ok.moveTo(-8, 0).lineTo(-2, 7).lineTo(9, -7).stroke({ width: 4, color: C.armor, cap: 'round', join: 'round' });
        c.addChild(ok);
      } else draw(c);
      const t = txt(label, 11, enabled ? C.gold : 0x9ca3af); t.position.set(0, 27); c.addChild(t);
      this.ringC.addChild(c);
      this.ring.push({ x, y, r: 21 * k, key });
    };

    if (sel.k === 'slot') {
      const s = this.ctx.slots[sel.slot];
      g.circle(s.x, s.y - 6, 46 * k).stroke({ width: 2, color: C.armor, alpha: 0.5 });
      if (sel.armed) rangeCircle(s.x, s.y, towerRange(this.ctx, sel.armed) || (T[sel.armed].rallyRange ?? 0));
      const angles = [-135, -45, 135, 45];
      this.ctx.level.towers.forEach((type, i) => {
        const a = (angles[i] * Math.PI) / 180;
        const x = s.x + Math.cos(a) * 46 * k, y = s.y - 6 + Math.sin(a) * 46 * k;
        btn(x, y, type, sel.armed === type, this.world.gold >= T[type].cost, c => {
          const ic = new Graphics(); drawTower(ic, type, 1, 0.5); ic.y = 6; c.addChild(ic);
        }, `${T[type].cost}`);
      });
      if (sel.armed) {
        const name = txt(T[sel.armed].name, 13); name.scale.set(k); name.position.set(s.x, s.y - 6 - 80 * k); this.ringC.addChild(name);
      }
    } else if (sel.k === 'tower' || sel.k === 'rally') {
      const t = towerAt(this.world, sel.slot);
      if (!t) { this.sel = { k: 'none' }; return; }
      const s = this.ctx.slots[sel.slot];
      const def = T[t.type];
      if (sel.k === 'rally') {
        rangeCircle(s.x, s.y, def.rallyRange ?? 0, C.teal);
        const hint = txt('Chạm lên đường để đặt điểm tập kết', 12); hint.scale.set(k); hint.position.set(s.x, s.y - 70 * k); this.ringC.addChild(hint);
        return;
      }
      if (def.range) rangeCircle(s.x, s.y, def.range);
      if (def.soldiers) { g.circle(t.rally.x, t.rally.y, 8).stroke({ width: 2, color: C.teal }); }
      g.circle(s.x, s.y - 6, 46 * k).stroke({ width: 2, color: C.armor, alpha: 0.5 });
      const name = txt(`${def.name} · cấp ${t.level}`, 13); name.scale.set(k); name.position.set(s.x, s.y - 6 - 82 * k); this.ringC.addChild(name);
      if (t.level < this.ctx.level.maxTowerLevel) {
        const cost = upgradeCost(this.ctx, t);
        btn(s.x, s.y - 6 - 46 * k, 'upgrade', sel.armed === 'upgrade', this.world.gold >= cost, c => {
          const ic = new Graphics(); ic.poly([0, -10, 9, 3, 3, 3, 3, 9, -3, 9, -3, 3, -9, 3]).fill(C.gold).stroke({ width: 2, color: C.ink }); c.addChild(ic);
        }, `${cost}`);
      } else {
        const m = txt('Tối đa ở màn này', 11, 0x9ca3af); m.scale.set(k); m.position.set(s.x, s.y - 6 - 46 * k); this.ringC.addChild(m);
      }
      btn(s.x, s.y - 6 + 46 * k, 'sell', sel.armed === 'sell', true, c => { const ic = txt('Bán', 12); c.addChild(ic); }, `+${sellValue(this.ctx, t)}`);
      if (def.soldiers) btn(s.x + 46 * k, s.y - 6, 'rally', false, true, c => {
        const ic = new Graphics();
        ic.moveTo(-4, 10).lineTo(-4, -10).stroke({ width: 3, color: C.armor });
        ic.poly([-4, -10, 9, -5, -4, 0]).fill(C.accent);
        c.addChild(ic);
      }, 'Tập kết');
    } else if (sel.k === 'wave') {
      const w = this.world;
      const idx = w.wave.started;
      const groups = this.ctx.level.waves[idx];
      if (!groups) return;
      const lines = [`Đợt ${idx + 1}/${this.ctx.level.waves.length}`];
      for (const gr of groups) lines.push(`${gr.count} ${this.ctx.enemies[gr.enemy].name}`);
      const bonus = earlyBonus(this.ctx, w);
      lines.push(bonus > 0 ? `Gọi sớm: +${bonus} vàng` : 'Chạm lần nữa để gọi');
      const box = new Graphics();
      const hgt = lines.length * 17 + 14;
      box.roundRect(0, 0, 150, hgt, 10).fill({ color: C.ink, alpha: 0.88 }).stroke({ width: 2, color: C.armor });
      const c = new Container(); c.addChild(box);
      lines.forEach((l, i) => { const t = txt(l, 12, i === lines.length - 1 ? C.gold : C.armor); t.anchor.set(0, 0.5); t.position.set(10, 15 + i * 17); c.addChild(t); });
      c.scale.set(k); c.position.set(this.waveBtn.x + 28, this.waveBtn.y + 10);
      this.waveTip.addChild(c);
    }

    // kéo hero: vẽ đường đi
    for (const p of this.ptrs.values()) {
      if (p.mode === 'heroDrag' && p.moved && p.heroId) {
        const h = this.world.heroes.find(x => x.id === p.heroId)!;
        const to = this.toWorld(p.x, p.y);
        const hg = this.heroDragG;
        hg.clear();
        hg.moveTo(h.x, h.y).lineTo(to.x, to.y).stroke({ width: 3, color: C.accent, alpha: 0.8 });
        hg.circle(to.x, to.y, 12).stroke({ width: 3, color: C.accent });
      }
    }
  }

  // ---------------- hiệu ứng ----------------

  private lineFx(x1: number, y1: number, x2: number, y2: number, color: number, width: number, life: number) {
    const g = new Graphics();
    g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width, color, cap: 'round' });
    this.fxC.addChild(g);
    this.fx.push({ g, life, max: life, vx: 0, vy: 0, kind: 'line' });
  }
  private ringFx(x: number, y: number, r: number, color: number) {
    const g = new Graphics();
    g.circle(0, 0, r).stroke({ width: 4, color });
    g.position.set(x, y);
    this.fxC.addChild(g);
    this.fx.push({ g, life: 0.3, max: 0.3, vx: 0, vy: 0, kind: 'ring' });
  }
  private sparkBurst(x: number, y: number, n: number, color: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const g = new Graphics();
      const s = 2 + Math.random() * 3;
      g.rect(-s / 2, -s / 2, s, s).fill(color).stroke({ width: 1, color: C.ink });
      g.position.set(x, y);
      const a = Math.random() * Math.PI * 2, v = speed * (0.5 + Math.random() * 0.7);
      this.fxC.addChild(g);
      this.fx.push({ g, life: 0.45, max: 0.45, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, kind: 'spark' });
    }
  }
  private dustFx(x: number, y: number) {
    for (let i = 0; i < 10; i++) {
      const g = new Graphics();
      g.circle(0, 0, 5 + Math.random() * 5).fill({ color: 0xf3e2b8, alpha: 0.9 });
      g.position.set(x, y);
      const a = (i / 10) * Math.PI * 2;
      this.fxC.addChild(g);
      this.fx.push({ g, life: 0.5, max: 0.5, vx: Math.cos(a) * 70, vy: Math.sin(a) * 30, kind: 'dust' });
    }
    this.ringFx(x, y, 30, 0xf3e2b8);
  }
  private textFx(x: number, y: number, s: string, color: number, size: number) {
    const t = txt(s, size, color);
    t.position.set(x, y);
    this.fxC.addChild(t);
    this.fx.push({ g: t, life: 0.8, max: 0.8, vx: 0, vy: -30, kind: 'text' });
  }
  private spawnMarker(x: number, y: number) { this.ringFx(x, y, 14, C.accent); }

  private updateFx(dt: number) {
    const keep: Fx[] = [];
    for (const f of this.fx) {
      f.life -= dt || 1 / 60;
      if (f.life <= 0) { f.g.destroy(); continue; }
      const k = f.life / f.max;
      f.g.x += f.vx * (dt || 0); f.g.y += f.vy * (dt || 0);
      if (f.kind === 'spark') { f.vy += 260 * dt; f.g.alpha = k; }
      else if (f.kind === 'ring') { f.g.scale.set(1.4 - k * 0.6); f.g.alpha = k; }
      else if (f.kind === 'dust') { f.g.alpha = k * 0.9; f.g.scale.set(1 + (1 - k)); f.vx *= 0.9; f.vy *= 0.9; }
      else f.g.alpha = Math.min(1, k * 2);
      keep.push(f);
    }
    this.fx = keep;
  }

  private updateHud(dt: number) {
    const w = this.world;
    this.livesT.text = `${w.lives}`;
    this.goldT.text = `${w.gold}`;
    this.waveT.text = `Đợt ${Math.max(1, w.wave.started)}/${this.ctx.level.waves.length}`;
    if (this.livesT.scale.x > 1) this.livesT.scale.set(Math.max(1, this.livesT.scale.x - dt * 2));
    for (const p of this.portraits) {
      const h = w.heroes.find(x => x.id === p.id)!;
      const sel = this.sel.k === 'hero' && this.sel.id === h.id;
      const dead = h.respawnAt > 0;
      p.g.clear();
      p.g.circle(0, 0, 27).fill(sel ? C.accent : C.ink).stroke({ width: 3, color: C.armor });
      p.g.circle(0, 0, 21).fill(dead ? 0x6b7280 : C.armor).stroke({ width: 2, color: C.ink });
      p.g.roundRect(-11, -9, 22, 8, 3).fill(h.type === 'vy' ? C.red : C.accent);
      if (!dead) p.g.arc(0, 0, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (h.hp / h.maxHp)).stroke({ width: 4, color: C.hp });
      p.t.text = dead ? `${Math.ceil(h.respawnAt - w.time)} giây` : this.ctx.heroes[h.type].name;
    }
    if (this.toastLife > 0) { this.toastLife -= dt; this.toastT.alpha = Math.min(1, this.toastLife * 3); }
    else this.toastT.alpha = 0;
    if (this.bannerLife > 0) {
      this.bannerLife -= dt;
      this.bannerT.alpha = Math.min(1, this.bannerLife * 2.5);
      const k = this.deps.screen.ui;
      this.bannerT.scale.set(k * (1 + Math.max(0, this.bannerLife - 1.1) * 1.5));
    } else this.bannerT.alpha = 0;
  }

  // ---------------- tạm dừng, kết thúc ----------------

  private pauseAndSave() {
    if (this.ended) return;
    saveBattle(this.world);
    if (!this.paused) { this.paused = true; this.showPause(); }
  }

  private modalSpec: { title: string; sub: string; buttons: { label: string; color: number; onTap: () => void }[] } | null = null;

  private showPause() {
    this.sel = { k: 'none' };
    saveBattle(this.world);
    this.showModal('Tạm dừng', `Đợt ${Math.max(1, this.world.wave.started)}/${this.ctx.level.waves.length} · đã lưu`, [
      { label: 'Tiếp tục', color: C.accent, onTap: () => { this.closeModal(); this.paused = false; } },
      { label: 'Chơi lại', color: C.ink, onTap: () => { clearBattle(); this.deps.restart(); } },
      { label: 'Về menu', color: C.ink, onTap: () => { saveBattle(this.world); this.deps.toMenu(); } },
    ]);
  }

  private finish(result: 'win' | 'lose') {
    if (this.ended) return;
    this.ended = true;
    this.sel = { k: 'none' };
    clearBattle();
    const m = loadMeta();
    if (result === 'win') { m.wins++; m.bestLives = Math.max(m.bestLives, this.world.lives); }
    saveMeta(m);
    const s = this.world.stats;
    setTimeout(() => this.showModal(result === 'win' ? 'Giữ được bãi đáp!' : 'Mất bãi đáp',
      result === 'win' ? `Còn ${this.world.lives}/${this.ctx.level.lives} mạng · hạ ${s.kills} địch` : `Thua ở đợt ${this.world.wave.started} · hạ ${s.kills} địch`, [
        { label: 'Chơi lại', color: C.accent, onTap: () => this.deps.restart() },
        { label: 'Về menu', color: C.ink, onTap: () => this.deps.toMenu() },
      ]), 700);
  }

  private showModal(title: string, sub: string, buttons: { label: string; color: number; onTap: () => void }[]) {
    this.modalSpec = { title, sub, buttons };
    this.layoutModal();
  }
  private closeModal() { this.modalSpec = null; this.layoutModal(); }

  private layoutModal() {
    this.modalC.removeChildren().forEach(c => c.destroy({ children: true }));
    this.modalBtns = [];
    const spec = this.modalSpec;
    if (!spec) return;
    const s = this.deps.screen, k = s.ui;
    const dim = new Graphics(); dim.rect(0, 0, s.LW, s.LH).fill({ color: C.dim, alpha: 0.55 });
    this.modalC.addChild(dim);
    const box = new Container();
    box.scale.set(k); box.position.set(s.LW / 2, s.LH / 2);
    const bh = 90 + spec.buttons.length * 58;
    const bg = new Graphics(); bg.roundRect(-150, -bh / 2, 300, bh, 18).fill(C.ink).stroke({ width: 3, color: C.armor });
    const t = txt(spec.title, 26); t.position.set(0, -bh / 2 + 32);
    const st = txt(spec.sub, 14, 0xd1d5db); st.position.set(0, -bh / 2 + 62);
    box.addChild(bg, t, st);
    spec.buttons.forEach((b, i) => {
      const mb = makeButton(b.label, 220, 46, b.color, 18);
      mb.view.position.set(0, -bh / 2 + 110 + i * 58);
      if (b.color === C.ink) mb.bg.tint = 0xcccccc;
      box.addChild(mb.view);
      this.modalBtns.push({ view: mb.view, hit: () => this.rectOf(mb.view, 220, 46), onTap: b.onTap });
    });
    this.modalC.addChild(box);
  }
}

function inRect(x: number, y: number, r: { x: number; y: number; w: number; h: number }) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
