// Cảnh trận: vẽ World qua lớp hình (Art), giao diện trong trận, hướng dẫn, kết thúc có chấm sao.
// Không vẽ trực tiếp nhân vật hay tháp ở đây: mọi hình lấy qua Art, số đo lấy qua Art.unit / Art.towerSpec.

import { Container, Graphics, Text } from 'pixi.js';
import { Ctx, makeCtx, modsFrom, starsFor } from '../core/data';
import {
  applyCommand, canCallWave, Command, createWorld, dropReady, dropUnlocked, earlyBonus, GameEvent, sellValue, slotPos, step,
  towerAt, towerRange, upgradeCost, World,
} from '../core/sim';
import { clearBattle, loadMeta, Meta, saveBattle, saveMeta } from '../save/save';
import { Art } from '../art/registry';
import type { ActorArt, FxArt, MapArt, TowerArt } from '../art/types';
import { star as starPoly } from '../art/icons';
import { audio } from '../audio/audio';
import { bar, Btn, C, hitRect, inRect, makeButton, txt } from './draw';
import { Overlay } from './overlay';
import type { Scene, Screen } from './screen';
import story from '../data/story.json';
import tutorial from '../data/tutorial.json';

type Sel =
  | { k: 'none' }
  | { k: 'slot'; slot: number; armed: string | null }
  | { k: 'tower'; slot: number; armed: 'upgrade' | 'sell' | null }
  | { k: 'rally'; slot: number }
  | { k: 'hero'; id: number }
  | { k: 'drop' }
  | { k: 'wave' };

interface Ptr { x: number; y: number; sx: number; sy: number; mode: 'tap' | 'heroDrag' | 'pan' | 'pinch'; heroId?: number; moved: boolean; ui?: Btn }
interface RingBtn { x: number; y: number; r: number; key: string }
interface Fx { g: Container; life: number; max: number; vx: number; vy: number; kind: 'spark' | 'ring' | 'line' | 'text' | 'dust' | 'pop' | 'streak'; }
interface TowerView { c: Container; art: TowerArt; shadow: Graphics; level: number; landed: boolean; aimTo: number; type: string }
interface EnemyView { art: ActorArt; hp: Graphics; lx: number; ly: number; atkT: number; flash: number }
interface UnitView { art: ActorArt; hp: Graphics; ring?: Graphics; label?: Text; lx: number; ly: number; atkT: number; chute?: Graphics }
interface Tip { id: string; show: string; done: string; point: string | null; text: string; drag?: boolean }

export interface BattleResult { levelId: string; won: boolean; stars: number; firstWin: boolean; prevStars: number }
export interface BattleDeps { screen: Screen; levelId: string; toMap: (r?: BattleResult) => void; restart: () => void }

const ENEMY_CARD_SEEN = (t: string) => 'enemy.' + t;

export class Battle implements Scene {
  readonly root = new Container();
  private ctx: Ctx;
  world: World;
  private map: MapArt;
  private worldC = new Container();
  private rangeG = new Graphics();
  private ents = new Container();
  private projG = new Graphics();
  private beamG = new Graphics();
  private fxC = new Container();
  private overlayW = new Container();
  private ringG = new Graphics();
  private ringC = new Container();
  private ui = new Container();
  private overlay: Overlay;
  private tipUi = new Container();
  private tipWorld = new Graphics();

  private towerViews = new Map<number, TowerView>();
  private enemyViews = new Map<number, EnemyView>();
  private heroViews = new Map<number, UnitView>();
  private soldierViews = new Map<number, UnitView>();
  private deaths: FxArt[] = [];
  private fx: Fx[] = [];
  private beams: { x1: number; y1: number; x2: number; y2: number; life: number; color: number; w: number }[] = [];
  private shake = 0;
  private freeze = 0;

  private sel: Sel = { k: 'none' };
  private ring: RingBtn[] = [];
  private ptrs = new Map<number, Ptr>();
  private pinch: { d0: number; z0: number; wx: number; wy: number } | null = null;
  private uiBtns: Btn[] = [];

  private zoom = 1; private camX: number; private camY: number;
  private baseScale = 1;
  private acc = 0;
  paused = false;
  private speed: number;
  private ended = false;
  private intro = true;
  private meta: Meta;
  private clock = 0;
  private lastPhase: World['wave']['phase'];

  // HUD
  private livesT = txt('', 17); private goldT = txt('', 17); private waveT = txt('', 15);
  private hudTL = new Container(); private hudTR = new Container(); private hudBL = new Container(); private hudBR = new Container();
  private speedLbl!: Text;
  private portraits: { c: Container; ring: Graphics; t: Text; id: number; por: Container }[] = [];
  private dropBtn = new Container(); private dropG = new Graphics(); private dropT = txt('', 12);
  private toastT = txt('', 16); private toastLife = 0;
  private bannerT = txt('', 30); private bannerLife = 0;
  private waveBtns: { c: Container; g: Graphics; path: number }[] = [];
  private waveTip = new Container();
  private heroDragG = new Graphics();

  // hướng dẫn
  private tips: Tip[];
  private tip: Tip | null = null;
  private tipText = txt('', 15, C.armor, { wordWrap: true, wordWrapWidth: 360, align: 'center' });
  private tipBg = new Graphics();
  private pendingCards: (() => void)[] = [];

  private onHidden = () => { if (document.hidden) { this.pauseAndSave(); audio.suspend(true); } else audio.suspend(false); };
  private onPageHide = () => this.pauseAndSave();

  constructor(private deps: BattleDeps, restored?: World) {
    this.meta = loadMeta();
    const levelId = restored?.levelId ?? deps.levelId;
    this.ctx = makeCtx(levelId, restored?.mods ?? modsFrom(this.meta.upgrades));
    this.world = restored ?? createWorld(this.ctx, (Date.now() % 100000) | 0);
    this.world.events = [];
    this.lastPhase = this.world.wave.phase;
    this.camX = this.ctx.level.world.width / 2; this.camY = this.ctx.level.world.height / 2;
    this.speed = this.meta.settings.speed;
    if (!restored) { this.meta.plays++; saveMeta(this.meta); }
    this.tips = ((tutorial as any)[levelId] ?? []) as Tip[];
    this.overlay = new Overlay(deps.screen);

    const L = this.ctx.level;
    this.map = Art.map(L.map, { width: L.world.width, height: L.world.height, paths: this.ctx.paths, roadWidth: L.roadWidth, slots: this.ctx.slots, slotAlt: this.ctx.slotAlt });
    this.map.setBarge?.(this.world.barge, true);
    this.ents.sortableChildren = true;
    this.worldC.addChild(this.map.root, this.rangeG, this.ents, this.projG, this.beamG, this.fxC, this.map.over, this.overlayW);
    this.overlayW.addChild(this.tipWorld, this.heroDragG, this.ringG, this.ringC, this.waveTip);
    this.root.addChild(this.worldC, this.ui, this.tipUi, this.overlay.root);
    this.buildWaveButtons();
    this.buildHud();
    this.tipUi.addChild(this.tipBg, this.tipText);

    audio.music('battle');
    audio.setIntensity(0);
    if (restored) { this.intro = false; this.paused = true; this.showPause(); }
    else {
      // thoại trước trận, rồi mới cho chơi
      const lines = (story.levels as any)[levelId]?.before ?? [];
      this.banner(L.name);
      setTimeout(() => {
        if (this.ended) return;
        this.overlay.dialogue(lines, () => { this.intro = false; this.trigger('start'); });
      }, 900);
    }

    document.addEventListener('visibilitychange', this.onHidden);
    window.addEventListener('pagehide', this.onPageHide);
  }

  destroy() {
    document.removeEventListener('visibilitychange', this.onHidden);
    window.removeEventListener('pagehide', this.onPageHide);
    this.root.destroy({ children: true });
  }

  // ---------------- dựng ----------------

  private buildWaveButtons() {
    this.ctx.paths.forEach((p, i) => {
      const a = p.at(70);
      const c = new Container(), g = new Graphics();
      c.position.set(Math.max(26, Math.min(this.ctx.level.world.width - 26, a.x)), Math.max(26, Math.min(this.ctx.level.world.height - 26, a.y)));
      c.addChild(g);
      this.overlayW.addChild(c);
      this.waveBtns.push({ c, g, path: i });
    });
  }

