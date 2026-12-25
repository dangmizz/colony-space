// Cảnh trận: vẽ World qua lớp hình (Art), giao diện trong trận, hướng dẫn, kết thúc có chấm sao.
// Không vẽ trực tiếp nhân vật hay tháp ở đây: mọi hình lấy qua Art, số đo lấy qua Art.unit / Art.towerSpec.

import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { Ctx, makeCtx, modsFrom, starsFor } from '../core/data';
import {
  applyCommand, canCallWave, Command, createWorld, dropReady, dropUnlocked, earlyBonus, GameEvent, sellValue, slotPos, step,
  towerAt, towerRange, upgradeCost, World,
} from '../core/sim';
import { clearBattle, loadMeta, Meta, saveBattle, saveMeta } from '../save/save';
import { Art, BREAK } from '../art/registry';
import type { ActorArt, MapArt, TowerArt } from '../art/types';
import { cut } from '../art/icons';
import { Bits, bombBlast, dust, frostHit, glowAt, impact, quality, ring as ringBits, robotBreak, shatter, smoke, sparks } from '../art/sprite/fx';
import art1a from '../data/thu1a.json';
import { audio } from '../audio/audio';
import { bar, Btn, C, hitRect, inRect, makeButton, panel, plain, txt } from './draw';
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
interface Fx { g: Container; life: number; max: number; vy: number }
interface TowerView { c: Container; art: TowerArt; shadow: Sprite; level: number; landed: boolean; slot: number }
interface HpBar { g: Graphics; shown: number }
interface EnemyView { art: ActorArt; hp: HpBar; lx: number; ly: number; atkT: number; flash: number }
interface UnitView { art: ActorArt; hp: HpBar; ring?: Graphics; label?: Text; lx: number; ly: number; atkT: number; pod?: Container }
interface Trail { s: Sprite; x1: number; y1: number; x2: number; y2: number; t: number; dir: number }

/** Ảnh tháp phóng lên để Súng Máy cấp 1 cao 72 điểm như đã duyệt; mọi tháp chung bệ 46,5. */
const TOWER_Z = art1a.sizes[0] / art1a.heightLevel1;
const MAX_SHAKE = 3;
interface Tip { id: string; show: string; done: string; point: string | null; text: string; drag?: boolean }

export interface BattleResult { levelId: string; won: boolean; stars: number; firstWin: boolean; prevStars: number }
export interface BattleDeps { screen: Screen; levelId: string; toMap: (r?: BattleResult) => void; restart: () => void }

const ENEMY_CARD_SEEN = (t: string) => 'enemy.' + t;

const di0 = (b: Container, ready: boolean) => { b.children[1].alpha = ready ? 1 : 0.45; };

export class Battle implements Scene {
  readonly root = new Container();
  private ctx: Ctx;
  world: World;
  private map: MapArt;
  private worldC = new Container();
  private rangeG = new Graphics();
  private ents = new Container();
  private decals = new Container();
  private bits = new Bits();
  private shots = new Container();
  private airC = new Container();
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
  private leaving: TowerView[] = [];
  private shards = new Map<number, Sprite>();
  private trails: Trail[] = []; private trailPool: Sprite[] = [];
  private scorch: { s: Sprite; t: number }[] = [];
  private frames: number[] = []; private slowT = 0;
  private dead = false;
  private fx: Fx[] = [];
  private beams: { x1: number; y1: number; x2: number; y2: number; life: number }[] = [];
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
  private livesT = txt('', 18); private goldT = txt('', 18); private waveT = txt('', 17);
  private hudTL = new Container(); private hudTR = new Container(); private hudBL = new Container(); private hudBR = new Container();
  private speedLbl!: Text;
  private portraits: { c: Container; ring: Graphics; t: Text; id: number; por: Container }[] = [];
  private dropBtn = new Container(); private dropG = new Graphics(); private dropT = txt('', 12);
  private toastT = txt('', 16); private toastLife = 0;
  private bannerT = txt('', 34); private bannerLife = 0;
  private waveBtns: { c: Container; g: Graphics; path: number }[] = [];
  private waveTip = new Container();
  private heroDragG = new Graphics();