  private buildHud() {
    const panelG = new Graphics();
    panelG.roundRect(0, 3, 262, 40, 13).fill({ color: 0x000000, alpha: 0.3 });
    panelG.roundRect(0, 0, 262, 40, 13).fill({ color: C.ink, alpha: 0.85 }).stroke({ width: 2, color: 0x3b4656 });
    const li = Art.icon('lives', 24); li.position.set(20, 20);
    const gi = Art.icon('gold', 24); gi.position.set(92, 20);
    const wi = Art.icon('wave', 22); wi.position.set(170, 20);
    this.livesT.anchor.set(0, 0.5); this.livesT.position.set(35, 20);
    this.goldT.anchor.set(0, 0.5); this.goldT.position.set(107, 20);
    this.waveT.anchor.set(0, 0.5); this.waveT.position.set(184, 20);
    this.hudTL.addChild(panelG, li, gi, wi, this.livesT, this.goldT, this.waveT);

    const pause = makeButton('', 46, 46, C.ink, 18);
    pause.view.addChild(Art.icon('pause', 26));
    pause.view.position.set(-23, 23);
    const spd = makeButton('1×', 58, 46, C.ink, 17);
    spd.view.position.set(-46 - 10 - 29, 23);
    this.speedLbl = spd.label;
    this.hudTR.addChild(pause.view, spd.view);
    const s = this.deps.screen;
    this.uiBtns.push(
      { view: pause.view, hit: () => hitRect(s, pause.view, 46, 46), onTap: () => { if (!this.ended) { this.paused = true; this.showPause(); } } },
      { view: spd.view, hit: () => hitRect(s, spd.view, 58, 46), onTap: () => this.cycleSpeed() },
    );

    this.world.heroes.forEach((h, i) => {
      const c = new Container();
      const por = Art.portrait('hero.' + h.type, 50, h.type === 'vy' ? 0xff6b6b : C.accent);
      const ring = new Graphics();
      const t = txt(this.ctx.heroes[h.type].name, 12);
      t.position.set(0, 33);
      c.addChild(ring, por, t);
      c.position.set(32 + i * 66, -46);
      this.hudBL.addChild(c);
      this.portraits.push({ c, ring, t, id: h.id, por });
      this.uiBtns.push({ view: c, hit: () => hitRect(s, c, 60, 64), onTap: () => this.tapPortrait(h.id) });
    });

    // nút Thả Dù (dưới phải)
    const dg = this.dropG;
    const di = Art.icon('drop', 30); di.y = -3;
    this.dropT.position.set(0, 34);
    this.dropBtn.addChild(dg, di, this.dropT);
    this.dropBtn.position.set(-34, -46);
    this.hudBR.addChild(this.dropBtn);
    this.uiBtns.push({
      view: this.dropBtn, hit: () => hitRect(s, this.dropBtn, 60, 60),
      onTap: () => {
        if (!dropUnlocked(this.world, this.ctx)) return;
        if (!dropReady(this.world, this.ctx)) { this.toast(`Thả Dù còn ${Math.ceil(this.world.drop.readyAt - this.world.time)} giây`); return; }
        this.sel = this.sel.k === 'drop' ? { k: 'none' } : { k: 'drop' };
        audio.play('tap');
      },
    });

    this.toastT.alpha = 0; this.bannerT.alpha = 0;
    this.ui.addChild(this.hudTL, this.hudTR, this.hudBL, this.hudBR, this.toastT, this.bannerT);
    this.updateSpeedLabel();
  }

  layout() {
    const s = this.deps.screen;
    const W = this.ctx.level.world;
    this.baseScale = Math.min(s.LW / W.width, s.LH / W.height);
    // lấp kín màn hình nếu tỷ lệ khác (màn dài): phóng vừa chiều rộng, cho phép kéo dọc
    this.baseScale = Math.max(this.baseScale, Math.min(s.LW / W.width, s.LH / (W.height * 0.86)));
    this.applyCamera();
    const k = s.ui;
    this.hudTL.scale.set(k); this.hudTL.position.set(s.safe.l + 8, s.safe.t + 8);
    this.hudTR.scale.set(k); this.hudTR.position.set(s.LW - s.safe.r - 8, s.safe.t + 8);
    this.hudBL.scale.set(k); this.hudBL.position.set(s.safe.l + 8, s.LH - s.safe.b - 8);
    this.hudBR.scale.set(k); this.hudBR.position.set(s.LW - s.safe.r - 8, s.LH - s.safe.b - 8);
    this.toastT.scale.set(k); this.toastT.position.set(s.LW / 2, s.safe.t + 64 * k);
    this.bannerT.scale.set(k); this.bannerT.position.set(s.LW / 2, s.LH * 0.3);
    this.tipUi.scale.set(k); this.tipUi.position.set(s.LW / 2, s.safe.t + 84 * k);
    this.overlay.layout();
    if (this.resultSpec) this.layoutResult();
  }

  private applyCamera() {
    const s = this.deps.screen, W = this.ctx.level.world;
    const sc = this.baseScale * this.zoom;
    const halfW = s.LW / 2 / sc, halfH = s.LH / 2 / sc;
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
    this.meta.settings.speed = this.speed; saveMeta(this.meta);
    this.updateSpeedLabel();
  }
  private updateSpeedLabel() { this.speedLbl.text = this.speed === 0.5 ? '½×' : `${this.speed}×`; }

  private toast(msg: string) { this.toastT.text = msg; this.toastLife = 1.8; }
  private banner(msg: string) { this.bannerT.text = msg; this.bannerLife = 1.6; }

  // ---------------- hướng dẫn ----------------

  private trigger(ev: string) {
    if (this.tip && this.tip.done === ev) { this.markSeen(this.tip.id); this.tip = null; }
    const next = this.tips.find(t => t.show === ev && !this.meta.seen.includes(t.id));
    if (next) {
      if (this.tip && this.tip !== next && this.tip.show === 'start') this.markSeen(this.tip.id);
      this.tip = next;
    }
    this.refreshTip();
  }
  private markSeen(id: string) { if (!this.meta.seen.includes(id)) { this.meta.seen.push(id); saveMeta(this.meta); } }
  private refreshTip() {
    const t = this.tip;
    this.tipText.text = t ? t.text : '';
    this.tipBg.clear();
    if (t) {
      const w = Math.min(380, this.tipText.width + 36), h = this.tipText.height + 18;
      this.tipBg.roundRect(-w / 2, -h / 2 + 3, w, h, 12).fill({ color: 0x000000, alpha: 0.3 });
      this.tipBg.roundRect(-w / 2, -h / 2, w, h, 12).fill({ color: 0x1b2430, alpha: 0.92 }).stroke({ width: 2.5, color: C.accent });
    }
  }

  /** Điểm mà mẹo đang chỉ, trong toạ độ bản đồ (world) hoặc màn hình (ui). */
  private tipTarget(): { world?: { x: number; y: number }; ui?: { x: number; y: number }; drag?: { x: number; y: number } } | null {
    const t = this.tip;
    if (!t || !t.point) return null;
    const [kind, arg] = t.point.split(':');
    const w = this.world;
    if (kind === 'slot') {
      let i = Number(arg);
      if (towerAt(w, i)) i = this.ctx.slots.findIndex((_, j) => !towerAt(w, j));
      if (i < 0) return null;
      const s = slotPos(w, this.ctx, i);
      return { world: { x: s.x, y: s.y - 14 } };
    }
    if (kind === 'ring') {
      if (this.sel.k !== 'slot' || !this.ring.length) return null;
      const rb = this.ring.find(r => r.key === 'machinegun') ?? this.ring[0];
      return { world: { x: rb.x, y: rb.y - 16 } };
    }
    if (kind === 'wave') { const b = this.waveBtns.find(b => b.c.visible); return b ? { world: { x: b.c.x, y: b.c.y - 18 } } : null; }
    if (kind === 'tower') { const tw = w.towers[0]; if (!tw) return null; const s = slotPos(w, this.ctx, tw.slot); return { world: { x: s.x, y: s.y - 50 } }; }
    if (kind === 'hero') {
      const h = w.heroes[Number(arg)];
      if (!h || h.respawnAt > 0) return null;
      // gợi ý kéo An tới đoạn đường địch sắp đi qua
      const p = this.ctx.paths[0].at(this.ctx.paths[0].length * 0.52);
      return { world: { x: h.x, y: h.y - 40 }, drag: { x: p.x, y: p.y } };
    }
    const s = this.deps.screen, k = s.ui;
    if (kind === 'drop') return { ui: { x: s.LW - s.safe.r - 42 * k, y: s.LH - s.safe.b - 90 * k } };
    if (kind === 'portrait') { const p = this.portraits[Number(arg)]; if (!p) return null; const g = p.c.getGlobalPosition(); const lp = s.rotated ? { x: g.y, y: window.innerWidth - g.x } : g; return { ui: { x: lp.x, y: lp.y - 40 * k } }; }
    return null;
  }

  private drawTip() {
    const g = this.tipWorld;
    g.clear();
    this.tipUi.visible = !!this.tip && !this.overlay.active && !this.ended && !this.intro;
    if (!this.tipUi.visible) { for (const c of this.tipUi.children.slice(2)) c.destroy(); return; }
    // dọn mũi tên UI cũ
    for (const c of this.tipUi.children.slice(2)) c.destroy();
    const tg = this.tipTarget();
    if (!tg) return;
    const bounce = Math.abs(Math.sin(this.clock * 5)) * 8;
    const arrow = (gg: Graphics, x: number, y: number, s: number) => {
      gg.poly([x, y + 2 * s, x - 11 * s, y - 12 * s, x - 5 * s, y - 12 * s, x - 5 * s, y - 26 * s, x + 5 * s, y - 26 * s, x + 5 * s, y - 12 * s, x + 11 * s, y - 12 * s])
        .fill(C.accent).stroke({ width: 3 * s, color: C.ink, join: 'round' });
    };
    if (tg.world) {
      const sc = 1 / this.worldC.scale.x * this.deps.screen.ui;
      arrow(g, tg.world.x, tg.world.y - bounce * sc, sc);
      g.circle(tg.world.x, tg.world.y + 18 * sc, (14 + (this.clock * 30) % 14) * sc).stroke({ width: 3 * sc, color: C.accent, alpha: 1 - ((this.clock * 30) % 14) / 14 });
    }
    if (tg.drag && tg.world) {
      // bàn tay ma kéo từ hero tới đích
      const k = (this.clock % 1.6) / 1.6;
      const h = this.world.heroes[0];
      const x = h.x + (tg.drag.x - h.x) * k, y = h.y + (tg.drag.y - h.y) * k;
      g.moveTo(h.x, h.y).lineTo(x, y).stroke({ width: 3, color: C.accent, alpha: 0.6 });
      g.circle(x, y, 8).fill({ color: 0xffffff, alpha: 0.85 }).stroke({ width: 2.5, color: C.ink });
      g.circle(tg.drag.x, tg.drag.y, 12).stroke({ width: 2.5, color: C.accent, alpha: 0.7 });
    }
    if (tg.ui) {
      const ag = new Graphics();
      const k = this.deps.screen.ui;
      // tipUi nằm ở (LW/2, top+84k) và có tỷ lệ k: đổi điểm màn hình sang toạ độ của nó
      const lx = (tg.ui.x - this.tipUi.x) / k, ly = (tg.ui.y - this.tipUi.y) / k;
      arrow(ag, lx, ly - bounce, 1);
      this.tipUi.addChild(ag);
    }
  }