  // hướng dẫn
  private tips: Tip[];
  private tip: Tip | null = null;
  private selKey = '';
  private tipText = plain('', 15, C.armor, { wordWrap: true, wordWrapWidth: 330, align: 'center' });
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
    this.beamG.blendMode = 'add';
    for (const m of this.map.standing ?? []) { m.view.zIndex = m.y; this.ents.addChild(m.view); }
    this.worldC.addChild(this.map.root, this.decals, this.rangeG, this.ents, this.bits.normal, this.shots, this.beamG, this.bits.add, this.airC, this.fxC, this.map.over, this.overlayW);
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
    this.dead = true;
    document.removeEventListener('visibilitychange', this.onHidden);
    window.removeEventListener('pagehide', this.onPageHide);
    this.root.destroy({ children: true });
  }

  // ---------------- dựng ----------------

  private buildWaveButtons() {
    this.ctx.paths.forEach((p, i) => {
      const a = p.at(110);
      const c = new Container(), g = new Graphics();
      c.position.set(Math.max(26, Math.min(this.ctx.level.world.width - 26, a.x)), Math.max(26, Math.min(this.ctx.level.world.height - 26, a.y)));
      c.addChild(g);
      this.overlayW.addChild(c);
      this.waveBtns.push({ c, g, path: i });
    });
  }

  private buildHud() {
    const panelG = panel(270, 40, 0x1c1b1e, C.accent, 0.88); panelG.position.set(135, 20);
    for (const x of [76, 157]) panelG.rect(x - 135, -11, 1.5, 22).fill(C.line);
    const li = Art.icon('lives', 24); li.position.set(20, 20);
    const gi = Art.icon('gold', 24); gi.position.set(92, 20);
    const wi = Art.icon('wave', 22); wi.position.set(170, 20);
    this.livesT.anchor.set(0, 0.5); this.livesT.position.set(35, 20);
    this.goldT.anchor.set(0, 0.5); this.goldT.position.set(107, 20);
    this.waveT.anchor.set(0, 0.5); this.waveT.position.set(184, 20);
    this.hudTL.addChild(panelG, li, gi, wi, this.livesT, this.goldT, this.waveT);

    const pause = makeButton('', 46, 46, C.panelHi, 18);
    pause.view.addChild(Art.icon('pause', 26));
    pause.view.position.set(-23, 23);
    const spd = makeButton('1×', 58, 46, C.panelHi, 18);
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
      const por = Art.portrait('hero.' + h.type, 52, h.type === 'vy' ? C.laser : C.accent);
      const ring = new Graphics();
      const t = txt(this.ctx.heroes[h.type].name, 12);
      t.position.set(0, 39);
      c.addChild(ring, por, t);
      c.position.set(32 + i * 68, -53);
      this.hudBL.addChild(c);
      this.portraits.push({ c, ring, t, id: h.id, por });
      this.uiBtns.push({ view: c, hit: () => hitRect(s, c, 64, 70), onTap: () => this.tapPortrait(h.id) });
    });

    // nút Thả Dù (dưới phải)
    const dg = this.dropG;
    const di = Art.icon('drop', 42); di.y = -2;
    this.dropT.position.set(0, 39);
    this.dropBtn.addChild(dg, di, this.dropT);
    this.dropBtn.position.set(-34, -53);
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
    this.tipUi.scale.set(k); this.tipUi.position.set((s.safe.l + 290 * k + s.LW - s.safe.r - 128 * k) / 2, s.safe.t + 32 * k);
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

  private bump(n: number) { this.shake = Math.max(this.shake, Math.min(MAX_SHAKE, n)); }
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
      this.tipText.y = this.tipBg.y = Math.max(0, h / 2 - 24); // chữ hai dòng thì nở xuống dưới, không lẹm mép trên
      this.tipBg.poly(cut(w, h, 9, 0, 3)).fill({ color: 0x000000, alpha: 0.35 });
      this.tipBg.poly(cut(w, h, 9)).fill({ color: 0x1c1b1e, alpha: 0.95 }).stroke({ width: 2, color: C.accent });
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
    if (kind === 'tower') { const tw = w.towers[0]; if (!tw) return null; const s = slotPos(w, this.ctx, tw.slot); return { world: { x: s.x, y: s.y - 72 } }; }
    if (kind === 'hero') {
      const h = w.heroes[Number(arg)];
      if (!h || h.respawnAt > 0) return null;
      // gợi ý kéo An tới đoạn đường địch sắp đi qua
      const p = this.ctx.paths[0].at(this.ctx.paths[0].length * 0.52);
      return { world: { x: h.x, y: h.y - 50 }, drag: { x: p.x, y: p.y } };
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
      const d = Math.hypot(s.x - x, (s.y - (towerAt(this.world, i) ? 22 : 4) - y) * (towerAt(this.world, i) ? 0.7 : 0.95));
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
    this.ringFx(x, y, 12, C.armor);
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
    this.watchFrames(dtMs);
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

  /** Máy yếu: dưới 45 khung/giây liền 3 giây thì bớt hạt và độ nét một mức. */
  private watchFrames(ms: number) {
    if (ms > 250) { this.frames.length = 0; return; }
    this.frames.push(ms); if (this.frames.length > 60) this.frames.shift();
    const f = [...this.frames].sort((a, b) => a - b);
    this.slowT = f.length === 60 && f[30] > 1000 / 45 ? this.slowT + ms : 0;
    if (this.slowT < 3000 || quality.level === 'thap') return;
    quality.level = quality.level === 'cao' ? 'vua' : 'thap';
    this.slowT = 0; this.frames.length = 0;
    const R = this.deps.screen.app.renderer;
    R.resolution = Math.min(window.devicePixelRatio || 1, art1a.quality[quality.level].resolution);
    R.resize(window.innerWidth, window.innerHeight);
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
        v.art.aim = Math.atan2((e.ty - 10 - (base.y + spec.aimY)) / spec.aimSquash, e.tx - base.x);
        const m = v.art.fire({ x: (e.tx - base.x) / TOWER_Z, y: (e.ty - base.y) / TOWER_Z }, (this.ctx.towers[t.type].flightSeconds ?? 0.5));
        if (t.type === 'machinegun') {
          this.trail(base.x + m.x * TOWER_Z, base.y + m.y * TOWER_Z, e.tx + (Math.random() - 0.5) * 7, e.ty - 12 + (Math.random() - 0.5) * 7);
          this.hitEnemy(e.target, art1a.states.tracer, Math.random() < 0.6);
          audio.play('mg', 0.8);
        } else if (t.type === 'drone') audio.play('drone', 0.6);
        else if (t.type === 'frozen') audio.play('frost');
        break;
      }
      case 'heroShot': {
        const v = this.heroViews.get(e.hero);
        if (!v) break;
        const h = this.world.heroes.find(h => h.id === e.hero)!;
        v.art.look?.(e.tx - h.x, e.ty - h.y);
        v.art.attack();
        const imp = Art.unit('hero.' + h.type).attack?.impact ?? 0;
        setTimeout(() => {
          if (this.dead || !this.heroViews.get(e.hero)) return;
          const mz = v.art.muzzle?.() ?? { x: 14, y: -18 }, x1 = v.lx + mz.x, y1 = v.ly + mz.y, y2 = e.ty - 12;
          this.beams.push({ x1, y1, x2: e.tx, y2, life: 0.13 });
          glowAt(this.bits, x1, y1, 14, 0.12, C.laser, 0.9); glowAt(this.bits, e.tx, y2, 16, 0.16, C.laser, 0.9);
          sparks(this.bits, e.tx, y2, 5, 110, 0xa8ffe4);
        }, imp * 1000);
        this.hitEnemy(e.target, imp, true);
        audio.play('laser');
        break;
      }
      case 'heroHit': {
        const v = this.heroViews.get(e.hero);
        if (!v) break;
        const h = this.world.heroes.find(h => h.id === e.hero)!;
        const foe = this.enemyViews.get(e.target);
        if (foe) v.art.look?.(foe.lx - h.x, foe.ly - h.y);
        v.art.attack();
        const imp = Art.unit('hero.' + h.type).attack?.impact ?? 0.1;
        this.hitEnemy(e.target, imp, true);
        setTimeout(() => {
          audio.play('bash');
          const f = !this.dead && this.enemyViews.get(e.target);
          if (f) { glowAt(this.bits, f.lx, f.ly - 12, 18, 0.14, C.ice, 0.9); sparks(this.bits, f.lx, f.ly - 12, 7, 130, 0xbfeeff); }
        }, imp * 1000);
        break;
      }
      case 'explode': {
        bombBlast(this.bits, e.x, e.y, e.r);
        this.burnMark(e.x, e.y, 0.5);
        this.bump(1.6);
        audio.play('boom', 0.8);
        break;
      }
      case 'reaction': {
        shatter(this.bits, e.x, e.y, e.r);
        this.textFx(e.x, e.y - 40, 'VỠ VỤN!', C.ice, 18);
        this.freeze = Math.max(this.freeze, 0.05);
        this.bump(3);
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
        const b = BREAK['enemy.' + e.type] ?? BREAK['enemy.bogi'], x = ev ? ev.lx : e.x, y = ev ? ev.ly : e.y;
        robotBreak(this.bits, x, y, ev?.art.flipX ?? 1, true, b.sheet, b.size);
        this.burnMark(x, y, 0.42 * b.size);
        if (ev) { ev.art.root.destroy({ children: true }); ev.hp.g.destroy(); this.enemyViews.delete(e.id); }
        this.textFx(e.x, e.y - 26, `+${e.gold}`, C.gold, 13);
        if (e.type === 'xeui') this.bump(3);
        audio.play('robotDie');
        if (e.type === 'xeui') this.freeze = Math.max(this.freeze, 0.04);
        break;
      }
      case 'leak': this.bump(3); this.livesT.scale.set(1.6); audio.play('leak'); try { navigator.vibrate?.(30); } catch { /* */ } break;
      case 'build': {
        audio.play('build');
        this.trigger('build');
        break;
      }
      case 'sell': {
        const s = this.slotViewPos(e.slot);
        this.textFx(s.x, s.y - 30, `+${e.refund}`, C.gold, 15);
        audio.play('sell');
        break;
      }
      case 'upgrade': {
        const s = this.slotViewPos(e.slot);
        this.textFx(s.x, s.y - 78, 'Nâng cấp', C.gold, 14);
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
        ringBits(this.bits, e.x, e.y, 46, 0.6, C.accent, 0.8);
        break;
      }
      case 'soldierDie': sparks(this.bits, e.x, e.y - 10, 6, 90, 0xffd9a0); smoke(this.bits, e.x, e.y - 6, { n: 2, light: true }); break;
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
        art: () => this.actorStage('enemy.' + g.enemy, g.enemy === 'xeui' ? 1.9 : 2.5, true),
        buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true,
      }));
    }
  }

  private reactionCard() {
    const c = (tutorial.cards as any)['reaction.shatter'];
    this.overlay.card({
      kicker: 'PHẢN ỨNG', title: c.title, text: c.text,
      art: () => {
        const view = new Container(), bits = new Bits();
        const fz = Art.tower('frozen', 1), dr = Art.tower('drone', 1), en = Art.actor('enemy.xeui');
        fz.root.position.set(-112, 6); dr.root.position.set(112, 6); dr.air!.position.set(112, 6); en.root.position.set(0, 4);
        en.setCold(true); en.moving = false;
        view.addChild(fz.root, dr.root, en.root, bits.normal, dr.air!, bits.add);
        let t = 1.4;
        return {
          view, update: (dt: number) => {
            const was = t; t = (t + dt) % 3;
            const at = (x: number) => (was < x && t >= x);
            fz.aim = 0.1;
            if (at(0.2)) { fz.fire(); en.setCold(true); }
            if (at(0.45)) frostHit(bits, 0, -12);
            if (at(1)) dr.fire({ x: -112, y: -2 }, 0.9);
            if (at(1.9)) { bombBlast(bits, 0, 0, 34); shatter(bits, 0, 0, 44); en.hit(); en.setCold(false); }
            fz.update(dt); dr.update(dt); en.update(dt); bits.update(dt);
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
    const lerp = (p: number, c: number) => p + (c - p) * a;

    // tháp
    const seenT = new Set<number>();
    for (const t of w.towers) {
      seenT.add(t.id);
      let v = this.towerViews.get(t.id);
      const s = this.slotViewPos(t.slot);
      if (!v) {
        const c = new Container(), shadow = Art.sheet('fx').sprite('bong');
        shadow.scale.set(1.35 / 3 * 1.12, 0.66 / 3 * 1.12);
        const art = Art.tower(t.type, t.level), landed = w.time >= t.activeAt;
        art.aim = s.x < 400 ? 0.47 : Math.PI - 0.47;
        c.addChild(art.root); c.scale.set(TOWER_Z);
        this.decals.addChild(shadow); this.ents.addChild(c);
        if (art.air) { art.air.scale.set(TOWER_Z); this.airC.addChild(art.air); }
        v = { c, art, shadow, level: t.level, landed, slot: t.slot };
        this.towerViews.set(t.id, v);
        if (!landed) art.drop?.(this.ctx.rules.buildDropSeconds);
      }
      if (v.level !== t.level) { v.level = t.level; v.art.upgrade?.(t.level); }
      v.c.position.set(s.x, s.y); v.c.zIndex = s.y;
      v.art.air?.position.set(s.x, s.y);
      v.shadow.position.set(s.x + 3, s.y + 3); v.shadow.alpha = v.landed ? 0.85 : 0.4;
      if (!v.landed && w.time >= t.activeAt - this.ctx.rules.buildDropSeconds * 0.45) {
        v.landed = true;
        this.bump(3);
        audio.play('land');
        try { navigator.vibrate?.(18); } catch { /* iPhone không rung được từ web */ }
      }
      v.art.update(fdt);
    }
    for (const [id, v] of this.towerViews) if (!seenT.has(id)) { this.towerViews.delete(id); this.leaving.push(v); v.art.sell?.(); }
    this.leaving = this.leaving.filter(v => {
      const s = this.slotViewPos(v.slot);
      v.c.position.set(s.x, s.y); v.shadow.alpha = Math.max(0, v.shadow.alpha - fdt * 3);
      v.art.update(fdt);
      if (v.art.sell && !v.art.gone) return true;
      v.art.air?.destroy({ children: true }); v.c.destroy({ children: true }); v.shadow.destroy();
      return false;
    });

    // địch
    const seenE = new Set<number>();
    for (const e of w.enemies) {
      if (e.hp <= 0) continue;
      seenE.add(e.id);
      const uid = 'enemy.' + e.type;
      let v = this.enemyViews.get(e.id);
      if (!v) {
        const art = Art.actor(uid);
        const hp = this.newBar();
        this.ents.addChild(art.root);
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
      this.showBar(v.hp, x, y + spec.hpBarY, Math.max(20, spec.height * 0.9), e.hp / e.maxHp, 0xff7a3d);
    }
    for (const [id, v] of this.enemyViews) if (!seenE.has(id)) { v.art.root.destroy({ children: true }); v.hp.g.destroy(); this.enemyViews.delete(id); }

    // lính Barrack và lính Thả Dù
    const seenS = new Set<number>();
    const unit = (id: number, kind: 'soldier' | 'para', sx: number, sy: number, px: number, py: number, hpv: number, maxHp: number, target: number, fall: number) => {
      seenS.add(id);
      let v = this.soldierViews.get(id);
      if (!v) {
        const art = Art.actor(kind);
        const hp = this.newBar();
        this.ents.addChild(art.root);
        v = { art, hp, lx: sx, ly: sy, atkT: Math.random() * 0.3 };
        if (kind === 'para' && fall > 0) { v.pod = Art.icon('drop', 46); this.ents.addChild(v.pod); }
        this.soldierViews.set(id, v);
      }
      const x = lerp(px, sx), y = lerp(py, sy);
      const dx = x - v.lx;
      v.art.moving = Math.hypot(dx, y - v.ly) > 0.05;
      if (Math.abs(dx) > 0.05 && !target) v.art.facing = dx > 0 ? 1 : -1;
      v.lx = x; v.ly = y;
      const lift = fall * fall * 140;
      v.art.root.position.set(x, y);
      v.art.root.zIndex = y;
      v.art.root.visible = fall <= 0;
      if (v.pod) {
        v.pod.position.set(x, y - lift - 18); v.pod.zIndex = y + 1;
        if (Math.random() < fdt * 40) smoke(this.bits, x, y - lift + 2, { size: 5, light: true, up: -20 });
        if (fall <= 0) { v.pod.destroy({ children: true }); v.pod = undefined; dust(this.bits, x, y); this.bump(2); }
      }
      const foe = target ? this.enemyViews.get(target) : undefined;
      if (foe && fdt > 0) {
        v.atkT -= fdt;
        if (v.atkT <= 0) {
          v.atkT = 0.8; v.art.look?.(foe.lx - x, foe.ly - y); v.art.attack();
          const f = foe; setTimeout(() => { if (!this.dead && !f.art.root.destroyed) { glowAt(this.bits, f.lx, f.ly - 11, 9, 0.12, C.ice, 0.8); f.art.hit(); } }, 140);
        }
      }
      v.art.update(fdt);
      this.showBar(v.hp, x, y + Art.unit(kind).hpBarY, 18, fall > 0 ? 1 : hpv / maxHp, C.hp);
    };
    for (const t of w.towers) for (const s of t.soldiers) {
      if (s.respawnAt > 0) continue;
      if (!this.soldierViews.has(s.id)) this.towerViews.get(t.id)?.art.open?.();
      unit(s.id, 'soldier', s.x, s.y, s.px, s.py, s.hp, s.maxHp, s.target, 0);
    }
    for (const p of w.paras) {
      const fall = Math.max(0, p.activeAt - w.time) / (Art.unit('para').fallSeconds ?? 0.6);
      unit(p.id, 'para', p.x, p.y, p.px, p.py, p.hp, p.maxHp, p.target, fall);
      // sắp hết giờ thì nhấp nháy
      const v = this.soldierViews.get(p.id)!;
      v.art.root.alpha = p.expiresAt - w.time < 2 ? (Math.sin(this.clock * 20) > 0 ? 1 : 0.4) : 1;
    }
    for (const [id, v] of this.soldierViews) if (!seenS.has(id)) {
      smoke(this.bits, v.lx, v.ly - 8, { n: 2, light: true });
      v.art.root.destroy({ children: true }); v.hp.g.destroy(); v.pod?.destroy({ children: true }); this.soldierViews.delete(id);
    }

    // hero
    w.heroes.forEach((h, i) => {
      let v = this.heroViews.get(h.id);
      const uid = 'hero.' + h.type;
      if (!v) {
        const art = Art.actor(uid);
        const hp = this.newBar(), ring = new Graphics();
        const label = txt('', 14);
        this.ents.addChild(ring, art.root, label);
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
      if (!dead && !h.moving) v.art.facing = h.facing;
      v.art.update(fdt);
      const spec = Art.unit(uid);
      this.showBar(v.hp, x, y + spec.hpBarY, 28, dead ? 1 : h.hp / h.maxHp, C.hp, !dead);
      v.label!.text = dead ? `${Math.ceil(h.respawnAt - w.time)}` : '';
      v.label!.position.set(x, y - 50); v.label!.zIndex = y + 2;
      const selected = this.sel.k === 'hero' && this.sel.id === h.id;
      const r = v.ring!;
      r.clear(); r.zIndex = y - 1;
      if (selected) r.ellipse(x, y, 20, 10).fill({ color: C.accent, alpha: 0.2 }).stroke({ width: 2.5, color: C.accent });
      if (!dead && h.moving) {
        r.moveTo(h.ax, h.ay).lineTo(h.ax, h.ay - 16).stroke({ width: 2, color: C.ink });
        r.poly([h.ax, h.ay - 16, h.ax + 10, h.ay - 12, h.ax, h.ay - 8]).fill(C.accent).stroke({ width: 1.5, color: C.ink });
      }
    });

    // đạn băng (bom của drone do hình tháp Drone tự vẽ)
    const alive = new Set<number>();
    for (const p of w.projectiles) {
      if (p.kind !== 'shard') continue;
      alive.add(p.id);
      let sp = this.shards.get(p.id);
      if (!sp) { sp = Art.sheet('fx2').sprite('manhbang', false, this.shots); sp.scale.set(sp.scale.x * 0.62); this.shards.set(p.id, sp); }
      const t = Math.min(1, (p.t + (this.paused ? 0 : this.acc)) / p.flight), sy = p.sy - 30, ty = p.ty - 12;
      sp.position.set(p.sx + (p.tx - p.sx) * t, sy + (ty - sy) * t); sp.rotation = Math.atan2(ty - sy, p.tx - p.sx);
      if (Math.random() < fdt * 30) this.bits.put('fx', 'quang', sp.x, sp.y, true, { life: 0.35, from: 0.12, to: 0.03, tint: 0x9fecff, alpha: 0.7 });
    }
    for (const [id, sp] of this.shards) if (!alive.has(id)) { if (!w.result) frostHit(this.bits, sp.x, sp.y); sp.destroy(); this.shards.delete(id); }

    // tia laser của Vy
    const bg = this.beamG;
    bg.clear();
    for (const b of this.beams) {
      const a = Math.min(1, b.life / 0.08);
      for (const [wd, al, col] of [[7, 0.22, C.laser], [3.2, 0.7, C.laser], [1.3, 1, 0xffffff]]) bg.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: wd, color: col, alpha: al * a, cap: 'round' });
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
      const on = this.sel.k === 'wave';
      if (w.wave.phase === 'countdown') gg.circle(0, 0, 25).stroke({ width: 3, color: 0x000000, alpha: 0.5 }).arc(0, 0, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac).stroke({ width: 3, color: C.gold });
      gg.poly(cut(40 * pulse, 40 * pulse, 10)).fill(on ? C.accent : 0x3a1512).stroke({ width: 2.5, color: on ? C.gold : C.red });
      gg.moveTo(-7, 11).lineTo(-7, -11).stroke({ width: 3, color: on ? 0x1d140a : C.armor, cap: 'round' }).poly([-5, -11, 10, -6, -5, 0]).fill(on ? 0x1d140a : C.armor);
    }
    if (!callable && this.sel.k === 'wave') this.sel = { k: 'none' };
  }

  // ---------------- đồ vẽ nhỏ ----------------

  private newBar(): HpBar { const g = new Graphics(); this.ents.addChild(g); return { g, shown: -1 }; }
  /** Thanh máu chỉ vẽ lại khi số đổi; đầy máu thì ẩn. */
  private showBar(b: HpBar, x: number, y: number, w: number, frac: number, color: number, on = true) {
    b.g.visible = on && frac < 0.999;
    if (!b.g.visible) return;
    b.g.position.set(x, y); b.g.zIndex = 9000;
    const q = Math.max(0, Math.round(frac * 40));
    if (q === b.shown) return;
    b.shown = q; b.g.clear(); bar(b.g, 0, 0, w, q / 40, q > 12 ? color : C.red);
  }
  private trail(x1: number, y1: number, x2: number, y2: number) {
    const s = this.trailPool.pop() ?? Art.sheet('fx').sprite('vet'), dir = Math.atan2(y2 - y1, x2 - x1);
    s.blendMode = 'add'; s.anchor.set(0.8, s.anchor.y); s.rotation = dir;
    const len = Math.min(1, Math.hypot(x2 - x1, y2 - y1) / 130);
    s.scale.set(0.42 * len + 0.06, 0.42); s.position.set(x1, y1);
    this.shots.addChild(s); this.trails.push({ s, x1, y1, x2, y2, t: 0, dir });
  }
  private burnMark(x: number, y: number, k: number) {
    const s = Art.sheet('fx').sprite('chay', false, this.decals); s.scale.set(k, k * 0.52); s.position.set(x, y); s.rotation = Math.random() * 0.4 - 0.2;
    this.scorch.push({ s, t: 0 });
    if (this.scorch.length > 24) this.scorch.shift()!.s.destroy();
  }

  // ---------------- vòng chọn và tầm bắn ----------------

  private drawSelection() {
    const g = this.ringG, r = this.rangeG, sel = this.sel, T = this.ctx.towers;
    const k = Math.max(1, 23 / (20 * this.worldC.scale.x));
    r.alpha = sel.k === 'drop' ? 0.6 + Math.abs(Math.sin(this.clock * 4)) * 0.4 : 1;
    // chỉ dựng lại khi có gì đổi: khung nào cũng dựng thì máy yếu giật
    const p0 = 'slot' in sel ? this.slotViewPos(sel.slot) : { x: 0, y: 0 }, tw0 = 'slot' in sel ? towerAt(this.world, sel.slot) : undefined;
    const w0 = this.world.wave;
    const key = sel.k === 'none' || sel.k === 'hero' ? 'none' : [JSON.stringify(sel), Math.round(p0.x), Math.round(p0.y), this.camX | 0, this.camY | 0, k.toFixed(3), tw0?.id, tw0?.level, tw0?.rally.x, tw0?.rally.y,
      sel.k === 'slot' ? this.ctx.level.towers.map(t => this.world.gold >= T[t].cost).join() : '', tw0 && tw0.level < this.ctx.level.maxTowerLevel ? this.world.gold >= upgradeCost(this.ctx, tw0) : '', sel.k === 'wave' ? `${w0.started} ${earlyBonus(this.ctx, this.world)}` : ''].join('|');
    if (key !== this.selKey) { this.selKey = key; this.buildSelection(g, r, sel, k); }

    // kéo hero: vẽ đường đi
    for (const p of this.ptrs.values()) {
      if (p.mode === 'heroDrag' && p.moved && p.heroId) {
        const h = this.world.heroes.find(x => x.id === p.heroId)!;
        const to = this.toWorld(p.x, p.y);
        const hg = this.heroDragG;
        hg.clear();
        hg.moveTo(h.x, h.y).lineTo(to.x, to.y).stroke({ width: 3, color: C.accent, alpha: 0.8 });
        hg.ellipse(to.x, to.y, 14, 7).stroke({ width: 3, color: C.accent });
      }
    }
  }

  private buildSelection(g: Graphics, r: Graphics, sel: Sel, k: number) {
    g.clear(); r.clear();
    this.ringC.removeChildren().forEach(c => c.destroy({ children: true }));
    this.waveTip.removeChildren().forEach(c => c.destroy({ children: true }));
    this.ring = [];
    const T = this.ctx.towers;
    // phần bản đồ đang thấy: vòng nút luôn nằm trọn trong đó
    const a0 = this.toWorld(0, 0), a1 = this.toWorld(this.deps.screen.LW, this.deps.screen.LH);
    const fit = (x: number, y: number, mx: number, top: number, bottom: number) => ({ x: Math.max(a0.x + mx * k, Math.min(a1.x - mx * k, x)), y: Math.max(a0.y + top * k, Math.min(a1.y - bottom * k, y)) });

    const rangeCircle = (x: number, y: number, rad: number, color: number = C.accent) => {
      r.circle(x, y, rad).fill({ color, alpha: 0.07 }).stroke({ width: 2, color, alpha: 0.75 });
    };
    const btn = (x: number, y: number, key: string, armed: boolean, enabled: boolean, draw: (c: Container) => void, label: string) => {
      const c = new Container(); c.position.set(x, y); c.scale.set(k);
      c.addChild(new Graphics().poly(cut(50, 50, 11, 0, 3)).fill({ color: 0x000000, alpha: 0.45 }).poly(cut(50, 50, 11)).fill(armed ? 0xf09a1e : 0x262528).stroke({ width: 2, color: armed ? 0xffdc9a : enabled ? C.accent : C.line }));
      const inner = new Container(); inner.alpha = enabled ? 1 : 0.4; c.addChild(inner);
      if (armed) inner.addChild(Art.icon('check', 34, 0x1d140a)); else draw(inner);
      const t = plain(label, 12, enabled ? C.gold : C.muted, { fontWeight: '700' }); t.position.set(0, 30);
      c.addChild(new Graphics().poly(cut(Math.max(36, t.width + 14), 17, 4, 0, 30)).fill(0x141316).stroke({ width: 1.2, color: C.line }), t);
      this.ringC.addChild(c);
      this.ring.push({ x, y, r: 27 * k, key });
    };
    const D = 58 * k;

    if (sel.k === 'slot') {
      const s = this.slotViewPos(sel.slot);
      g.ellipse(s.x, s.y, 30, 20).stroke({ width: 2.5, color: C.accent });
      if (sel.armed) {
        const def = T[sel.armed];
        rangeCircle(s.x, s.y, def.range ? towerRange(this.ctx, sel.armed) : (def.rallyRange ?? 0), def.range ? C.accent : C.ice);
        const ghost = Art.towerIcon(sel.armed, Art.towerSpec(sel.armed).height);
        ghost.alpha = 0.55; ghost.position.set(s.x, s.y - Art.towerSpec(sel.armed).height / 2 + 10);
        this.ringC.addChild(ghost);
      }
      const list = this.ctx.level.towers, two = list.length <= 2;
      const o = fit(s.x, s.y - 10, 72, two ? 60 : 68, two ? 40 : 82);
      const at = two ? [[-1, -0.35], [1, -0.35]] : [[-0.8, -0.68], [0.8, -0.68], [-0.8, 0.68], [0.8, 0.68]];
      list.forEach((type, i) => btn(o.x + at[i][0] * D, o.y + at[i][1] * D, type, sel.armed === type, this.world.gold >= T[type].cost, c => c.addChild(Art.towerIcon(type, 44)), `${T[type].cost}`));
      if (sel.armed) {
        const def = T[sel.armed], box = new Container();
        const name = txt(def.name, 17, C.gold);
        const bl = plain(def.blurb ?? '', 11, C.armor, { wordWrap: true, wordWrapWidth: 184, align: 'center' });
        const bh = 34 + bl.height, bg = panel(208, bh);
        name.y = -bh / 2 + 15; bl.anchor.set(0.5, 0); bl.y = -bh / 2 + 26;
        box.addChild(bg, name, bl);
        box.scale.set(k);
        // bên có nhiều chỗ hơn: phải hoặc trái vòng nút
        const right = o.x < (a0.x + a1.x) / 2, bx = o.x + (right ? 1 : -1) * (D * (two ? 1 : 0.8) + 138 * k);
        box.position.set(bx, Math.max(a0.y + (bh / 2 + 56) * k, Math.min(a1.y - (bh / 2 + 8) * k, o.y)));
        this.ringC.addChild(box);
      }
    } else if (sel.k === 'tower' || sel.k === 'rally') {
      const t = towerAt(this.world, sel.slot);
      if (!t) { this.sel = { k: 'none' }; return; }
      const s = this.slotViewPos(sel.slot);
      const def = T[t.type];
      if (sel.k === 'rally') {
        rangeCircle(s.x, s.y, def.rallyRange ?? 0, C.ice);
        const hint = txt('Chạm lên đường để đặt điểm tập kết', 13), o = fit(s.x, s.y - 96, 130, 60, 20); hint.scale.set(k); hint.position.set(o.x, o.y); this.ringC.addChild(hint);
        return;
      }
      if (def.range) rangeCircle(s.x, s.y, towerRange(this.ctx, t.type));
      if (def.soldiers) g.ellipse(t.rally.x, t.rally.y, 12, 6).stroke({ width: 2.5, color: C.ice });
      g.ellipse(s.x, s.y, 30, 20).stroke({ width: 2.5, color: C.accent });
      const o = fit(s.x, s.y - 18, 92, 76, def.soldiers ? 98 : 40);
      const name = txt(`${def.name} · cấp ${t.level}`, 15), nc = new Container();
      nc.addChild(new Graphics().poly(cut(name.width + 22, 24, 6)).fill({ color: 0x1c1b1e, alpha: 0.92 }).stroke({ width: 1.5, color: C.line }), name);
      nc.scale.set(k); nc.position.set(o.x, o.y - 62 * k); this.ringC.addChild(nc);
      if (t.level < this.ctx.level.maxTowerLevel) {
        const cost = upgradeCost(this.ctx, t);
        btn(o.x - D * 1.1, o.y, 'upgrade', sel.armed === 'upgrade', this.world.gold >= cost, c => c.addChild(Art.icon('upgrade', 38)), `${cost}`);
      } else {
        const m = txt('Cấp cao\nnhất ở đây', 11, C.muted, { align: 'center' }); m.scale.set(k); m.position.set(o.x - D * 1.1, o.y); this.ringC.addChild(m);
      }
      btn(o.x + D * 1.1, o.y, 'sell', sel.armed === 'sell', true, c => c.addChild(Art.icon('sell', 34)), `+${sellValue(this.ctx, t)}`);
      if (def.soldiers) btn(o.x, o.y + D * 1.1, 'rally', false, true, c => c.addChild(Art.icon('rally', 34, C.ice)), 'Tập kết');
    } else if (sel.k === 'drop') {
      for (const p of this.ctx.paths) {
        p.pts.length && r.moveTo(p.pts[0].x, p.pts[0].y);
        for (const q of p.pts) r.lineTo(q.x, q.y);
        r.stroke({ width: this.ctx.level.roadWidth, color: C.accent, alpha: 0.32, join: 'round' });
      }
      const hint = txt('Chạm lên đường để thả lính', 15);
      hint.scale.set(k);
      hint.position.set((a0.x + a1.x) / 2, a1.y - 24 * k);
      this.ringC.addChild(hint);
    } else if (sel.k === 'wave') {
      const w = this.world;
      const idx = w.wave.started;
      const groups = this.ctx.level.waves[idx];
      if (!groups) return;
      const lines = [`Đợt ${idx + 1}/${this.ctx.level.waves.length}`];
      for (const gr of groups) lines.push(`${gr.count} ${this.ctx.enemies[gr.enemy].name}${this.ctx.paths.length > 1 ? ((gr.path ?? 0) === 0 ? ' · lối trên' : ' · lối dưới') : ''}`);
      const bonus = earlyBonus(this.ctx, w);
      lines.push(bonus > 0 ? `Chạm lần nữa: gọi sớm, +${bonus} vàng` : 'Chạm lần nữa để gọi');
      const ts = lines.map((l, i) => plain(l, i === 0 ? 14 : 12, i === 0 || i === lines.length - 1 ? C.gold : C.armor));
      const bw = Math.max(...ts.map(t => t.width)) + 28, hgt = lines.length * 18 + 18;
      const c = new Container(), bg = panel(bw, hgt); bg.position.set(bw / 2, hgt / 2); c.addChild(bg);
      ts.forEach((t, i) => { t.anchor.set(0, 0.5); t.position.set(14, 18 + i * 18); c.addChild(t); });
      const b = this.waveBtns.find(b => b.c.visible) ?? this.waveBtns[0];
      c.scale.set(k); c.position.set(b.c.x + 32 * k, Math.max(a0.y + 56 * k, Math.min(b.c.y - 10, a1.y - (hgt + 8) * k)));
      this.waveTip.addChild(c);
    }
  }

  // ---------------- hiệu ứng ----------------

  private ringFx(x: number, y: number, r: number, color: number) { ringBits(this.bits, x, y, r * 1.6, 0.35, color, 0.9); }
  private textFx(x: number, y: number, s: string, color: number, size: number) {
    const t = txt(s, size, color);
    t.position.set(x, y);
    this.fxC.addChild(t); this.fx.push({ g: t, life: 0.9, max: 0.9, vy: -32 });
  }
  private spawnMarker(x: number, y: number) { this.ringFx(x, y, 16, C.accent); }

  private updateFx(dt: number, realDt: number) {
    // chữ chạy theo giờ thật để còn thấy khi trận khựng lại
    this.fx = this.fx.filter(f => {
      f.life -= realDt;
      if (f.life <= 0) { f.g.destroy(); return false; }
      f.g.y += f.vy * realDt; f.g.alpha = Math.min(1, f.life / f.max * 2);
      return true;
    });
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const r = this.trails[i]; r.t += dt; const u = Math.min(1, r.t / art1a.states.tracer);
      r.s.position.set(r.x1 + (r.x2 - r.x1) * u, r.y1 + (r.y2 - r.y1) * u);
      if (u >= 1) { impact(this.bits, r.x2, r.y2, r.dir); r.s.removeFromParent(); this.trailPool.push(r.s); this.trails.splice(i, 1); }
    }
    this.scorch = this.scorch.filter(c => { c.t += dt; c.s.alpha = Math.min(1, (6 - c.t) / 2) * 0.8; if (c.t < 6) return true; c.s.destroy(); return false; });
    this.beams = this.beams.filter(b => (b.life -= dt) > 0);
    this.bits.update(this.ended ? realDt : dt);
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
      p.ring.poly(cut(58, 58, 12)).fill({ color: sel ? C.accent : 0x1c1b1e, alpha: sel ? 1 : 0.8 });
      const hw = 40 * (dead ? 0 : h.hp / h.maxHp);
      p.ring.rect(-21, 26.5, 42, 5).fill(0x0f0e10); if (hw > 0) p.ring.rect(-20, 27.5, hw, 3).fill(h.hp / h.maxHp > 0.3 ? C.hp : C.red);
      p.por.alpha = dead ? 0.4 : 1;
      p.t.text = dead ? `${Math.ceil(h.respawnAt - w.time)} giây` : this.ctx.heroes[h.type].name;
    }
    // Thả Dù
    const unlocked = dropUnlocked(w, this.ctx);
    this.dropBtn.visible = unlocked;
    if (unlocked) {
      const ready = dropReady(w, this.ctx);
      const g = this.dropG;
      di0(this.dropBtn, ready);
      g.clear();
      g.poly(cut(58, 58, 12, 0, 3)).fill({ color: 0x000000, alpha: 0.4 });
      g.poly(cut(58, 58, 12)).fill(this.sel.k === 'drop' ? 0xf09a1e : 0x262528).stroke({ width: 2, color: ready ? C.accent : C.line });
      if (!ready) {
        const frac = Math.max(0, (w.drop.readyAt - w.time) / this.ctx.rules.drop.cooldown);
        g.rect(-27, 27 - 54 * frac, 54, 54 * frac).fill({ color: 0x000000, alpha: 0.5 });
      } else if (this.tip?.point === 'drop') g.poly(cut(66 + Math.sin(this.clock * 6) * 5, 66 + Math.sin(this.clock * 6) * 5, 14)).stroke({ width: 2.5, color: C.accent });
      this.dropT.text = ready ? 'Thả Dù' : `${Math.max(1, Math.ceil(w.drop.readyAt - w.time))}`;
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
    box.addChild(panel(w, h, 0x1c1b1e, r.won ? C.accent : C.red));
    const title = txt(r.won ? 'Giữ được trạm!' : 'Mất trạm', 28, r.won ? C.gold : C.armor);
    title.position.set(0, -h / 2 + 36);
    box.addChild(title);
    if (r.won) {
      for (let i = 0; i < 3; i++) {
        const slot = Art.icon('star.empty', 62);
        slot.position.set((i - 1) * 66, -h / 2 + 96 - (i === 1 ? 10 : 0));
        box.addChild(slot);
        const st = Art.icon('star', 62);
        st.position.copyFrom(slot.position);
        st.visible = i < r.shown;
        box.addChild(st);
        r.starViews.push(st);
      }
      const info = txt(`Còn ${this.world.lives}/${this.ctx.level.lives} mạng · hạ ${this.world.stats.kills} địch${this.world.stats.reactions ? ` · Vỡ Vụn ${this.world.stats.reactions}` : ''}`, 13, C.armor);
      info.position.set(0, -h / 2 + 150);
      box.addChild(info);
      if (r.reclaim > 0) { const rc = txt(`+${r.reclaim}% tái chiếm`, 15, C.ice); rc.position.set(0, -h / 2 + 174); box.addChild(rc); }
    } else {
      const info = txt(`Thua ở đợt ${this.world.wave.started}/${this.ctx.level.waves.length} · hạ ${this.world.stats.kills} địch`, 14, C.armor);
      info.position.set(0, -h / 2 + 76);
      box.addChild(info);
      const hint = plain(this.loseHint(), 13, C.muted, { wordWrap: true, wordWrapWidth: 290, align: 'center' });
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
      this.bump(3);
      try { navigator.vibrate?.(25); } catch { /* */ }
      this.layoutResult();
      const st = r.starViews[r.shown - 1];
      st.scale.set(4.4); st.alpha = 0;
    }
    const full = 62 / 40;
    for (const st of r.starViews) if (st.visible && st.scale.x > full) { st.scale.set(Math.max(full, st.scale.x - dt * 12)); st.alpha = Math.min(1, st.alpha + dt * 6); }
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

  /** Tháp bắn thử vào một con Bọ Gỉ trên thẻ. */
  private towerDemo(type: string) {
    const view = new Container(), bits = new Bits();
    const tw = Art.tower(type, 1), foe = Art.actor('enemy.bogi');
    tw.root.position.set(-86, 8); tw.air?.position.set(-86, 8);
    foe.root.position.set(84, 8); foe.root.scale.set(1.3); foe.facing = -1;
    view.addChild(tw.root, foe.root, bits.normal);
    if (tw.air) view.addChild(tw.air);
    view.addChild(bits.add);
    const shard = Art.sheet('fx2').sprite('manhbang', false, view); shard.scale.set(shard.scale.x * 0.62); shard.visible = false;
    const every = type === 'drone' ? 1.9 : 1.3, flight = type === 'drone' ? 0.9 : 0.35;
    let t = every - 0.5, m = { x: 0, y: 0 }, coldT = 0;
    return {
      view, update: (dt: number) => {
        const was = t; t += dt; coldT -= dt;
        tw.aim = 0.2;
        if (t >= every) { t -= every; m = tw.fire({ x: 170, y: 0 }, flight); }
        if (was < flight && t >= flight) {
          foe.hit();
          if (type === 'drone') bombBlast(bits, 84, 8, 30); else { frostHit(bits, 84, -8); coldT = 0.8; }
        }
        foe.setCold(coldT > 0);
        shard.visible = type === 'frozen' && t < flight;
        if (shard.visible) { const u = t / flight, y0 = 8 + m.y; shard.position.set(-86 + m.x + (170 - m.x) * u, y0 + (-8 - y0) * u); shard.rotation = Math.atan2(-8 - y0, 170 - m.x); }
        tw.update(dt); foe.update(dt); bits.update(dt);
      },
    };
  }
}