  // ---------------- lệnh ----------------

  private cmd(c: Command): boolean {
    const r = applyCommand(this.world, this.ctx, c);
    if (!r.ok) { this.toast(r.reason); audio.play('tap', 0.5); return false; }
    this.drainEvents();
    if (c.c === 'moveHero') this.trigger('heroMove');
    if (c.c === 'callWave') this.trigger('callWave');
    return true;
  }

  private tapPortrait(id: number) {
    const h = this.world.heroes.find(x => x.id === id)!;
    if (h.respawnAt > 0) { this.toast(`${this.ctx.heroes[h.type].name} đang hồi sức`); return; }
    this.sel = this.sel.k === 'hero' && this.sel.id === id ? { k: 'none' } : { k: 'hero', id };
    audio.play('tap');
  }

  // ---------------- chạm ----------------

  down(id: number, x: number, y: number) {
    const p: Ptr = { x, y, sx: x, sy: y, mode: 'tap', moved: false };
    this.ptrs.set(id, p);
    if (this.overlay.active || this.resultSpec || this.intro) return;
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
      const sc = this.baseScale * this.zoom, s = this.deps.screen;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.camX = this.pinch.wx - (mx - s.LW / 2) / sc;
      this.camY = this.pinch.wy - (my - s.LH / 2) / sc;
      this.applyCamera();
      return;
    }
    if (p.mode === 'tap' && p.moved && !p.ui) p.mode = 'pan';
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
    if (this.overlay.active) { if (!p.moved) this.overlay.tap(x, y); return; }
    if (this.resultSpec) { if (!p.moved) this.tapResult(x, y); return; }
    if (this.intro) return;
    if (p.mode === 'pinch') { if (this.ptrs.size === 0) this.pinch = null; return; }
    this.heroDragG.clear();
    if (p.ui) { if (inRect(x, y, p.ui.hit())) p.ui.onTap(); return; }
    const w = this.toWorld(x, y);
    if (p.mode === 'heroDrag' && p.heroId) {
      if (p.moved) { if (this.cmd({ c: 'moveHero', hero: p.heroId, x: w.x, y: w.y })) this.spawnMarker(w.x, w.y); this.sel = { k: 'none' }; }
      else { this.sel = this.sel.k === 'hero' && this.sel.id === p.heroId ? { k: 'none' } : { k: 'hero', id: p.heroId }; audio.play('tap'); }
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
    for (const h of this.world.heroes) {
      const r = Art.unit('hero.' + h.type).hitRadius ?? 22;
      if (h.respawnAt === 0 && Math.hypot(h.x - x, h.y - 14 - y) < r) return h.id;
    }
    return 0;
  }

  private slotAt(x: number, y: number): number {
    const r = Art.slot.tapRadius;
    let best = -1, bd = Infinity;
    this.ctx.slots.forEach((_, i) => {
      const s = this.slotViewPos(i);
      const d = Math.hypot(s.x - x, (s.y - 10 - y) * 0.85);
      if (d < r && d < bd) { bd = d; best = i; }
    });
    return best;
  }

  /** Vị trí hiển thị của ô (ô xà lan trôi mượt theo hình xà lan). */
  private slotViewPos(i: number) {
    if (this.ctx.slotAlt[i] && this.map.bargePos) return this.map.bargePos();
    return slotPos(this.world, this.ctx, i);
  }

  private tapWorld(x: number, y: number) {
    const rb = this.ring.find(b => Math.hypot(b.x - x, b.y - y) <= b.r + 4);
    if (rb) { this.tapRing(rb.key); return; }
    const wb = this.waveBtns.find(b => b.c.visible && Math.hypot(b.c.x - x, b.c.y - y) < 26 * b.c.scale.x);
    if (wb) {
      if (this.sel.k === 'wave') { this.sel = { k: 'none' }; this.cmd({ c: 'callWave' }); }
      else { this.sel = { k: 'wave' }; audio.play('tap'); }
      return;
    }
    if (this.sel.k === 'drop') {
      this.sel = { k: 'none' };
      if (this.cmd({ c: 'drop', x, y })) this.trigger('drop');
      return;
    }
    if (this.sel.k === 'rally') {
      const slot = this.sel.slot;
      this.sel = { k: 'none' };
      if (this.cmd({ c: 'rally', slot, x, y })) { this.spawnMarker(x, y); audio.play('tap'); }
      return;
    }
    const slot = this.slotAt(x, y);
    if (this.sel.k === 'hero' && slot < 0) {
      const id = this.sel.id;
      this.sel = { k: 'none' };
      if (this.cmd({ c: 'moveHero', hero: id, x, y })) this.spawnMarker(x, y);
      return;
    }
    if (slot >= 0) {
      const t = towerAt(this.world, slot);
      if (t) this.sel = this.sel.k === 'tower' && this.sel.slot === slot ? { k: 'none' } : { k: 'tower', slot, armed: null };
      else {
        this.sel = this.sel.k === 'slot' && this.sel.slot === slot ? { k: 'none' } : { k: 'slot', slot, armed: null };
        if (this.sel.k === 'slot') { this.drawSelection(); this.trigger('ringOpen'); }
      }
      audio.play('tap');
      return;
    }
    if (this.sel.k !== 'none') { this.sel = { k: 'none' }; return; }
    // chạm vào chi tiết sống của bản đồ
    if (this.map.tap?.(x, y)) { audio.play('tap', 0.7); return; }
    this.ringFx(x, y, 10, 0xffffff);
  }

  private tapRing(key: string) {
    const sel = this.sel;
    audio.play('tap');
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
    this.clock += dt;
    const tick = this.ctx.dt;
    const blocked = this.paused || this.ended || this.intro || this.overlay.active;
    if (this.freeze > 0) this.freeze -= dt;
    else if (!blocked) {
      this.acc += dt * this.speed;
      let n = 0;
      while (this.acc >= tick && n < 8) {
        step(this.world, this.ctx);
        this.drainEvents();
        this.acc -= tick; n++;
        if (this.world.result || this.overlay.active || this.freeze > 0) break;
      }
      if (n === 8) this.acc = 0;
      this.checkPhase();
    }
    const fdt = blocked || this.freeze > 0 ? 0 : dt * this.speed;
    const alpha = blocked ? 1 : Math.min(1, this.acc / tick);
    this.map.update(this.paused ? 0 : dt);
    this.sync(alpha, fdt);
    this.updateFx(fdt, dt);
    this.drawSelection();
    this.drawTip();
    this.updateHud(dt);
    this.overlay.update(dt);
    if (this.resultSpec) this.updateResult(dt);
    audio.setIntensity(this.world.enemies.length / 14);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 30);
      this.root.position.set((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    } else this.root.position.set(0, 0);
    if (!this.overlay.active && this.pendingCards.length) this.pendingCards.shift()!();
  }

  private checkPhase() {
    const ph = this.world.wave.phase;
    if (ph !== this.lastPhase) {
      if ((ph === 'countdown' || ph === 'finished') && this.lastPhase === 'running') this.trigger(`waveEnd:${this.world.wave.started}`);
      this.lastPhase = ph;
    }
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
        const v = t && this.towerViews.get(t.id);
        if (!t || !v) break;
        const spec = Art.towerSpec(t.type);
        const base = this.slotViewPos(t.slot);
        v.aimTo = Math.atan2((e.ty - 10 - (base.y + spec.aimY)) / spec.aimSquash, e.tx - base.x);
        v.art.aim = v.aimTo;
        const m = v.art.fire();
        if (t.type === 'machinegun') {
          this.beams.push({ x1: base.x + m.x, y1: base.y + m.y, x2: e.tx + (Math.random() - 0.5) * 6, y2: e.ty - 10 + (Math.random() - 0.5) * 6, life: 0.06, color: 0xffa23a, w: 1.8 });
          this.hitEnemy(e.target, 0.03, Math.random() < 0.35);
          audio.play('mg', 0.8);
        } else if (t.type === 'cannon') { this.shake = Math.max(this.shake, 1.5); audio.play('cannon'); }
        else if (t.type === 'frozen') audio.play('frost');
        break;
      }
      case 'heroShot': {
        const v = this.heroViews.get(e.hero);
        if (!v) break;
        const h = this.world.heroes.find(h => h.id === e.hero)!;
        v.art.facing = e.tx >= h.x ? 1 : -1;
        v.art.attack();
        const spec = Art.unit('hero.' + h.type);
        const mz = spec.muzzle ?? [16, -18];
        const x1 = v.lx + mz[0] * v.art.facing, y1 = v.ly + mz[1];
        setTimeout(() => {
          this.beams.push({ x1, y1, x2: e.tx, y2: e.ty - 10, life: 0.1, color: C.laser, w: 3 });
          this.sparkBurst(e.tx, e.ty - 10, 3, 0xff8080, 50);
        }, (spec.attack?.impact ?? 0) * 1000);
        this.hitEnemy(e.target, spec.attack?.impact ?? 0, true);
        audio.play('laser');
        break;
      }
      case 'heroHit': {
        const v = this.heroViews.get(e.hero);
        if (!v) break;
        v.art.attack();
        const h = this.world.heroes.find(h => h.id === e.hero)!;
        const imp = Art.unit('hero.' + h.type).attack?.impact ?? 0.1;
        this.hitEnemy(e.target, imp, true);
        setTimeout(() => audio.play('bash'), imp * 1000);
        break;
      }
      case 'explode': {
        this.explosionFx(e.x, e.y, e.r);
        this.shake = Math.max(this.shake, 3);
        audio.play('boom', 0.8);
        break;
      }
      case 'reaction': {
        this.shatterFx(e.x, e.y, e.r);
        this.textFx(e.x, e.y - 36, 'VỠ VỤN!', 0xbff6ff, 16);
        this.freeze = Math.max(this.freeze, 0.05);
        this.shake = Math.max(this.shake, 4);
        audio.play('shatter');
        this.trigger('reaction');
        if (!this.meta.seen.includes('reaction.shatter')) {
          this.markSeen('reaction.shatter');
          setTimeout(() => this.pendingCards.push(() => this.reactionCard()), 500);
        }
        break;
      }
      case 'die': {
        const ev = this.enemyViews.get(e.id);
        const fx = Art.death('enemy.' + e.type);
        fx.root.position.set(ev ? ev.lx : e.x, ev ? ev.ly : e.y);
        fx.root.zIndex = e.y;
        this.ents.addChild(fx.root);
        this.deaths.push(fx);
        if (ev) { ev.art.root.destroy({ children: true }); ev.hp.destroy(); this.enemyViews.delete(e.id); }
        this.textFx(e.x, e.y - 26, `+${e.gold}`, C.gold, 13);
        this.shake = Math.max(this.shake, e.type === 'xeui' ? 3 : 1);
        audio.play('robotDie');
        if (e.type === 'xeui') this.freeze = Math.max(this.freeze, 0.04);
        break;
      }
      case 'leak': this.shake = Math.max(this.shake, 5); this.livesT.scale.set(1.6); audio.play('leak'); try { navigator.vibrate?.(30); } catch { /* */ } break;
      case 'build': {
        audio.play('build');
        this.trigger('build');
        break;
      }
      case 'sell': {
        const s = this.slotViewPos(e.slot);
        this.textFx(s.x, s.y - 30, `+${e.refund}`, C.gold, 15);
        this.sparkBurst(s.x, s.y, 8, 0x9a9385, 80);
        audio.play('sell');
        break;
      }
      case 'upgrade': {
        const s = this.slotViewPos(e.slot);
        this.ringFx(s.x, s.y - 10, 34, C.gold);
        this.sparkBurst(s.x, s.y - 20, 10, C.gold, 90);
        audio.play('upgrade');
        this.trigger('upgrade');
        break;
      }
      case 'waveStart': {
        this.banner(`Đợt ${e.wave}`);
        if (e.bonus > 0) { this.toast(`Gọi sớm: +${e.bonus} vàng`); audio.play('coin'); }
        audio.play('wave');
        saveBattle(this.world);
        this.checkNewEnemies(e.wave - 1);
        break;
      }
      case 'bargeWarn': {
        this.toast('Xà lan sẽ đổi chỗ khi đợt sau bắt đầu');
        if (!this.meta.seen.includes('barge')) { this.markSeen('barge'); this.pendingCards.push(() => this.simpleCard('barge')); }
        break;
      }
      case 'barge': this.map.setBarge?.(this.world.barge); audio.play('barge'); this.banner('Xà lan đổi chỗ'); break;
      case 'drop': {
        audio.play('drop');
        this.streakFx(e.x, e.y);
        break;
      }
      case 'soldierDie': this.sparkBurst(e.x, e.y - 8, 6, C.armor, 60); break;
      case 'heroDie': {
        const h = this.world.heroes.find(h => h.id === e.hero);
        if (h) this.toast(`${this.ctx.heroes[h.type].name} gục, ${this.ctx.heroes[h.type].respawnSeconds} giây sau quay lại`);
        if (this.sel.k === 'hero' && this.sel.id === e.hero) this.sel = { k: 'none' };
        break;
      }
      case 'end': this.finish(e.result); break;
    }
  }

  /** Nháy địch trúng đòn sau đúng thời điểm trúng của hoạt hình. */
  private hitEnemy(id: number, delay: number, flash: boolean) {
    const v = this.enemyViews.get(id);
    if (!v || !flash) return;
    if (delay <= 0.01) v.art.hit();
    else setTimeout(() => this.enemyViews.get(id)?.art.hit(), delay * 1000);
  }

  /** Loại địch mới xuất hiện lần đầu: dừng trận, hiện thẻ giới thiệu. */
  private checkNewEnemies(waveIdx: number) {
    const groups = this.ctx.level.waves[waveIdx] ?? [];
    for (const g of groups) {
      const id = ENEMY_CARD_SEEN(g.enemy);
      if (this.meta.seen.includes(id)) continue;
      this.markSeen(id);
      const def = this.ctx.enemies[g.enemy];
      this.pendingCards.push(() => this.overlay.card({
        kicker: 'ĐỊCH MỚI', title: def.name,
        text: `${def.blurb ?? ''}\nMáu ${def.hp} · ${def.armor ? `giáp ${Math.round(def.armor * 100)}% · ` : ''}mất ${def.lives} mạng nếu lọt`,
        art: () => this.actorStage('enemy.' + g.enemy, 2, true),
        buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true,
      }));
    }
  }

  private reactionCard() {
    const c = (tutorial.cards as any)['reaction.shatter'];
    this.overlay.card({
      kicker: 'PHẢN ỨNG', title: c.title, text: c.text,
      art: () => {
        const view = new Container();
        const fz = Art.tower('frozen', 1), cn = Art.tower('cannon', 1), en = Art.actor('enemy.xeui');
        fz.root.position.set(-110, 0); cn.root.position.set(110, 0); en.root.position.set(0, -4);
        cn.root.scale.x = -1;
        en.setCold(true); en.moving = false;
        view.addChild(fz.root, cn.root, en.root);
        const fxg = new Graphics();
        view.addChild(fxg);
        let t = 0;
        view.scale.set(1.1);
        return {
          view, update: (dt: number) => {
            t += dt;
            fz.aim = 0; cn.aim = Math.PI;
            if (t % 2 < dt) { fz.fire(); }
            if ((t + 1) % 2 < dt) { cn.fire(); en.hit(); }
            fz.update(dt); cn.update(dt); en.update(dt);
            fxg.clear();
            const k = (t + 1) % 2;
            if (k < 0.4) {
              for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const r = 10 + k * 90; fxg.poly([Math.cos(a) * r, -18 + Math.sin(a) * r * 0.6 - 4, Math.cos(a) * r + 4, -18 + Math.sin(a) * r * 0.6, Math.cos(a) * r, -18 + Math.sin(a) * r * 0.6 + 4]).fill(0xdff7ff).stroke({ width: 1.2, color: 0x3a8fb8 }); }
            }
          },
        };
      },
      buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true,
    });
  }

  private simpleCard(id: string) {
    const c = (tutorial.cards as any)[id];
    this.overlay.card({ title: c.title, text: c.text, buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true });
  }

  /** Sân khấu nhỏ cho thẻ: một nhân vật đứng/đi tại chỗ. */
  private actorStage(id: string, scale: number, walk: boolean) {
    const view = new Container();
    const a = Art.actor(id);
    a.moving = walk;
    a.root.scale.set(scale);
    view.addChild(a.root);
    return { view, update: (dt: number) => a.update(dt) };
  }

  // ---------------- đồng bộ hình ----------------

  private sync(a: number, fdt: number) {
    const w = this.world;
    const tNow = w.time + (this.paused ? 0 : this.acc * this.ctx.dt * 0);
    const lerp = (p: number, c: number) => p + (c - p) * a;

    // tháp
    const seenT = new Set<number>();
    for (const t of w.towers) {
      seenT.add(t.id);
      let v = this.towerViews.get(t.id);
      if (!v) {
        const c = new Container(), shadow = new Graphics();
        shadow.ellipse(0, 6, 24, 10).fill({ color: C.ink, alpha: 0.3 });
        const art = Art.tower(t.type, t.level);
        c.addChild(art.root);
        this.ents.addChild(shadow, c);
        v = { c, art, shadow, level: t.level, landed: tNow >= t.activeAt, aimTo: 0, type: t.type };
        this.towerViews.set(t.id, v);
        if (!v.landed) { const s = this.slotViewPos(t.slot); this.streakFx(s.x, s.y); }
      }
      if (v.level !== t.level) {
        // nâng cấp: thay hình cấp mới, giữ góc nhắm
        const art = Art.tower(t.type, t.level);
        art.aim = v.art.aim;
        v.c.removeChild(v.art.root); v.art.root.destroy({ children: true });
        v.c.addChild(art.root); v.art = art; v.level = t.level;
      }
      const s = this.slotViewPos(t.slot);
      const drop = Math.max(0, t.activeAt - w.time) / this.ctx.rules.buildDropSeconds;
      v.c.position.set(s.x, s.y - drop * drop * 420);
      v.c.zIndex = s.y;
      v.shadow.position.set(s.x, s.y);
      v.shadow.scale.set(1 - drop * 0.6);
      v.shadow.alpha = 1 - drop * 0.5;
      if (!v.landed && drop <= 0) {
        v.landed = true;
        this.shake = Math.max(this.shake, 6);
        this.freeze = Math.max(this.freeze, 0.05);
        this.dustFx(s.x, s.y + 6);
        audio.play('land');
        try { navigator.vibrate?.(18); } catch { /* iPhone không rung được từ web */ }
      }
      v.art.update(fdt);
    }
    for (const [id, v] of this.towerViews) if (!seenT.has(id)) { v.c.destroy({ children: true }); v.shadow.destroy(); this.towerViews.delete(id); }

    // địch
    const seenE = new Set<number>();
    for (const e of w.enemies) {
      if (e.hp <= 0) continue;
      seenE.add(e.id);
      const uid = 'enemy.' + e.type;
      let v = this.enemyViews.get(e.id);
      if (!v) {
        const art = Art.actor(uid);
        const hp = new Graphics();
        this.ents.addChild(art.root, hp);
        v = { art, hp, lx: e.x, ly: e.y, atkT: Math.random(), flash: 0 };
        this.enemyViews.set(e.id, v);
      }
      const x = lerp(e.px, e.x), y = lerp(e.py, e.y);
      const dx = x - v.lx;
      v.art.moving = Math.hypot(x - v.lx, y - v.ly) > 0.01 || (!e.blockedBy && fdt > 0);
      if (Math.abs(dx) > 0.05) v.art.facing = dx > 0 ? 1 : -1;
      v.lx = x; v.ly = y;
      v.art.root.position.set(x, y);
      v.art.root.zIndex = y;
      if (e.flash > v.flash) v.art.hit();
      v.flash = e.flash;
      v.art.setCold(w.time < e.slowUntil);
      if (e.blockedBy && fdt > 0) {
        v.art.moving = false;
        v.atkT -= fdt;
        if (v.atkT <= 0) { v.atkT = 1; v.art.attack(); }
      }
      v.art.update(fdt);
      const spec = Art.unit(uid);
      v.hp.clear();
      v.hp.zIndex = y + 0.5;
      if (e.hp < e.maxHp) bar(v.hp, x, y + spec.hpBarY, Math.max(20, spec.height * 0.9), e.hp / e.maxHp, e.hp / e.maxHp > 0.4 ? C.hp : C.red);
    }
    for (const [id, v] of this.enemyViews) if (!seenE.has(id)) { v.art.root.destroy({ children: true }); v.hp.destroy(); this.enemyViews.delete(id); }

    // lính Barrack và lính Thả Dù
    const seenS = new Set<number>();
    const unit = (id: number, kind: 'soldier' | 'para', sx: number, sy: number, px: number, py: number, hpv: number, maxHp: number, fighting: boolean, fall: number) => {
      seenS.add(id);
      let v = this.soldierViews.get(id);
      if (!v) {
        const art = Art.actor(kind);
        const hp = new Graphics();
        this.ents.addChild(art.root, hp);
        v = { art, hp, lx: sx, ly: sy, atkT: Math.random() * 0.8 };
        if (kind === 'para') { v.chute = new Graphics(); this.ents.addChild(v.chute); }
        this.soldierViews.set(id, v);
      }
      const x = lerp(px, sx), y = lerp(py, sy);
      const dx = x - v.lx;
      v.art.moving = Math.hypot(dx, y - v.ly) > 0.05;
      if (Math.abs(dx) > 0.05) v.art.facing = dx > 0 ? 1 : -1;
      v.lx = x; v.ly = y;
      const lift = fall * fall * 140;
      v.art.root.position.set(x, y - lift);
      v.art.root.zIndex = y;
      if (v.chute) {
        v.chute.clear();
        if (fall > 0) {
          const cy = y - lift - 30;
          v.chute.moveTo(x - 15, cy).quadraticCurveTo(x, cy - 22, x + 15, cy).lineTo(x - 15, cy).fill(C.accent).stroke({ width: 2, color: C.ink });
          v.chute.moveTo(x - 5, cy).quadraticCurveTo(x, cy - 14, x + 5, cy).fill(C.armor);
          v.chute.moveTo(x - 14, cy).lineTo(x - 3, cy + 12).moveTo(x + 14, cy).lineTo(x + 3, cy + 12).stroke({ width: 1.2, color: C.ink });
          v.chute.zIndex = y + 1;
        }
      }
      if (fighting && fdt > 0) { v.atkT -= fdt; if (v.atkT <= 0) { v.atkT = 0.8; v.art.attack(); } }
      v.art.update(fdt);
      v.hp.clear(); v.hp.zIndex = y + 0.5;
      if (hpv < maxHp && fall <= 0) bar(v.hp, x, y - 30, 16, hpv / maxHp);
    };
    for (const t of w.towers) for (const s of t.soldiers) {
      if (s.respawnAt > 0) continue;
      unit(s.id, 'soldier', s.x, s.y, s.px, s.py, s.hp, s.maxHp, s.target !== 0, 0);
    }
    for (const p of w.paras) {
      const fall = Math.max(0, p.activeAt - w.time) / (Art.unit('para').fallSeconds ?? 0.6);
      unit(p.id, 'para', p.x, p.y, p.px, p.py, p.hp, p.maxHp, p.target !== 0, fall);
      // sắp hết giờ thì nhấp nháy
      const v = this.soldierViews.get(p.id)!;
      v.art.root.alpha = p.expiresAt - w.time < 2 ? (Math.sin(this.clock * 20) > 0 ? 1 : 0.4) : 1;
    }
    for (const [id, v] of this.soldierViews) if (!seenS.has(id)) {
      this.sparkBurst(v.lx, v.ly - 8, 4, C.armor, 40);
      v.art.root.destroy({ children: true }); v.hp.destroy(); v.chute?.destroy(); this.soldierViews.delete(id);
    }

    // hero
    w.heroes.forEach((h, i) => {
      let v = this.heroViews.get(h.id);
      const uid = 'hero.' + h.type;
      if (!v) {
        const art = Art.actor(uid);
        const hp = new Graphics(), ring = new Graphics();
        const label = txt('', 12);
        this.ents.addChild(ring, art.root, hp, label);
        v = { art, hp, ring, label, lx: h.x, ly: h.y, atkT: 0 };
        this.heroViews.set(h.id, v);
      }
      const dead = h.respawnAt > 0;
      const st = this.ctx.heroStarts[i];
      const x = dead ? st.x : lerp(h.px, h.x), y = dead ? st.y : lerp(h.py, h.y);
      v.art.moving = !dead && Math.hypot(x - v.lx, y - v.ly) > 0.05;
      v.lx = x; v.ly = y;
      v.art.root.position.set(x, y);
      v.art.root.zIndex = y + 1;
      v.art.root.alpha = dead ? 0.3 : 1;
      if (!dead) v.art.facing = h.facing;
      v.art.update(fdt);
      const spec = Art.unit(uid);
      v.hp.clear(); v.hp.zIndex = y + 1.5;
      if (!dead) bar(v.hp, x, y + spec.hpBarY, 26, h.hp / h.maxHp);
      v.label!.text = dead ? `${Math.ceil(h.respawnAt - w.time)}` : '';
      v.label!.position.set(x, y - 50); v.label!.zIndex = y + 2;
      const selected = this.sel.k === 'hero' && this.sel.id === h.id;
      const r = v.ring!;
      r.clear(); r.zIndex = y - 1;
      if (selected) r.ellipse(x, y, 20, 8).stroke({ width: 3, color: C.accent });
      if (!dead && h.moving) {
        r.moveTo(h.ax, h.ay).lineTo(h.ax, h.ay - 16).stroke({ width: 2, color: C.ink });
        r.poly([h.ax, h.ay - 16, h.ax + 10, h.ay - 12, h.ax, h.ay - 8]).fill(C.accent).stroke({ width: 1.5, color: C.ink });
      }
    });

    // đạn bay
    const g = this.projG;
    g.clear();
    for (const p of w.projectiles) {
      const t = Math.min(1, (p.t + (this.paused ? 0 : this.acc)) / p.flight);
      const x = p.sx + (p.tx - p.sx) * t, y = p.sy - 18 + (p.ty - p.sy + 8) * t;
      if (p.kind === 'shell') {
        const z = 4 * 80 * t * (1 - t);
        g.ellipse(x, y + 14, 5, 2.5).fill({ color: C.ink, alpha: 0.25 });
        g.circle(x, y - z, 6).fill(0x30363f).stroke({ width: 2, color: C.ink });
        g.circle(x - 1.5, y - z - 2, 2).fill(0x6b7480);
        if (Math.random() < 0.5) this.puffFx(x, y - z, 0xcfc8b8);
      } else {
        const ang = Math.atan2(p.ty - p.sy, p.tx - p.sx);
        const cx = Math.cos(ang), sy = Math.sin(ang);
        g.poly([x + cx * 9, y + sy * 9, x - sy * 3.5, y + cx * 3.5, x - cx * 7, y - sy * 7, x + sy * 3.5, y - cx * 3.5])
          .fill(0xdff7ff).stroke({ width: 1.6, color: 0x3a8fb8 });
        g.moveTo(x - cx * 7, y - sy * 7).lineTo(x - cx * 18, y - sy * 18).stroke({ width: 2, color: 0xbff6ff, alpha: 0.6 });
      }
    }

    // tia: đạn súng máy, laser Vy
    const bg = this.beamG;
    bg.clear();
    for (const b of this.beams) {
      bg.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: b.w + 2.4, color: C.ink, alpha: 0.45, cap: 'round' });
      bg.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: b.w, color: b.color, cap: 'round' });
      if (b.color === C.laser) bg.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: 1, color: 0xffffff, cap: 'round' });
    }

    // nút gọi đợt
    const callable = canCallWave(w) && !this.intro;
    const next = this.ctx.level.waves[w.wave.started] ?? [];
    for (const b of this.waveBtns) {
      // chỉ hiện ở lối có địch của đợt sau
      const used = next.some(gr => (gr.path ?? 0) === b.path);
      b.c.visible = callable && used;
      b.c.scale.set(Math.max(1, 23 / (20 * this.worldC.scale.x)));
      if (!b.c.visible) continue;
      const pulse = 1 + Math.sin(performance.now() / 180) * 0.08;
      const gg = b.g;
      gg.clear();
      const frac = w.wave.phase === 'countdown' ? w.wave.countdown / this.ctx.rules.nextWaveDelay : 1;
      gg.circle(0, 2, 21 * pulse).fill({ color: 0x000000, alpha: 0.3 });
      gg.circle(0, 0, 20 * pulse).fill(this.sel.k === 'wave' ? C.accent : 0xd8463a).stroke({ width: 3, color: C.ink });
      gg.circle(0, 0, 16 * pulse).stroke({ width: 2, color: 0xffffff, alpha: 0.5 });
      if (w.wave.phase === 'countdown') gg.arc(0, 0, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac).stroke({ width: 4, color: C.gold });
      gg.poly([-8, -9, 2, 0, -8, 9]).fill(C.armor).stroke({ width: 1.5, color: C.ink });
      gg.poly([0, -9, 10, 0, 0, 9]).fill(C.armor).stroke({ width: 1.5, color: C.ink });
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
    const k = Math.max(1, 23 / (20 * this.worldC.scale.x));

    const rangeCircle = (x: number, y: number, rad: number, color: number = C.armor) => {
      r.ellipse(x, y, rad, rad * 0.92).fill({ color, alpha: 0.12 }).stroke({ width: 2.5, color, alpha: 0.7 });
    };
    const btn = (x: number, y: number, key: string, armed: boolean, enabled: boolean, draw: (c: Container) => void, label: string) => {
      g.circle(x, y + 2 * k, 21 * k).fill({ color: 0x000000, alpha: 0.35 });
      g.circle(x, y, 21 * k).fill(armed ? C.accent : 0x2b3646).stroke({ width: 3, color: enabled ? C.armor : 0x6b7280 });
      const c = new Container(); c.position.set(x, y); c.scale.set(k); c.alpha = enabled ? 1 : 0.5;
      if (armed) c.addChild(Art.icon('check', 30));
      else draw(c);
      const tb = new Graphics().roundRect(-18, 19, 36, 15, 7).fill(C.ink);
      const t = txt(label, 11, enabled ? C.gold : 0x9ca3af); t.position.set(0, 27);
      c.addChild(tb, t);
      this.ringC.addChild(c);
      this.ring.push({ x, y, r: 22 * k, key });
    };

    if (sel.k === 'slot') {
      const s = this.slotViewPos(sel.slot);
      g.circle(s.x, s.y - 8, 48 * k).stroke({ width: 3, color: C.armor, alpha: 0.5 });
      if (sel.armed) {
        const def = T[sel.armed];
        rangeCircle(s.x, s.y, def.range ? towerRange(this.ctx, sel.armed) : (def.rallyRange ?? 0));
        // hình mờ tháp sẽ xây
        const ghost = Art.towerIcon(sel.armed, 46);
        ghost.alpha = 0.5; ghost.position.set(s.x, s.y - 14);
        this.ringC.addChild(ghost);
      }
      const n = this.ctx.level.towers.length;
      const angles = n <= 2 ? [-150, -30] : [-135, -45, 135, 45];
      this.ctx.level.towers.forEach((type, i) => {
        const a = (angles[i] * Math.PI) / 180;
        const x = s.x + Math.cos(a) * 48 * k, y = s.y - 8 + Math.sin(a) * 48 * k;
        btn(x, y, type, sel.armed === type, this.world.gold >= T[type].cost, c => { const ic = Art.towerIcon(type, 34); ic.y = 4; c.addChild(ic); }, `${T[type].cost}`);
      });
      if (sel.armed) {
        const def = T[sel.armed];
        const box = new Container();
        const name = txt(def.name, 14); name.position.set(0, 0);
        const bl = txt(def.blurb ?? '', 10, 0xdbe3ec, { wordWrap: true, wordWrapWidth: 170, align: 'center', stroke: { width: 0, color: C.ink } });
        bl.position.set(0, 20);
        const bgw = 186, bgh = 28 + bl.height;
        const bgG = new Graphics().roundRect(-bgw / 2, -12, bgw, bgh, 10).fill({ color: C.ink, alpha: 0.9 }).stroke({ width: 2, color: C.accent });
        box.addChild(bgG, name, bl);
        box.scale.set(k);
        box.position.set(s.x, s.y - 8 - 104 * k);
        this.ringC.addChild(box);
      }
    } else if (sel.k === 'tower' || sel.k === 'rally') {
      const t = towerAt(this.world, sel.slot);
      if (!t) { this.sel = { k: 'none' }; return; }
      const s = this.slotViewPos(sel.slot);
      const def = T[t.type];
      if (sel.k === 'rally') {
        rangeCircle(s.x, s.y, def.rallyRange ?? 0, C.teal);
        const hint = txt('Chạm lên đường để đặt điểm tập kết', 12); hint.scale.set(k); hint.position.set(s.x, s.y - 70 * k); this.ringC.addChild(hint);
        return;
      }
      if (def.range) rangeCircle(s.x, s.y, towerRange(this.ctx, t.type));
      if (def.soldiers) { g.circle(t.rally.x, t.rally.y, 9).stroke({ width: 2.5, color: C.teal }); }
      g.circle(s.x, s.y - 8, 48 * k).stroke({ width: 3, color: C.armor, alpha: 0.5 });
      const name = txt(`${def.name} · cấp ${t.level}`, 13); name.scale.set(k); name.position.set(s.x, s.y - 8 - 86 * k); this.ringC.addChild(name);
      if (t.level < this.ctx.level.maxTowerLevel) {
        const cost = upgradeCost(this.ctx, t);
        btn(s.x, s.y - 8 - 48 * k, 'upgrade', sel.armed === 'upgrade', this.world.gold >= cost, c => c.addChild(Art.icon('upgrade', 28)), `${cost}`);
      } else {
        const m = txt('Tối đa ở màn này', 11, 0x9ca3af); m.scale.set(k); m.position.set(s.x, s.y - 8 - 48 * k); this.ringC.addChild(m);
      }
      btn(s.x, s.y - 8 + 48 * k, 'sell', sel.armed === 'sell', true, c => c.addChild(Art.icon('sell', 28)), `+${sellValue(this.ctx, t)}`);
      if (def.soldiers) btn(s.x + 48 * k, s.y - 8, 'rally', false, true, c => c.addChild(Art.icon('rally', 28)), 'Tập kết');
    } else if (sel.k === 'drop') {
      for (const p of this.ctx.paths) {
        p.pts.length && r.moveTo(p.pts[0].x, p.pts[0].y);
        for (const q of p.pts) r.lineTo(q.x, q.y);
        r.stroke({ width: this.ctx.level.roadWidth, color: C.accent, alpha: 0.15 + Math.abs(Math.sin(this.clock * 4)) * 0.12 });
      }
      const hint = txt('Chạm lên đường để thả lính', 13);
      hint.scale.set(k);
      hint.position.set(this.ctx.level.world.width / 2, 24 * k);
      this.ringC.addChild(hint);
    } else if (sel.k === 'wave') {
      const w = this.world;
      const idx = w.wave.started;
      const groups = this.ctx.level.waves[idx];
      if (!groups) return;
      const lines = [`Đợt ${idx + 1}/${this.ctx.level.waves.length}`];
      for (const gr of groups) lines.push(`${gr.count} ${this.ctx.enemies[gr.enemy].name}${this.ctx.paths.length > 1 ? ((gr.path ?? 0) === 0 ? ' · lối trên' : ' · lối dưới') : ''}`);
      const bonus = earlyBonus(this.ctx, w);
      lines.push(bonus > 0 ? `Gọi sớm: +${bonus} vàng` : 'Chạm lần nữa để gọi');
      const box = new Graphics();
      const hgt = lines.length * 17 + 14;
      box.roundRect(0, 0, 176, hgt, 10).fill({ color: C.ink, alpha: 0.92 }).stroke({ width: 2, color: C.armor });
      const c = new Container(); c.addChild(box);
      lines.forEach((l, i) => { const t = txt(l, 12, i === lines.length - 1 ? C.gold : C.armor); t.anchor.set(0, 0.5); t.position.set(10, 15 + i * 17); c.addChild(t); });
      const b = this.waveBtns.find(b => b.c.visible) ?? this.waveBtns[0];
      c.scale.set(k); c.position.set(b.c.x + 28 * k, Math.min(b.c.y + 10, this.ctx.level.world.height - hgt * k - 6));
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

  private addFx(g: Container, life: number, kind: Fx['kind'], vx = 0, vy = 0) { this.fxC.addChild(g); this.fx.push({ g, life, max: life, vx, vy, kind }); }
  private ringFx(x: number, y: number, r: number, color: number) {
    const g = new Graphics(); g.circle(0, 0, r).stroke({ width: 4, color }); g.position.set(x, y);
    this.addFx(g, 0.3, 'ring');
  }
  private sparkBurst(x: number, y: number, n: number, color: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const g = new Graphics();
      const s = 2 + Math.random() * 3;
      g.rect(-s / 2, -s / 2, s, s).fill(color).stroke({ width: 1, color: C.ink });
      g.position.set(x, y);
      const a = Math.random() * Math.PI * 2, v = speed * (0.5 + Math.random() * 0.7);
      this.addFx(g, 0.45, 'spark', Math.cos(a) * v, Math.sin(a) * v - 40);
    }
  }
  private puffFx(x: number, y: number, color: number) {
    const g = new Graphics(); g.circle(0, 0, 3).fill({ color, alpha: 0.7 }); g.position.set(x, y);
    this.addFx(g, 0.4, 'dust');
  }
  private dustFx(x: number, y: number) {
    for (let i = 0; i < 12; i++) {
      const g = new Graphics();
      g.circle(0, 0, 5 + Math.random() * 6).fill({ color: 0xf3e2b8, alpha: 0.9 }).stroke({ width: 1.5, color: 0xd3a466, alpha: 0.6 });
      g.position.set(x, y);
      const a = (i / 12) * Math.PI * 2;
      this.addFx(g, 0.55, 'dust', Math.cos(a) * 80, Math.sin(a) * 32);
    }
    this.ringFx(x, y, 32, 0xf3e2b8);
  }
  private explosionFx(x: number, y: number, r: number) {
    const g = new Graphics();
    g.circle(0, 0, r * 0.6).fill({ color: 0xffd27a, alpha: 0.9 }).stroke({ width: 3, color: C.accent });
    g.circle(0, 0, r * 0.3).fill(0xfff1a8);
    g.position.set(x, y);
    this.addFx(g, 0.25, 'pop');
    this.ringFx(x, y, r, C.accent);
    this.sparkBurst(x, y, 8, 0xd9b27a, 100);
    for (let i = 0; i < 5; i++) this.puffFx(x + (Math.random() - 0.5) * r, y + (Math.random() - 0.5) * r * 0.5, 0x8a8478);
  }
  private shatterFx(x: number, y: number, r: number) {
    for (let i = 0; i < 12; i++) {
      const g = new Graphics();
      const s = 3 + Math.random() * 4;
      g.poly([0, -s, s * 0.5, 0, 0, s, -s * 0.5, 0]).fill(0xdff7ff).stroke({ width: 1.3, color: 0x3a8fb8 });
      g.position.set(x, y - 12);
      const a = (i / 12) * Math.PI * 2, v = r * 3 * (0.6 + Math.random() * 0.5);
      this.addFx(g, 0.5, 'spark', Math.cos(a) * v, Math.sin(a) * v * 0.6 - 30);
    }
    this.ringFx(x, y - 10, r, 0xbff6ff);
  }
  /** Vệt sáng từ quỹ đạo rơi xuống (xây tháp, thả dù). */
  private streakFx(x: number, y: number) {
    const g = new Graphics();
    g.poly([x - 3, y - 420, x + 3, y - 420, x + 1.5, y - 10, x - 1.5, y - 10]).fill({ color: 0xfff1d0, alpha: 0.8 });
    g.poly([x - 8, y - 420, x + 8, y - 420, x + 4, y - 10, x - 4, y - 10]).fill({ color: C.accent, alpha: 0.25 });
    this.addFx(g, 0.35, 'streak');
  }
  private textFx(x: number, y: number, s: string, color: number, size: number) {
    const t = txt(s, size, color);
    t.position.set(x, y);
    this.addFx(t, 0.9, 'text', 0, -32);
  }
  private spawnMarker(x: number, y: number) { this.ringFx(x, y, 14, C.accent); }

  private updateFx(dt: number, realDt: number) {
    const keep: Fx[] = [];
    for (const f of this.fx) {
      // chữ và vòng chạy theo giờ thật để còn thấy khi tạm dừng ngắn
      const d = f.kind === 'text' || f.kind === 'ring' ? realDt : dt;
      f.life -= d;
      if (f.life <= 0) { f.g.destroy(); continue; }
      const k = f.life / f.max;
      f.g.x += f.vx * d; f.g.y += f.vy * d;
      if (f.kind === 'spark') { f.vy += 260 * d; f.g.alpha = k; }
      else if (f.kind === 'ring') { f.g.scale.set(1.4 - k * 0.6); f.g.alpha = k; }
      else if (f.kind === 'dust') { f.g.alpha = k * 0.9; f.g.scale.set(1 + (1 - k) * 1.5); f.vx *= 0.9; f.vy *= 0.9; f.vy -= 10 * d; }
      else if (f.kind === 'pop') { f.g.scale.set(0.6 + (1 - k) * 0.8); f.g.alpha = k; }
      else if (f.kind === 'streak') f.g.alpha = k;
      else f.g.alpha = Math.min(1, k * 2);
      keep.push(f);
    }
    this.fx = keep;
    this.beams = this.beams.filter(b => (b.life -= dt) > 0);
    this.deaths = this.deaths.filter(d => { if (d.update(dt)) return true; d.root.destroy({ children: true }); return false; });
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
      p.ring.clear();
      p.ring.circle(0, 0, 29).fill({ color: sel ? C.accent : C.ink, alpha: sel ? 1 : 0.6 });
      if (!dead) p.ring.arc(0, 0, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (h.hp / h.maxHp)).stroke({ width: 4, color: C.hp });
      p.por.alpha = dead ? 0.4 : 1;
      p.t.text = dead ? `${Math.ceil(h.respawnAt - w.time)} giây` : this.ctx.heroes[h.type].name;
    }
    // Thả Dù
    const unlocked = dropUnlocked(w, this.ctx);
    this.dropBtn.visible = unlocked;
    if (unlocked) {
      const ready = dropReady(w, this.ctx);
      const g = this.dropG;
      g.clear();
      g.circle(0, 2, 28).fill({ color: 0x000000, alpha: 0.35 });
      g.circle(0, 0, 27).fill(this.sel.k === 'drop' ? C.accent : C.ink).stroke({ width: 3, color: ready ? C.armor : 0x6b7280 });
      if (!ready) {
        const frac = Math.max(0, (w.drop.readyAt - w.time) / this.ctx.rules.drop.cooldown);
        g.moveTo(0, 0).arc(0, 0, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac).lineTo(0, 0).fill({ color: 0x000000, alpha: 0.55 });
      } else if (this.tip?.point === 'drop') g.circle(0, 0, 30 + Math.sin(this.clock * 6) * 3).stroke({ width: 3, color: C.accent });
      this.dropT.text = ready ? 'Thả Dù' : `${Math.ceil(w.drop.readyAt - w.time)}`;
    }
    if (this.toastLife > 0) { this.toastLife -= dt; this.toastT.alpha = Math.min(1, this.toastLife * 3); }
    else this.toastT.alpha = 0;
    if (this.bannerLife > 0) {
      this.bannerLife -= dt;
      this.bannerT.alpha = Math.min(1, this.bannerLife * 2.5);
      const k = this.deps.screen.ui;
      this.bannerT.scale.set(k * (1 + Math.max(0, this.bannerLife - 1.3) * 1.5));
    } else this.bannerT.alpha = 0;
  }

  // ---------------- tạm dừng ----------------

  private pauseAndSave() {
    if (this.ended) return;
    saveBattle(this.world);
    if (!this.paused && !this.overlay.active) { this.paused = true; this.showPause(); }
  }

  private showPause() {
    this.sel = { k: 'none' };
    saveBattle(this.world);
    const m = this.meta;
    this.overlay.card({
      title: 'Tạm dừng', text: `${this.ctx.level.name} · đợt ${Math.max(1, this.world.wave.started)}/${this.ctx.level.waves.length} · đã lưu`,
      buttons: [
        { label: 'Tiếp tục', onTap: () => { this.overlay.close(); this.paused = false; audio.suspend(false); } },
        { label: `Nhạc: ${m.settings.music ? 'bật' : 'tắt'} · Tiếng: ${m.settings.sfx ? 'bật' : 'tắt'}`, color: C.panelHi, onTap: () => this.toggleSound() },
        { label: 'Chơi lại', color: C.panelHi, onTap: () => { clearBattle(); this.deps.restart(); } },
        { label: 'Về bản đồ', color: C.panelHi, onTap: () => { saveBattle(this.world); this.deps.toMap(); } },
      ],
    });
  }

  private toggleSound() {
    const s = this.meta.settings;
    // bật cả hai → tắt nhạc → tắt cả hai → bật cả hai
    if (s.music && s.sfx) s.music = false;
    else if (!s.music && s.sfx) s.sfx = false;
    else { s.music = true; s.sfx = true; }
    saveMeta(this.meta);
    audio.setMusic(s.music); audio.setSfx(s.sfx);
    this.showPause();
  }

  // ---------------- kết thúc: chấm sao ----------------

  private resultSpec: { won: boolean; stars: number; t: number; shown: number; btns: Btn[]; root: Container; starViews: Container[]; reclaim: number } | null = null;
  private result: BattleResult | null = null;

  private finish(res: 'win' | 'lose') {
    if (this.ended) return;
    this.ended = true;
    this.sel = { k: 'none' };
    this.tip = null; this.refreshTip();
    clearBattle();
    const id = this.ctx.level.id;
    const stars = res === 'win' ? starsFor(this.ctx.rules, this.world.lives) : 0;
    const prev = this.meta.levels[id] ?? { stars: 0, bestLives: 0, wins: 0 };
    const firstWin = res === 'win' && prev.wins === 0;
    if (res === 'win') {
      this.meta.wins++;
      this.meta.bestLives = Math.max(this.meta.bestLives, this.world.lives);
      this.meta.levels[id] = { stars: Math.max(prev.stars, stars), bestLives: Math.max(prev.bestLives, this.world.lives), wins: prev.wins + 1 };
    }
    saveMeta(this.meta);
    this.result = { levelId: id, won: res === 'win', stars, firstWin, prevStars: prev.stars };
    if (res === 'win') { this.map.lightBeacon(); audio.play('win'); }
    else audio.play('lose');
    audio.music('off');
    const R = this.ctx.rules.reclaim.normal;
    const reclaim = stars > 0 ? R[stars - 1] - (prev.stars > 0 ? R[prev.stars - 1] : 0) : 0;
    setTimeout(() => {
      this.resultSpec = { won: res === 'win', stars, t: 0, shown: 0, btns: [], root: new Container(), starViews: [], reclaim: Math.max(0, reclaim) };
      this.root.addChild(this.resultSpec.root);
      this.layoutResult();
    }, res === 'win' ? 1400 : 900);
  }

  private layoutResult() {
    const r = this.resultSpec!;
    const s = this.deps.screen, k = s.ui;
    r.root.removeChildren().forEach(c => c.destroy({ children: true }));
    r.btns = []; r.starViews = [];
    const dim = new Graphics().rect(0, 0, s.LW, s.LH).fill({ color: 0x000000, alpha: 0.5 });
    const box = new Container();
    box.scale.set(k); box.position.set(s.LW / 2, s.LH / 2);
    const w = 330, h = r.won ? 262 : 214;
    const bg = new Graphics()
      .roundRect(-w / 2, -h / 2 + 5, w, h, 20).fill({ color: 0x000000, alpha: 0.35 })
      .roundRect(-w / 2, -h / 2, w, h, 20).fill(C.ink).stroke({ width: 3, color: r.won ? C.gold : 0x6b7280 });
    box.addChild(bg);
    const title = txt(r.won ? 'Giữ được trạm!' : 'Mất trạm', 28, r.won ? C.armor : 0xd1d5db);
    title.position.set(0, -h / 2 + 36);
    box.addChild(title);
    if (r.won) {
      for (let i = 0; i < 3; i++) {
        const slot = new Graphics().poly(starPoly(0, 0, 26, 11.5)).fill(0x2b3442).stroke({ width: 3, color: C.ink });
        slot.position.set((i - 1) * 66, -h / 2 + 96 - (i === 1 ? 10 : 0));
        box.addChild(slot);
        const st = Art.icon('star', 62);
        st.position.copyFrom(slot.position);
        st.visible = i < r.shown;
        box.addChild(st);
        r.starViews.push(st);
      }
      const info = txt(`Còn ${this.world.lives}/${this.ctx.level.lives} mạng · hạ ${this.world.stats.kills} địch${this.world.stats.reactions ? ` · Vỡ Vụn ${this.world.stats.reactions}` : ''}`, 13, 0xd1d5db);
      info.position.set(0, -h / 2 + 150);
      box.addChild(info);
      if (r.reclaim > 0) { const rc = txt(`+${r.reclaim}% tái chiếm`, 15, 0x7fd9cf); rc.position.set(0, -h / 2 + 174); box.addChild(rc); }
    } else {
      const info = txt(`Thua ở đợt ${this.world.wave.started}/${this.ctx.level.waves.length} · hạ ${this.world.stats.kills} địch`, 14, 0xd1d5db);
      info.position.set(0, -h / 2 + 76);
      box.addChild(info);
      const hint = txt(this.loseHint(), 12, 0x9fb0c3, { wordWrap: true, wordWrapWidth: 290, align: 'center', stroke: { width: 0, color: C.ink } });
      hint.position.set(0, -h / 2 + 108);
      box.addChild(hint);
    }
    const ready = !r.won || r.shown >= r.stars;
    if (ready) {
      const labels = r.won ? [['Tiếp tục', C.accent], ['Chơi lại', C.panelHi]] : [['Thử lại', C.accent], ['Về bản đồ', C.panelHi]];
      labels.forEach(([label, color], i) => {
        const b = makeButton(label as string, 136, 44, color as number, 17);
        b.view.position.set((i - 0.5) * 150, h / 2 - 36);
        box.addChild(b.view);
        r.btns.push({ view: b.view, hit: () => hitRect(s, b.view, 136, 44), onTap: () => this.resultTap(i) });
      });
    }
    r.root.addChild(dim, box);
  }

  private loseHint() {
    const w = this.world;
    if (w.towers.length < 3) return 'Mẹo: xây thêm tháp ở các khúc cua, nơi địch đi qua lâu nhất.';
    if (!w.stats.drops && dropUnlocked(w, this.ctx)) return 'Mẹo: Thả Dù chặn địch vài giây, đủ để tháp bắn thêm.';
    return 'Mẹo: kéo hero tới chỗ địch dồn đông, và nâng cấp tháp trước đợt có Xe Ủi.';
  }

  private updateResult(dt: number) {
    const r = this.resultSpec!;
    r.t += dt;
    if (r.won && r.shown < r.stars && r.t > 0.5 + r.shown * 0.5) {
      r.shown++;
      audio.play('star');
      this.shake = Math.max(this.shake, 5);
      try { navigator.vibrate?.(25); } catch { /* */ }
      this.layoutResult();
      const st = r.starViews[r.shown - 1];
      st.scale.set(3); st.alpha = 0;
    }
    for (const st of r.starViews) if (st.visible && st.scale.x > 1) { st.scale.set(Math.max(1, st.scale.x - dt * 10)); st.alpha = Math.min(1, st.alpha + dt * 6); }
  }

  private tapResult(x: number, y: number) {
    const r = this.resultSpec!;
    if (r.won && r.shown < r.stars) { r.shown = r.stars; this.layoutResult(); return; }
    const b = r.btns.find(b => inRect(x, y, b.hit()));
    if (b) { audio.play('tap'); b.onTap(); }
  }

  private resultTap(i: number) {
    const r = this.resultSpec!;
    if (!r.won) { if (i === 0) this.deps.restart(); else this.deps.toMap(this.result!); return; }
    if (i === 1) { this.deps.restart(); return; }
    // Tiếp tục: thoại sau trận, thẻ mở khoá (lần thắng đầu), rồi về bản đồ
    r.root.destroy({ children: true });
    this.resultSpec = null;
    const id = this.ctx.level.id;
    const after = (story.levels as any)[id]?.after ?? [];
    this.overlay.dialogue(after, () => {
      const un = (story.unlocks as any)[id];
      if (this.result!.firstWin && un && (un.towers.length || un.heroes.length)) this.unlockCards(un, () => this.deps.toMap(this.result!));
      else this.deps.toMap(this.result!);
    });
  }

  /** Thẻ mở khoá: tháp mới bắn thử ngay trên thẻ, hero mới đứng chào. */
  private unlockCards(un: { towers: string[]; heroes: string[]; title: string }, done: () => void) {
    const items: (() => void)[] = [];
    for (const t of un.towers) {
      const def = this.ctx.towers[t];
      items.push(() => this.overlay.card({
        kicker: un.title.toUpperCase(), title: `Mở khoá: ${def.name}`, text: def.blurb ?? '',
        art: () => this.towerDemo(t),
        buttons: [{ label: 'Nhận', onTap: () => next() }], tapAnywhere: true,
      }));
    }
    for (const h of un.heroes) {
      const def = this.ctx.heroes[h];
      items.push(() => this.overlay.card({
        kicker: 'NHẬP ĐỘI', title: `${def.name} "${def.title}"`, text: def.blurb ?? '',
        art: () => {
          const st = this.actorStage('hero.' + h, 1.9, false);
          const a = st.view.children[0];
          let t = 0;
          return { view: st.view, update: (dt: number) => { t += dt; st.update(dt); a.x = Math.sin(t) * 2; } };
        },
        buttons: [{ label: 'Nhận', onTap: () => next() }], tapAnywhere: true,
      }));
    }
    let i = 0;
    const next = () => { if (i < items.length) items[i++](); else { this.overlay.close(); done(); } };
    next();
  }

  /** Tháp bắn thử vào một hình nộm trên thẻ. */
  private towerDemo(type: string) {
    const view = new Container();
    const tw = Art.tower(type, 1);
    tw.root.position.set(-70, 6);
    tw.root.scale.set(1.5);
    const dummy = Art.actor('enemy.bogi');
    dummy.root.position.set(90, 6);
    dummy.root.scale.set(1.5);
    dummy.facing = -1;
    const fx = new Graphics();
    view.addChild(tw.root, dummy.root, fx);
    let t = 0, cd = 0.6, pt: { t: number; x: number; y: number } | null = null;
    return {
      view, update: (dt: number) => {
        t += dt; cd -= dt;
        tw.aim = 0;
        if (cd <= 0) {
          cd = type === 'cannon' ? 1.6 : 1;
          const m = tw.fire();
          pt = { t: 0, x: -70 + m.x * 1.5, y: 6 + m.y * 1.5 };
        }
        tw.update(dt); dummy.update(dt);
        fx.clear();
        if (pt) {
          pt.t += dt;
          const flight = 0.45, k = Math.min(1, pt.t / flight);
          const x = pt.x + (90 - pt.x) * k, y = pt.y + (-16 - pt.y) * k - Math.sin(k * Math.PI) * (type === 'cannon' ? 40 : 0);
          if (type === 'cannon') fx.circle(x, y, 7).fill(0x30363f).stroke({ width: 2, color: C.ink });
          else fx.poly([x + 9, y, x, y - 4, x - 7, y, x, y + 4]).fill(0xdff7ff).stroke({ width: 1.6, color: 0x3a8fb8 });
          if (k >= 1) {
            dummy.hit();
            if (type === 'frozen') dummy.setCold(true);
            if (type === 'cannon') fx.circle(90, -10, 26).fill({ color: 0xffd27a, alpha: 0.8 }).stroke({ width: 3, color: C.accent });
            pt = null;
          }
        }
        if (type === 'frozen' && t % 3 < dt) dummy.setCold(false);
      },
    };
  }
}
