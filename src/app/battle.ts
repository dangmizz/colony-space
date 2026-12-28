// Cảnh trận: vẽ World qua lớp hình (Art), giao diện trong trận, hướng dẫn, kết thúc có chấm sao.
// Không vẽ trực tiếp nhân vật hay tháp ở đây: mọi hình lấy qua Art, số đo lấy qua Art.unit / Art.towerSpec.

import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { Ctx, DATA, enemyPace, makeCtx, starsFor, modsFrom } from '../core/data';
import {
  applyCommand, bargePose, buildCost, canCallWave, Command, createWorld, dropCooldown, dropReady, dropUnlocked, earlyBonus, GameEvent, sellValue, skillCost, slotPos, step, strikeAt,
  towerAt, ultCooldown, upgradeCost, World,
  hidden, netPoints, ReactionKind, towerKit, defenceOf } from '../core/sim';
import { towerStats } from '../core/stats';
import { FrameWatch } from './frame-watch';
import { cardFiles } from './needs';
import { aidFrom, clearBattle, heroesOwned, kitFor, loadMeta, teamFor, Meta, saveBattle, saveMeta } from '../save/save';
import { Art, BREAK } from '../art/registry';
import type { ActorArt, MapArt, TowerArt } from '../art/types';
import { cut, IconId } from '../art/icons';
import { foeFace, InfoPanel } from './info-panel';
import { beamHit, Bits, bombBlast, casing, crackArmor, debris, dust, embers, type Flight, frostBurst, frostHit, glowAt, heavyHit, impact, quality, ring as ringBits, robotBreak, saltCloud, shatter, smoke, sparks, sweep, tail, crawl, shockDust } from '../art/sprite/fx';
import art1a from '../data/thu1a.json';
import { audio } from '../audio/audio';
import { bar, Btn, C, fit, hitRect, inRect, makeButton, panel, plain, txt } from './draw';
import { type Line, Overlay } from './overlay';
import { Radio, speakerName } from './radio';
import { perf } from './perf';
import { baseScale, FLAG_R, flagSpots, HUD_Z, itemX, ROW_H, ROW_Y, rowLift, slotX, strips, TOWER_K, UNIT_Z } from './hud';
import { BLEED } from '../art/sprite/maps';
import { LESSONS, LessonView } from './lessons';
import { MapAct, MapFx } from './mapfx';
import { buzz, Scene, Screen, settings } from './screen';
import { settingsCard } from './settings';
import { CA, Mode, MODES, Trial } from '../core/modes';
import { caBuilds, drawCaResult } from './ca-truc';
import { CaResult, scoreCa } from '../save/ca';
import { addBattle, claim } from '../save/progress';
import { buildsFor, Drop, FRESH, NEW_GEAR, grant, heroLevel, joinedBy, modsFor, roll, Spoils, spoils, winExp } from '../save/growth';
import { gearIcon, RARITY } from '../art/gear';
import { GROWTH } from '../core/growth';
import diary from '../data/diary.json';
import story from '../data/story.json';
import tutorial from '../data/tutorial.json';

/** Màu và tên từng hệ sát thương, cho vòng kháng dưới chân Giáp Thích Nghi. */
const RESIST: Record<string, [number, string]> = { physical: [0xffa53a, 'VẬT LÝ'], laser: [0x6dff8a, 'LASER'], electric: [0xb98cff, 'ĐIỆN'], cold: [0x8fe6ff, 'BĂNG'], control: [0xd8d2c8, 'LÍNH'] };
/** Tháp khắc chế một con địch, hợp nhất đứng trước. */
function foesOf(ctx: Ctx, e: World['enemies'][number]): string[] {
  const d = ctx.enemies[e.type], D = defenceOf(ctx, e);
  if (d.adapt) return ['laserbeam', 'machinegun', 'tesla', 'lasergun', 'shockwave', 'drone'].filter(k => ctx.towers[k].group !== e.resist);
  if (e.shield > 0) return d.flying ? ['tesla'] : ['tesla', 'shockwave'];
  if (D.armor >= 0.3) return ['lasergun', 'laserbeam'];
  if (d.burrow) return ['barrack', 'drone', 'shockwave'];
  if (d.flying) return D.insulated ? ['machinegun', 'frozen'] : ['machinegun', 'tesla'];
  if (d.speed >= 80 && !d.boss) return d.coldproof ? ['barrack'] : ['barrack', 'frozen'];
  if (D.insulated) return D.regen && !d.coldproof ? ['frozen', 'lasergun', 'laserbeam'] : ['lasergun', 'laserbeam', 'machinegun'];
  return (d.spacing ?? 2) <= 1.8 ? ['drone', 'tesla'] : [];
}
type Sel =
  | { k: 'none' }
  | { k: 'slot'; slot: number; armed: string | null }
  | { k: 'tower'; slot: number; armed: string | null }
  | { k: 'rally'; slot: number }
  | { k: 'hero'; id: number }
  | { k: 'drop' }
  | { k: 'ult'; id: number }
  | { k: 'item'; id: string }
  | { k: 'wave' }
  | { k: 'act'; act: MapAct };

interface Ptr { x: number; y: number; sx: number; sy: number; mode: 'tap' | 'heroDrag' | 'pan' | 'pinch'; heroId?: number; moved: boolean; ui?: Btn; /** Nút của vòng chọn được nhấn xuống. */ ring?: string; /** Nhấn trúng một bảng: nuốt luôn, không xuyên xuống bản đồ. */ dead?: boolean }
interface RingBtn { x: number; y: number; r: number; key: string }
interface Fx { g: Container; life: number; max: number; vy: number; pop?: boolean }
interface Flyer { s: Sprite; kind: Flight; x1: number; y1: number; x2: number; y2: number; t: number; life: number; arc: number; wait: number; done: () => void }
interface TowerView { c: Container; art: TowerArt; shadow: Sprite; level: number; landed: boolean; slot: number }
interface HpBar { g: Graphics; shown: number }
interface EnemyView { art: ActorArt; hp: HpBar; lx: number; ly: number; atkT: number; flash: number }
interface UnitView { art: ActorArt; hp: HpBar; ring?: Graphics; label?: Text; lx: number; ly: number; atkT: number; pod?: Container }
interface Trail { s: Sprite; x1: number; y1: number; x2: number; y2: number; t: number; dir: number; life: number; heavy?: boolean }

/** Ảnh tháp phóng lên để Súng Máy cấp 1 cao 72 điểm như đã duyệt; mọi tháp chung bệ 46,5. */
/** Bề rộng thanh máu boss (đơn vị thiết kế). */
const BOSS_W = 188;
const TOWER_Z = art1a.sizes[0] / art1a.heightLevel1 * TOWER_K;
const MAX_SHAKE = 3;
interface Tip { id: string; show: string; done: string; point: string | null; text: string; drag?: boolean }

export interface BattleResult { levelId: string; won: boolean; stars: number; firstWin: boolean; prevStars: number; mode?: Mode }
export interface BattleDeps { screen: Screen; levelId: string; mode?: Mode; toMap: (r?: BattleResult) => void; restart: () => void; /** Thắng rồi bấm Chơi lại: chiếu nốt truyện của lần thắng này rồi mới vào trận mới. */ again: (r: BattleResult) => void; /** Dựng lại cảnh trận từ bản vừa lưu (đổi cỡ chữ). */ reload: () => void }

/** Lời của một màn trong story.json. */
interface Tale { before?: Line[]; after?: Line[]; join?: Line[]; bossStory?: Line[]; phases?: Line[][]; radio?: Record<string, Line[]>; lose?: Line[]; replay?: Line[] }
interface Unlock { towers: string[]; heroes: string[]; title: string; /** Lời ghi trên phiếu kho. */ note?: string }

/** Màu riêng từng hero, vẽ vành dưới chân để dễ thấy giữa đám đông. */
const HERO_TINT: Record<string, number> = { an: 0x6fd0ff, vy: 0x3dffb0, bao: 0xff8a3c, han: 0xc8f2ff, loi: 0xc58bff, ven: 0xffd257, quang: 0x6dffcf, chap: 0xff6fae };
const VOLT = 0xb98cff, SHIELD = 0x6fd8ff, SPORE = 0xc8ff4a;

/** Màu của hai dạng cấp 4: dùng cho quầng nền và biểu tượng. */
const FORM_COLOR: Record<string, number> = { a: 0xffb347, b: 0x6fd8ff };
const ENEMY_CARD_SEEN = (t: string) => 'enemy.' + t;

const di0 = (b: Container, ready: boolean) => { b.children[1].alpha = ready ? 1 : 0.45; };

/** Một bộ theo dõi cho cả phiên chơi: đổi trận vẫn nhớ máy này chịu được mức nào. */
const watcher = new FrameWatch();

interface Notice { c: Container; life: number; btn: Btn }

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
  private shotN = 0; private shoutAt = -9;
  private trails: Trail[] = []; private trailPool: Sprite[] = [];
  private scorch: { s: Sprite; t: number }[] = [];
  private perfT: Text | null = null;
  private dead = false;
  private fx: Fx[] = [];
  private beams: { x1: number; y1: number; x2: number; y2: number; life: number; w?: number; dim?: boolean }[] = [];
  private flyers: Flyer[] = [];
  private lobbed?: { x: number; y: number };
  /** Vòng báo cú gặt của boss, nằm dưới chân mọi người. */
  private dangerG = new Graphics();
  private foeId = 0; private foeRing = new Graphics(); private info = new InfoPanel();
  /** Chỗ vòng nút và bảng mô tả đang chiếm (điểm màn hình): nút đáy nằm dưới thì mờ và thôi ăn chạm. `solid` là bảng, chạm vào không xuyên. */
  private cover: { x: number; y: number; w: number; h: number; solid?: boolean }[] = [];
  private ringBox?: { x: number; y: number; rx: number; ry: number };
  private bossC = new Container(); private bossG = new Graphics(); private bossT = txt('', 10.5); private bossHint = txt('CHẠM VÀO LƯỠI GẶT!', 15, C.gold);
  private bossOn = false;
  private healT = 0; private saidAt: Record<string, number> = {};
  private live!: MapFx;
  private minis = new Map<number, import('pixi.js').Sprite>(); private dogs = new Map<number, ActorArt>();
  /** Tia giữ liên tục của Laser Beam; và tia sét. */
  private rays = new Map<number, { target: number; heat: number; life: number }>();
  private zaps: { pts: { x: number; y: number }[]; life: number; w: number }[] = [];
  /** Vách, lửa, mưa đạn, tia vệ tinh; và quầng màu của dạng cấp 4. */
  private shieldG = new Graphics();
  private zoneG = new Graphics(); private zoneAir = new Graphics();
  private ultBtns: { c: Container; g: Graphics; t: Text; id: number }[] = [];
  private itemC = new Container(); private itemBtns: Btn[] = []; private itemKey = '?';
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
  private dropBtn = new Container(); private dropG = new Graphics(); private dropT = txt('', 16);
  private toastT = txt('', 16); private toastLife = 0;
  private bannerT = txt('', 34); private bannerLife = 0;
  private waveBtns: { c: Container; g: Graphics; path: number }[] = [];
  private waveTip = new Container();
  private heroDragG = new Graphics();
  private tipLow = 0;
  private cardC = new Container();

  // hướng dẫn
  private tips: Tip[];
  private tip: Tip | null = null;
  private selKey = '';
  private tipText = plain('', 15, C.armor, { wordWrap: true, wordWrapWidth: 330, align: 'center' });
  private tipBg = new Graphics();
  private notices: Notice[] = [];
  private radio = new Radio(() => { const s = this.deps.screen; return (s.LW - s.safe.l - s.safe.r) / s.ui; });

  private onHidden = () => { if (document.hidden) this.pauseAndSave(); };
  private onPageHide = () => this.pauseAndSave();

  private mode?: Mode; private markG = new Graphics();
  /** Mảnh nhật ký còn giấu trên bản đồ này. */
  private page?: (typeof diary.pages)[number]; private pageG = new Graphics(); private pageT = 0;

  constructor(private deps: BattleDeps, restored?: World) {
    this.meta = loadMeta();
    const levelId = restored?.levelId ?? deps.levelId;
    const mode = restored ? restored.mode : deps.mode; this.mode = mode;
    this.ctx = makeCtx(levelId, restored?.mods ?? (mode === 'ca' ? modsFrom(CA.upgrades) : modsFor(this.meta, !!mode)), mode, restored?.builds ?? (mode === 'ca' ? caBuilds() : buildsFor(this.meta, !!mode)));
    this.world = restored ?? createWorld(this.ctx, mode === 'ca' ? 84 : (Date.now() % 100000) | 0, { items: mode ? [] : this.meta.loadout.filter(id => (this.meta.items[id] ?? 0) > 0), team: teamFor(this.meta, levelId), kit: kitFor(this.meta, levelId), diff: mode ? 1 : this.meta.difficulty, aid: this.ctx.level.finale ? aidFrom(this.meta) : [] });
    this.world.events = [];
    this.lastPhase = this.world.wave.phase;
    this.camX = this.ctx.level.world.width / 2; this.camY = this.ctx.level.world.height / 2;
    this.speed = this.meta.settings.speed;
    if (!restored) { this.meta.plays++; saveMeta(this.meta); }
    this.tips = (mode ? [] : (tutorial as any)[levelId] ?? []) as Tip[];
    this.page = diary.pages.find(p => p.level === levelId && !mode && !this.ctx.level.test && !this.meta.logs.includes(levelId));
    this.overlay = new Overlay(deps.screen); this.replay = this.heard('before');

    const L = this.ctx.level;
    this.map = Art.map(L.map, { width: L.world.width, height: L.world.height, paths: this.ctx.paths, roadWidth: L.roadWidth, slots: this.ctx.slots, slotAlt: this.ctx.slotAlt, turbine: L.turbine });
    if (this.ctx.bargeWay.length) this.map.setBarge?.(bargePose(this.world, this.ctx), true);
    if (L.test) {
      // màn đang sửa: ảnh nền không khớp nữa, nên tô đường và bãi đáp theo dữ liệu
      const g = new Graphics();
      for (const [w, col, al] of [[L.roadWidth + 6, 0x2a2622, 0.9], [L.roadWidth, 0x8f8985, 0.95]]) for (const p of this.ctx.paths) { g.moveTo(p.pts[0].x, p.pts[0].y); for (const q of p.pts) g.lineTo(q.x, q.y); g.stroke({ width: w, color: col, alpha: al, join: 'round', cap: 'round' }); }
      for (const s of this.ctx.slots) g.ellipse(s.x, s.y, 28, 18).fill(0x37302b).stroke({ width: 2.5, color: C.accent });
      this.map.root.addChild(g);
    }
    this.ents.sortableChildren = true;
    this.beamG.blendMode = 'add'; this.zoneAir.blendMode = 'add';
    for (const m of this.map.standing ?? []) { m.view.zIndex = m.y; this.ents.addChild(m.view); }
    this.live = new MapFx(this.ctx, this.ents, i => this.slotViewPos(i));
    this.worldC.addChild(this.map.root, this.live.ground, this.decals, this.rangeG, this.dangerG, this.foeRing, this.zoneG, this.ents, this.bits.normal, this.shots, this.shieldG, this.beamG, this.zoneAir, this.bits.add, this.airC, this.live.sky, this.fxC, this.map.over, this.markG, this.overlayW);
    this.bossHint.visible = false;
    this.overlayW.addChild(this.pageG, this.bossHint, this.tipWorld, this.heroDragG, this.ringG, this.ringC, this.waveTip);
    this.root.addChild(this.worldC, this.ui, this.tipUi, this.overlay.root);
    this.buildWaveButtons();
    this.buildHud();
    this.tipUi.addChild(this.tipBg, this.tipText);

    audio.setRegion(this.ctx.level.chapter ?? 1); audio.music('battle');
    audio.setIntensity(0);
    if (restored) { this.intro = false; this.paused = true; this.showPause(); }
    else {
      // thoại trước trận, rồi mới cho chơi
      const lines = this.once('before');
      this.banner(mode ? MODES[mode].name : L.name);
      if (mode && mode !== 'endless') setTimeout(() => { if (!this.dead) this.toast(L.ca ? L.ca.mods.map(k => CA.mods[k].text).join(' ') : MODES[mode].short.replace('ít tháp', `${L.maxTowers} tháp`)); }, 1700);
      setTimeout(() => {
        if (this.ended || this.dead) return;
        if (lines.length) this.told('before');
        this.overlay.dialogue(lines, () => this.lessons(true, () => { this.intro = false; this.trigger('start'); }));
      }, 900);
    }

    document.addEventListener('visibilitychange', this.onHidden);
    window.addEventListener('pagehide', this.onPageHide);
  }

  get busy() { return !this.paused && !this.intro; }

  destroy() {
    this.dead = true; perf.stop();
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
    const panelG = panel(228, 34, 0x1c1b1e, C.accent, 0.88); panelG.position.set(114, 20);
    for (const x of [62, 131]) panelG.rect(x - 114, -9, 1.5, 18).fill(C.line);
    const li = Art.icon('lives', 19); li.position.set(17, 20);
    const gi = Art.icon('gold', 19); gi.position.set(75, 20);
    const wi = Art.icon('wave', 18); wi.position.set(142, 20);
    this.livesT.anchor.set(0, 0.5); this.livesT.position.set(29, 20);
    this.goldT.anchor.set(0, 0.5); this.goldT.position.set(87, 20);
    this.waveT.anchor.set(0, 0.5); this.waveT.position.set(154, 20);
    this.hudTL.addChild(panelG, li, gi, wi, this.livesT, this.goldT, this.waveT);

    const pause = makeButton('', 38, 38, C.panelHi, 18);
    pause.view.addChild(Art.icon('pause', 21));
    pause.view.position.set(-23, 23);
    const spd = makeButton('1×', 46, 38, C.panelHi, 16);
    spd.view.position.set(-46 - 6 - 25, 23);
    this.speedLbl = spd.label;
    this.hudTR.addChild(pause.view, spd.view);
    const s = this.deps.screen;
    this.uiBtns.push(
      { view: pause.view, hit: () => hitRect(s, pause.view, 54, 56, s.ui * HUD_Z), onTap: () => { if (!this.ended) { this.paused = true; this.showPause(); } } },
      { view: spd.view, hit: () => hitRect(s, spd.view, 54, 56, s.ui * HUD_Z), onTap: () => this.cycleSpeed() },
    );

    this.syncPortraits();
    this.bossC.visible = false; this.bossT.y = 7.5; this.bossC.addChild(this.bossG, this.bossT);

    // nút Thả Dù (dưới phải)
    const dg = this.dropG;
    const di = Art.icon('drop', 38);
    this.dropT.position.set(0, 0);
    this.dropBtn.addChild(dg, di, this.dropT);
    this.hudBL.addChild(this.dropBtn); this.hudBR.addChild(this.itemC);
    this.placeRow();
    this.uiBtns.push({
      view: this.dropBtn, hit: () => hitRect(s, this.dropBtn, 58, 64, s.ui * HUD_Z),
      onTap: () => {
        if (!dropUnlocked(this.world, this.ctx)) return;
        if (!dropReady(this.world, this.ctx)) { this.toast(`Thả Dù còn ${Math.ceil(this.world.drop.readyAt - this.world.time)} giây`); return; }
        this.sel = this.sel.k === 'drop' ? { k: 'none' } : { k: 'drop' };
        audio.play('tap');
      },
    });

    this.toastT.alpha = 0; this.bannerT.alpha = 0;
    this.ui.addChild(this.hudTL, this.hudTR, this.hudBL, this.hudBR, this.cardC, this.info.root, this.bossC, this.radio.root, this.toastT, this.bannerT);
    this.updateSpeedLabel();
  }

  /** Mỗi hero một nút chân dung; hero tới giữa trận thì thêm nút mới. */
  private syncPortraits() {
    const s = this.deps.screen;
    this.world.heroes.slice(this.portraits.length).forEach(h => {
      const c = new Container(), guest = this.portraits.length >= 2, home = guest ? this.hudTL : this.hudBL;
      const por = Art.portrait('hero.' + h.type, 46, h.type === 'vy' ? C.laser : C.accent);
      const ring = new Graphics();
      const t = txt('', 16);
      c.addChild(ring, por, t);
      home.addChild(c);
      this.portraits.push({ c, ring, t, id: h.id, por });
      this.uiBtns.push({ view: c, hit: () => hitRect(s, c, 58, 64, s.ui * HUD_Z), onTap: () => this.tapPortrait(h.id) });
      const U = this.ctx.heroes[h.type].ult;
      if (U && this.ctx.level.ults) {
        const uc = new Container(), ug = new Graphics(), ic = Art.icon(U.kind, 28), ut = txt('', 15);
        uc.addChild(ug, ic, ut);
        home.addChild(uc);
        this.ultBtns.push({ c: uc, g: ug, t: ut, id: h.id });
        this.uiBtns.push({ view: uc, hit: () => hitRect(s, uc, 58, 64, s.ui * HUD_Z), onTap: () => this.tapUlt(h.id) });
      }
    });
    this.placeRow();
  }

  /** Một hàng ở đáy: hero, tuyệt chiêu, Thả Dù. Hero thứ ba (khách giữa trận) đứng riêng dưới bảng mạng và vàng. */
  private placeRow() {
    const n = Math.min(2, this.portraits.length), ults = this.ultBtns.length > 0;
    this.portraits.forEach((p, i) => i < 2 ? p.c.position.set(slotX(i), ROW_Y) : p.c.position.set(28, 76));
    this.ultBtns.forEach((u, i) => i < 2 ? u.c.position.set(slotX(n + i, 1), ROW_Y) : u.c.position.set(28 + 58, 76));
    this.dropBtn.position.set(slotX(n * (ults ? 2 : 1), ults ? 2 : 1), ROW_Y);
  }

  layout() {
    const s = this.deps.screen;
    const W = this.ctx.level.world;
    this.baseScale = baseScale(s, W);
    this.applyCamera();
    const k = s.ui, q = k * HUD_Z, mid = this.midX();
    const L = this.ctx.level, pads = [...this.ctx.slots, ...this.ctx.slotAlt.filter(p => !!p)] as { x: number; y: number }[];
    flagSpots(s, W, this.ctx.paths, pads, Math.min(2, L.heroes.length), !!L.ults, this.world.items.length, L.heroes.length > 2 || this.portraits.length > 2).forEach((p, i) => this.waveBtns[i].c.position.set(p.x, p.y));
    this.hudTL.scale.set(q); this.hudTL.position.set(s.safe.l + 8, s.safe.t + 8);
    this.hudTR.scale.set(q); this.hudTR.position.set(s.LW - s.safe.r - 8, s.safe.t + 8);
    this.hudBL.scale.set(q); this.hudBL.position.set(s.safe.l + 8, s.LH - rowLift(s.safe.b) - 8);
    this.hudBR.scale.set(q); this.hudBR.position.set(s.LW - s.safe.r - 8, s.LH - rowLift(s.safe.b) - 8);
    this.bossC.scale.set(k * Math.min(1, this.topGap() / BOSS_W)); this.bossC.position.set(mid, s.safe.t + 8);
    this.toastT.scale.set(k); this.toastT.position.set(s.LW / 2, s.safe.t + 68 * k);
    this.radio.root.scale.set(k); this.radio.root.position.set(s.LW / 2, this.radioY());
    this.bannerT.scale.set(k); this.bannerT.position.set(s.LW / 2, s.LH * 0.3);
    this.tipUi.scale.set(k); this.tipUi.position.set(mid, s.safe.t + 28 * k);
    this.refreshTip();
    this.overlay.layout();
    if (this.resultSpec) this.layoutResult();
  }

  private applyCamera() {
    const s = this.deps.screen, W = this.ctx.level.world;
    const sc = this.baseScale * this.zoom;
    const halfW = s.LW / 2 / sc, halfH = s.LH / 2 / sc;
    // phóng to thì kéo quá mép được một đoạn, để ô nào cũng rời khỏi hàng nút
    const mx = Math.min(BLEED.x, Math.max(0, s.LW / this.baseScale - W.width) / 2), my = Math.min(BLEED.y, ROW_H * s.ui / sc);
    this.camX = halfW * 2 >= W.width + mx * 2 ? W.width / 2 : Math.max(halfW - mx, Math.min(W.width + mx - halfW, this.camX));
    this.camY = halfH * 2 >= W.height ? W.height / 2 : Math.max(halfH, Math.min(W.height + (this.zoom > 1.02 ? my : 0) - halfH, this.camY));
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
  private updateSpeedLabel() { this.speedLbl.text = `${String(this.speed).replace('.', ',')}×`; }

  private bump(n: number) { if (!settings.still) this.shake = Math.max(this.shake, Math.min(MAX_SHAKE, n)); }
  /** Dòng bộ đàm nằm sát mép trên cho đỡ che ô tháp; có dòng nhắc hoặc mẹo thấp ở đó thì lùi xuống dưới nó. */
  private radioY() { const s = this.deps.screen, low = this.toastLife > 0 || this.tip && (this.tipLow > 0 || this.tipText.height > 30); return s.safe.t + (low ? 100 : this.bossC.visible ? 62 : 58) * s.ui; }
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
  /** Bề rộng còn trống ở mép trên, giữa hai cụm nút (đơn vị thiết kế). */
  private topGap() { const s = this.deps.screen; return (s.LW - s.safe.l - s.safe.r) / s.ui - 418 * HUD_Z; }
  /** Giữa khoảng trống ấy, điểm màn hình. */
  private midX() { const s = this.deps.screen, k = s.ui * HUD_Z; return (s.safe.l + 290 * k + s.LW - s.safe.r - 128 * k) / 2; }
  private refreshTip() {
    const t = this.tip;
    this.tipText.text = t ? t.text : '';
    this.tipBg.clear();
    if (t) {
      // vừa khoảng trống giữa bảng mạng vàng và nút tốc độ; máy có tai thỏ thì khoảng này hẹp, chữ tự xuống dòng
      const max = Math.max(190, Math.min(380, this.topGap() - (this.notices.length ? 90 : 0))), st = this.tipText.style;
      st.fontSize = 14; st.wordWrapWidth = max - 20;
      for (const f of [13, 12, 11]) if (this.tipText.height > 26) st.fontSize = f; // giữ một dòng cho khỏi che chiến trường
      const w = Math.min(max, this.tipText.width + 28), h = this.tipText.height + 12;
      this.tipText.y = this.tipBg.y = Math.max(0, h / 2 - 24) + (this.tipLow = this.bossC.visible ? 28 : 0); // chữ hai dòng thì nở xuống dưới, không lẹm mép trên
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
    if (kind === 'turbine') { const T = this.ctx.level.turbine; return T ? { world: { x: T.x, y: T.y - 78 } } : null; }
    if (kind === 'boss') { const e = w.enemies.find(e => e.boss); return e ? { world: { x: e.x, y: e.y - 92 } } : null; }
    if (kind === 'gate') { const p = this.ctx.level.gates?.at[2]; return p ? { world: { x: p.x, y: p.y - 40 } } : null; }
    if (kind === 'lamp') { const l = this.ctx.level.lamps?.find((_, i) => !w.map.lamps.includes(i)); return l ? { world: { x: l.x, y: l.y - 62 } } : null; }
    if (kind === 'crane') { const K = this.ctx.level.crane; return K ? { world: { x: K.x - 6, y: K.y } } : null; }
    if (kind === 'wave') { const b = this.waveBtns.find(b => b.c.visible); return b ? { world: { x: b.c.x, y: b.c.y - 18 } } : null; }
    if (kind === 'tower') { const tw = w.towers[0]; if (!tw) return null; const s = slotPos(w, this.ctx, tw.slot); return { world: { x: s.x, y: s.y - 62 } }; }
    if (kind === 'hero') {
      const h = w.heroes[Number(arg)];
      if (!h || h.respawnAt > 0) return null;
      // gợi ý kéo An tới đoạn đường địch sắp đi qua
      const p = this.ctx.paths[0].at(this.ctx.paths[0].length * 0.52);
      return { world: { x: h.x, y: h.y - 50 }, drag: { x: p.x, y: p.y } };
    }
    const s = this.deps.screen, k = s.ui;
    if (kind === 'drop' || kind === 'portrait') { const c = kind === 'drop' ? this.dropBtn : this.portraits[Number(arg)]?.c; if (!c) return null; const g = c.getGlobalPosition(); const lp = s.rotated ? { x: g.y, y: window.innerWidth - g.x } : g; return { ui: { x: lp.x, y: lp.y - 30 * k } }; }
    return null;
  }

  private drawTip() {
    const g = this.tipWorld;
    g.clear();
    this.tipUi.visible = !!this.tip && !this.overlay.active && !this.ended && !this.intro && (this.sel.k === 'none' || this.sel.k === 'hero' || (this.ringOpen() ? /^(ring|slot)/.test(this.tip.point ?? '') : !!this.tip.point));
    if (this.tip && (this.tipLow > 0) !== this.bossC.visible) this.refreshTip(); // có thanh máu boss thì mẹo nằm dưới nó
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
    if (h.respawnAt > 0) this.toast('Đang hồi sức: chạm chỗ muốn tới khi đứng dậy');
    this.sel = this.sel.k === 'hero' && this.sel.id === id ? { k: 'none' } : { k: 'hero', id };
    audio.play('tap');
  }

  private tapUlt(id: number) {
    const h = this.world.heroes.find(x => x.id === id)!, U = this.ctx.heroes[h.type].ult!;
    audio.play('tap');
    if (this.world.time < h.ultAt) { this.toast(`${U.name} còn ${Math.ceil(h.ultAt - this.world.time)} giây`); return; }
    this.sel = this.sel.k === 'ult' && this.sel.id === id ? { k: 'none' } : { k: 'ult', id };
  }

  private tapItem(id: string) {
    audio.play('tap');
    const def = DATA.items.find(i => i.id === id)!;
    if (this.sel.k !== 'item' || this.sel.id !== id) { this.sel = { k: 'item', id }; return; }
    this.sel = { k: 'none' };
    if (!def.point) this.cmd({ c: 'item', id });
  }

  /** Nút vật phẩm: hàng bên trái nút Thả Dù, dựng lại khi túi đổi. */
  private syncItems() {
    const sel = this.sel.k === 'item' ? this.sel.id : '', key = this.world.items.join() + '|' + sel;
    if (key === this.itemKey) return;
    this.itemKey = key;
    this.itemC.removeChildren().forEach(c => c.destroy({ children: true }));
    this.uiBtns = this.uiBtns.filter(b => !this.itemBtns.includes(b)); this.itemBtns = [];
    const s = this.deps.screen;
    this.world.items.forEach((id, i) => {
      const c = new Container(), on = sel === id;
      c.position.set(itemX(i), ROW_Y);
      c.addChild(new Graphics().poly(cut(50, 50, 10, 0, 3)).fill({ color: 0x000000, alpha: 0.4 }).poly(cut(50, 50, 10)).fill(on ? 0xf09a1e : 0x262528).stroke({ width: 2, color: on ? 0xffdc9a : C.line }), Art.icon(id as IconId, 32));
      this.itemC.addChild(c);
      this.itemBtns.push({ view: c, hit: () => hitRect(s, c, 58, 64, s.ui * HUD_Z), onTap: () => this.tapItem(id) });
    });
    this.uiBtns.push(...this.itemBtns);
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
    // Thứ tự ăn chạm: nút của vòng chọn, bảng đang mở, hàng nút, chiêu đang chờ đặt, rồi mới tới hero, ô tháp và địch.
    const w = this.toWorld(x, y), rb = this.ringAt(w.x, w.y);
    if (rb) { p.ring = rb.key; return; }
    if (this.ringOpen() && this.cover.some(c => c.solid && inRect(x, y, c))) { p.dead = true; return; }
    const ui = this.hitUi(x, y);
    if (ui) { p.ui = ui; return; }
    if (this.info.rect && inRect(x, y, this.info.rect)) { p.dead = true; return; }
    if (this.placing() || this.inRing(w.x, w.y) || this.waveAt(w.x, w.y)) return;
    const h = this.heroAt(w.x, w.y);
    if (h) { p.mode = 'heroDrag'; p.heroId = h; }
  }

  move(id: number, x: number, y: number) {
    const p = this.ptrs.get(id);
    if (!p) return;
    const dx = x - p.x, dy = y - p.y;
    p.x = x; p.y = y;
    if (Math.hypot(x - p.sx, y - p.sy) > (this.placing() ? 18 : 10)) p.moved = true;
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
    if (p.mode === 'tap' && p.moved && !p.ui && !p.ring && !p.dead) p.mode = 'pan';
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
    if (p.dead) return;
    if (p.ui) { if (inRect(x, y, p.ui.hit())) p.ui.onTap(); return; }
    const w = this.toWorld(x, y);
    // ngón tay trượt mà vẫn nhấc trong đúng nút thì vẫn tính
    if (p.ring) { if (this.ringAt(w.x, w.y)?.key === p.ring) this.tapRing(p.ring); return; }
    if (!p.moved && this.tapLive(w.x, w.y)) return;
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
    return this.uiBtns.find(b => b.view.visible && !this.covered(b) && (!b.enabled || b.enabled()) && inRect(x, y, b.hit()));
  }

  /** Nút này đang nằm dưới vòng nút hoặc bảng mô tả. */
  private covered(b: Btn) {
    if (!this.ringOpen() || !this.cover.length) return false;
    const r = b.hit();
    return this.cover.some(c => c.x < r.x + r.w && c.x + c.w > r.x && c.y < r.y + r.h && c.y + c.h > r.y);
  }

  /** Nút của vòng chọn ở chỗ chạm, tính cả nhãn giá bên dưới; hai nút sát nhau thì lấy nút gần hơn. */
  private ringAt(x: number, y: number): RingBtn | undefined {
    if (!this.ringOpen()) return;
    let best: RingBtn | undefined, bd = Infinity;
    for (const b of this.ring) {
      const k = b.r / 27, dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy);
      if ((d <= b.r + 4 || (Math.abs(dx) <= 27 * k && dy >= -27 * k && dy <= 41 * k)) && d < bd) { bd = d; best = b; }
    }
    return best;
  }
  /** Chỗ chạm nằm trong vành nút đang mở. */
  private inRing(x: number, y: number) { const o = this.ringBox; return this.ringOpen() && !!o && Math.hypot((x - o.x) / o.rx, (y - o.y) / o.ry) <= 1; }
  private waveAt(x: number, y: number) { return this.waveBtns.find(b => b.c.visible && Math.hypot(b.c.x - x, b.c.y - y) < 26 * b.c.scale.x); }
  /** Đang chờ chạm bản đồ để đặt dù, tuyệt chiêu, vật phẩm hoặc điểm tập kết. */
  private placing() { return ['drop', 'ult', 'item', 'rally'].includes(this.sel.k); }

  /** Đang mở vòng xây, vòng tháp hoặc đặt điểm tập kết. */
  private ringOpen() { return this.sel.k === 'slot' || this.sel.k === 'act' || this.sel.k === 'tower' || this.sel.k === 'rally'; }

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

  /** Chạm vào thứ dùng được ngay trên bản đồ: lưỡi gặt đang quay (ưu tiên trước mọi thứ), tuabin gãy. */
  private tapLive(x: number, y: number): boolean {
    const boss = this.world.enemies.find(e => e.boss && e.boss.reapAt > 0 && e.hp > 0 && this.ctx.enemies[e.type].reap);
    if (boss && Math.hypot(boss.x - x, boss.y - 24 - y) < 66) { if (this.cmd({ c: 'jam' })) this.trigger('jam'); return true; }
    const T = this.ctx.level.turbine;
    if (T && !['drop', 'rally', 'ult', 'item'].includes(this.sel.k) && Math.abs(T.x - x) < 30 && y < T.y + 16 && y > T.y - 84 && !this.ring.some(b => Math.hypot(b.x - x, b.y - y) <= b.r + 4)) {
      if (this.cmd({ c: 'turbine' })) this.trigger('turbine');
      return true;
    }
    if (this.page && this.sel.k === 'none' && Math.hypot(this.page.at[0] - x, this.page.at[1] - y) < 26) { this.takePage(); return true; }
    if (['none', 'hero', 'slot', 'tower', 'act'].includes(this.sel.k) && !this.ring.some(b => Math.hypot(b.x - x, b.y - y) <= b.r + 4)) {
      const act = this.live.tap(this.world, x, y);
      if (act?.ask) { this.sel = this.sel.k === 'act' && this.sel.act.x === act.x ? { k: 'none' } : { k: 'act', act }; audio.play('tap'); return true; }
      if (act) { if (this.cmd(act.cmd)) this.trigger(act.cmd.c); return true; }
    }
    return false;
  }

  /** Nhặt mảnh nhật ký: ghi ngay vào tiến trình rồi cho đọc. */
  private takePage() {
    const p = this.page!, m = this.meta; this.page = undefined; this.pageG.clear();
    m.logs.push(p.level); saveMeta(m); audio.play('card'); glowAt(this.bits, p.at[0], p.at[1], 40, 0.6, C.gold, 1);
    this.overlay.card({ kicker: `NHẬT KÝ · MẢNH ${diary.pages.indexOf(p) + 1}/${diary.pages.length}`, title: p.date, text: p.text, buttons: [{ label: 'Cất vào Sổ tay', onTap: () => this.overlay.close() }], tapAnywhere: true });
  }
  /** Tờ giấy kẹt dưới đất, cứ mấy giây lại loé một cái cho người để ý thấy. */
  private drawPage(dt: number) {
    if (!this.page) return;
    this.pageT += dt; const g = this.pageG.clear(), [x, y] = this.page.at, u = this.pageT % 4;
    g.poly([x - 10, y - 6, x + 6, y - 10, x + 11, y + 5, x - 5, y + 9]).fill({ color: 0x0c0a08, alpha: 0.7 }).poly([x - 10, y - 8, x + 6, y - 12, x + 11, y + 3, x - 5, y + 7]).fill(0xe9dcbc);
    for (const k of [0, 1, 2]) g.moveTo(x - 5 + k * 1.3, y - 5.5 + k * 3.6).lineTo(x + 5 + k * 1.3, y - 8 + k * 3.6); g.stroke({ width: 1, color: 0x7d6c50 });
    if (u < 0.7) { const r = Math.sin(u / 0.7 * Math.PI) * 13; for (const [a, b] of [[r, 1.6], [1.6, r]]) g.poly([x + 7 - a, y - 10, x + 7, y - 10 - b, x + 7 + a, y - 10, x + 7, y - 10 + b]); g.fill({ color: 0xfff0c0, alpha: 0.95 }); }
  }

  private tapWorld(x: number, y: number) {
    const wb = this.waveAt(x, y);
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
    if (this.sel.k === 'ult') {
      const id = this.sel.id;
      this.sel = { k: 'none' };
      if (this.cmd({ c: 'ult', hero: id, x, y })) this.trigger('ult');
      return;
    }
    if (this.sel.k === 'item') {
      const id = this.sel.id;
      this.sel = { k: 'none' };
      if (DATA.items.find(i => i.id === id)!.point) this.cmd({ c: 'item', id, x, y });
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
      const t = towerAt(this.world, slot), lock = this.live.lockAct(this.world, slot), later = this.live.opensAt(this.world, slot);
      if (later) { this.toast(`Khu này mở ở đợt ${later}`); this.sel = { k: 'none' }; }
      else if (lock) this.sel = this.sel.k === 'act' && this.sel.act.x === lock.x ? { k: 'none' } : { k: 'act', act: lock };
      else if (t) this.sel = this.sel.k === 'tower' && this.sel.slot === slot ? { k: 'none' } : { k: 'tower', slot, armed: null };
      else {
        this.sel = this.sel.k === 'slot' && this.sel.slot === slot ? { k: 'none' } : { k: 'slot', slot, armed: null };
        if (this.sel.k === 'slot') { this.drawSelection(); this.trigger('ringOpen'); }
      }
      audio.play('tap');
      return;
    }
    if (this.inRing(x, y)) return; // chạm hụt giữa các nút: giữ vòng, không chọn nhầm con đứng dưới
    const foe = this.foeAt(x, y), had = this.foeId;
    this.foeId = foe === had ? 0 : foe;
    if (foe) { this.sel = { k: 'none' }; audio.play('tap'); return; }
    if (this.sel.k !== 'none' || had) { this.sel = { k: 'none' }; return; }
    // chạm vào chi tiết sống của bản đồ
    if (this.map.tap?.(x, y)) { audio.play('tap', 0.7); return; }
    this.ringFx(x, y, 12, C.armor);
  }

  private tapRing(key: string) {
    const sel = this.sel;
    audio.play('tap');
    if (sel.k === 'act') { if (this.cmd(sel.act.cmd)) { this.sel = { k: 'none' }; this.trigger(sel.act.cmd.c); } return; }
    if (sel.k === 'slot') {
      if (sel.armed === key) {
        this.sel = { k: 'none' };
        this.cmd({ c: 'build', slot: sel.slot, type: key });
      } else {
        if (this.world.gold < buildCost(this.ctx, key)) { this.toast('Không đủ vàng'); return; }
        sel.armed = key;
      }
    } else if (sel.k === 'tower') {
      if (key === 'rally') { this.sel = { k: 'rally', slot: sel.slot }; return; }
      const [act, arg] = key.split('.'), t = towerAt(this.world, sel.slot), slot = sel.slot;
      if (!t) return;
      if (sel.armed === key) {
        // mua kỹ năng xong vẫn để vòng mở, vì thường mua liền mấy bậc
        this.sel = act === 'skill' ? { k: 'tower', slot, armed: null } : { k: 'none' };
        this.cmd(act === 'upgrade' ? { c: 'upgrade', slot } : act === 'form' ? { c: 'upgrade', slot, form: arg } : act === 'skill' ? { c: 'skill', slot, i: +arg } : { c: 'sell', slot });
      } else {
        const cost = act === 'skill' ? skillCost(this.ctx, t, +arg) : act === 'sell' ? 0 : upgradeCost(this.ctx, t);
        // thiếu vàng vẫn cho đọc mô tả dạng và kỹ năng
        if (this.world.gold < cost) { this.toast('Không đủ vàng'); if (act === 'upgrade') return; }
        sel.armed = key;
      }
    }
  }

  // ---------------- vòng lặp ----------------

  update(dtMs: number) {
    const dt = Math.min(dtMs / 1000, 0.1);
    this.clock += dt;
    const tick = this.ctx.dt;
    const blocked = this.paused || this.ended || this.intro || this.overlay.active;
    this.watchFrames(dtMs, !blocked);
    if (perf.on && !blocked) perf.frame(this.world.enemies.length, `${this.mode ? MODES[this.mode].name + ' · ' : ''}${this.ctx.level.name}`, settings.eco);
    this.drawPerf();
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
    this.drawPage(this.paused ? 0 : dt);
    if (this.ctx.bargeWay.length) this.map.setBarge?.(bargePose(this.world, this.ctx));
    this.map.update(this.paused ? 0 : dt); this.live.update(this.world, this.paused ? 0 : dt);
    this.sync(alpha, fdt);
    this.updateFx(fdt, dt);
    this.drawSelection();
    this.drawTip();
    this.updateHud(dt);
    this.overlay.update(dt);
    if (this.resultSpec) this.updateResult(dt);
    const boss = this.world.enemies.some(e => e.boss && e.hp > 0); if (boss !== this.bossOn) { this.bossOn = boss; audio.setBoss(boss); if (boss) { this.say('boss'); this.tell('bossStory'); } }
    audio.setIntensity(this.world.enemies.length / 14);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 30);
      this.root.position.set((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    } else this.root.position.set(0, 0);
    if (!this.overlay.active && !this.paused && !this.ended) this.updateNotices(dt);
    if (!this.overlay.active && !this.paused && !this.ended) { const R = this.radio.root; R.y += (this.radioY() - R.y) * Math.min(1, dt * 14); this.radio.update(dt, this.bannerLife > 0); }
  }

  /** Đo máy đang bật: một dòng nhỏ ở mép dưới, giữa hai cụm nút, đổi mỗi giây. */
  private drawPerf() {
    if (!perf.live) { if (this.perfT) this.perfT.visible = false; return; }
    const s = this.deps.screen;
    if (!this.perfT) { this.perfT = txt('', 9, C.muted); this.ui.addChild(this.perfT); }
    if (this.perfT.text !== perf.live) this.perfT.text = perf.live;
    this.perfT.visible = true; this.perfT.scale.set(s.ui); const st = strips(s, Math.min(2, this.portraits.length), this.ultBtns.length > 0, 3), room = st.right - st.left - 12; if (this.perfT.width > room) this.perfT.scale.set(s.ui * room / this.perfT.width);
    this.perfT.position.set((st.left + st.right) / 2, s.LH - s.safe.b * 0.25 - 8 * s.ui);
  }

  /** Máy yếu thì bớt hạt và độ nét một mức, chạy êm lại thì trả về (xem frame-watch.ts). */
  private watchFrames(ms: number, on: boolean) {
    const go = watcher.feed(ms, on, settings.eco), all = ['thap', 'vua', 'cao'] as const, to = all[all.indexOf(quality.level) + go];
    if (!go || !to) return;
    quality.level = to; if (go > 0) watcher.didRaise();
    const R = this.deps.screen.app.renderer;
    R.resolution = Math.min(window.devicePixelRatio || 1, art1a.quality[quality.level].resolution);
    R.resize(R.screen.width, R.screen.height);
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
        v.art.aim = Math.atan2((e.ty + this.midY(e.target) + 2 - (base.y + spec.aimY)) / spec.aimSquash, e.tx - base.x);
        const m = v.art.fire({ x: (e.tx - base.x) / TOWER_Z, y: (e.ty - base.y) / TOWER_Z }, (this.ctx.towers[t.type].flightSeconds ?? 0.5));
        if (t.type === 'machinegun') {
          const x1 = base.x + m.x * TOWER_Z, y1 = base.y + m.y * TOWER_Z, x2 = e.tx + (Math.random() - 0.5) * 7, y2 = e.ty + this.midY(e.target) + (Math.random() - 0.5) * 7;
          if (this.ctx.level.juice) {
            // viên thứ sáu là đạn nặng: to, bay chậm hơn, kéo khói. Chỉ là hình, sát thương vẫn như cũ.
            const n = this.shotN = this.shotN + 1, heavy = n % 6 === 0;
            this.trail(x1, y1, x2, y2, heavy ? 0.24 : 0.15, heavy);
            glowAt(this.bits, x1, y1, heavy ? 24 : 13, 0.09, 0xffb347, 1);
            casing(this.bits, base.x, y1, base.y + 8, x2 > x1 ? -1 : 1);
            if (heavy) smoke(this.bits, x1, y1, { n: 2, size: 7, light: true });
            this.hitEnemy(e.target, heavy ? 0.24 : 0.15, heavy || Math.random() < 0.5);
          } else {
            this.trail(x1, y1, x2, y2);
            this.hitEnemy(e.target, art1a.states.tracer, Math.random() < 0.6);
          }
          audio.play('mg', 0.8);
        } else if (t.type === 'frozen') audio.play('frost');
        break;
      }
      case 'bomb': {
        const t = this.world.towers.find(t => t.id === e.tower), v = t && this.towerViews.get(t.id);
        if (!t || !v) break;
        const base = this.slotViewPos(t.slot);
        v.art.bomb?.(e.drone, { x: (e.tx - base.x) / TOWER_Z, y: (e.ty - base.y) / TOWER_Z }, e.flight, e.last);
        if (!e.drone) audio.play('drone', 0.7);
        break;
      }
      case 'dronesHome': { this.towerViews.get(e.tower)?.art.home?.(); break; }
      case 'beam': {
        const t = this.world.towers.find(t => t.id === e.tower), v = t && this.towerViews.get(t.id);
        if (!t || !v) break;
        const spec = Art.towerSpec(t.type), base = this.slotViewPos(t.slot);
        // đích ở tầm ngực địch; con vừa gục thì suy từ đầu tia
        const seen = e.rays.map(r => { const f = this.enemyViews.get(r.target); return f ? { x: f.lx, y: f.ly + this.midY(r.target) } : { x: base.x + (r.x - base.x) / r.reach, y: base.y + (r.y - base.y) / r.reach }; });
        v.art.aim = Math.atan2((seen[0].y - (base.y + spec.aimY)) / spec.aimSquash, seen[0].x - base.x);
        const m = v.art.fire(), x1 = base.x + m.x * TOWER_Z, y1 = base.y + m.y * TOWER_Z;
        e.rays.forEach((r, i) => {
          // các tia dồn vào một con thì tách nhau vài điểm ảnh cho đếm được
          const same = e.rays.slice(0, i).filter(o => o.target === r.target).length, off = same ? (same % 2 ? 1 : -1) * Math.ceil(same / 2) * 5 : 0;
          const p = seen[i], d = Math.hypot(p.x - x1, p.y - y1) || 1, k = Math.max(1, Math.min(r.reach, Math.hypot(r.x - base.x, r.y - base.y) / d)), ox = -(p.y - y1) / d * off, oy = (p.x - x1) / d * off;
          this.beams.push({ x1: x1 + ox, y1: y1 + oy, x2: x1 + (p.x - x1) * k + ox, y2: y1 + (p.y - y1) * k + oy, life: 0.32, w: e.rays.length > 1 ? 1.1 : 1.5 });
          if (this.ctx.level.juice) {
            // tia tắt còn vệt nóng mờ dần, tàn sáng rơi dọc đường tia
            const X = x1 + (p.x - x1) * k + ox, Y = y1 + (p.y - y1) * k + oy; this.beams.push({ x1: x1 + ox, y1: y1 + oy, x2: X, y2: Y, life: 0.7, w: 0.5, dim: true });
            embers(this.bits, x1, y1, X, Y); glowAt(this.bits, x1, y1, 26, 0.22, C.laser, 1); smoke(this.bits, p.x, p.y, { n: 2, size: 8, light: true, up: 18 }); this.shout(p.x, p.y - 26, ['XẸT!', 'XÈO!'], C.laser);
          }
          beamHit(this.bits, p.x + ox, p.y + oy); this.hitEnemy(r.target, 0, true);
          for (const id of r.through) { const f = this.enemyViews.get(id); if (f) glowAt(this.bits, f.lx, f.ly + this.midY(id), 18, 0.2, C.laser, 0.8); this.hitEnemy(id, 0, true); }
        });
        audio.play('beam');
        break;
      }
      case 'cone': {
        const t = this.world.towers.find(t => t.id === e.tower), v = t && this.towerViews.get(t.id);
        if (!t || !v) break;
        const spec = Art.towerSpec(t.type), base = this.slotViewPos(t.slot), ty = e.ty + this.midY(e.target);
        v.art.aim = Math.atan2((ty - (base.y + spec.aimY)) / spec.aimSquash, e.tx - base.x);
        const m = v.art.fire(), x = base.x + m.x * TOWER_Z, y = base.y + m.y * TOWER_Z, a = Math.atan2(ty - y, e.tx - x), R = towerStats(this.ctx, t).range;
        for (let i = 0; i < 12; i++) {
          const b = a + (Math.random() - 0.5) * 0.75, sp = R * (1.2 + Math.random() * 0.9);
          this.bits.put('fx', 'quang', x, y, true, { life: 0.5, vx: Math.cos(b) * sp, vy: Math.sin(b) * sp * 0.8, drag: 1.6, from: 0.1, to: 0.42, tint: 0x9fecff, alpha: 0.55 });
        }
        audio.play('frost');
        break;
      }
      case 'aura': {
        const t = this.world.towers.find(t => t.id === e.tower);
        if (t && Math.random() < 0.5) { const s = this.slotViewPos(t.slot); ringBits(this.bits, s.x, s.y, towerStats(this.ctx, t).range, 0.9, C.ice, 0.35); }
        break;
      }
      case 'form': {
        const t = towerAt(this.world, e.slot)!, s = this.slotViewPos(e.slot);
        this.textFx(s.x, s.y - 94, this.ctx.towers[t.type].forms![e.form].name.toUpperCase(), C.gold, 18);
        ringBits(this.bits, s.x, s.y, 80, 0.6, FORM_COLOR[e.form], 1); glowAt(this.bits, s.x, s.y - 26, 60, 0.5, FORM_COLOR[e.form], 1);
        this.bump(3); audio.play('star');
        break;
      }
      case 'skill': {
        const t = towerAt(this.world, e.slot)!, s = this.slotViewPos(e.slot);
        this.textFx(s.x, s.y - 78, `${this.ctx.towers[t.type].forms![t.form].skills[e.i].name} ${t.skills[e.i]}`, C.gold, 14);
        glowAt(this.bits, s.x, s.y - 26, 40, 0.4, FORM_COLOR[t.form], 0.9); audio.play('upgrade');
        break;
      }
      case 'ult': {
        const h = this.world.heroes.find(h => h.id === e.hero)!, U = this.ctx.heroes[h.type].ult!;
        this.banner(U.name.toUpperCase());
        if (e.kind === 'over') for (const t of this.world.towers) { const s = this.slotViewPos(t.slot); ringBits(this.bits, s.x, s.y, 56, 0.6, VOLT, 1); glowAt(this.bits, s.x, s.y - 26, 34, 0.5, VOLT, 0.8); }
        const v = this.heroViews.get(e.hero); if (v && h.respawnAt === 0) { v.art.look?.(e.x - h.x, e.y - h.y); v.art.attack(); ringBits(this.bits, h.x, h.y, 50, 0.5, C.accent, 1); }
        ringBits(this.bits, e.x, e.y, 90, 0.5, e.kind === 'wall' || e.kind === 'zero' ? C.ice : e.kind === 'strike' ? C.laser : e.kind === 'storm' ? VOLT : C.accent, 1);
        if (e.kind === 'zero') { const W = this.ctx.level.world; ringBits(this.bits, h.x, h.y, W.width, 0.9, C.ice, 1); for (const q of this.enemyViews.values()) frostHit(this.bits, q.lx, q.ly - 14); audio.play('shatter'); }
        if (this.ctx.level.juice) {
          if (e.kind === 'zero') { for (const q of [...this.enemyViews.values()].slice(0, 14)) frostBurst(this.bits, q.lx, q.ly - 12, q.ly); this.shout(h.x, h.y - 50, ['RẮC!'], C.ice); }
          if (e.kind === 'storm') { crawl(this.bits, e.x, e.y, 70, VOLT, 9); glowAt(this.bits, e.x, e.y - 40, 90, 0.5, VOLT, 0.8); }
          if (e.kind === 'pack') { shockDust(this.bits, h.x, h.y, 60); this.shout(h.x, h.y - 44, ['GÂU GÂU!'], C.gold); }
          if (e.kind === 'rain') { debris(this.bits, e.x, e.y, 40); this.shout(e.x, e.y - 50, ['XẢ HẾT!'], 0xffa53a); }
          if (e.kind === 'over') for (const t of this.world.towers) { const s = this.slotViewPos(t.slot); crawl(this.bits, s.x, s.y, 30, VOLT, 3); sparks(this.bits, s.x, s.y - 30, 6, 130, 0xd9b8ff); }
        }
        if (this.ctx.level.juice && e.kind === 'wall') { frostBurst(this.bits, e.x, e.y - 14, e.y); debris(this.bits, e.x, e.y, 34); this.shout(e.x, e.y - 46, ['RẦM!'], C.ice); }
        if (this.ctx.level.juice && e.kind === 'strike') { embers(this.bits, e.x, e.y - 220, e.x, e.y); debris(this.bits, e.x, e.y, 46); glowAt(this.bits, e.x, e.y - 8, 70, 0.4, C.laser, 1); this.shout(e.x, e.y - 50, ['XOẸT!'], C.laser); }
        this.bump(3); audio.play(e.kind === 'wall' ? 'bash' : e.kind === 'strike' ? 'beam' : e.kind === 'zero' ? 'frost' : e.kind === 'storm' ? 'zap' : e.kind === 'pack' ? 'bark' : e.kind === 'line' ? 'saber' : e.kind === 'over' ? 'lamp' : 'boom');
        buzz(35);
        break;
      }
      case 'grenade': {
        const v = this.heroViews.get(e.hero); if (!v) break;
        glowAt(this.bits, v.lx, v.ly - 24, 14, 0.15, 0xffb347, 0.9);
        if (this.ctx.level.juice) {
          // lựu đạn của Bảo bay vồng rồi mới nổ trên màn hình (lõi đã tính sát thương)
          this.lobbed = { x: e.x, y: e.y }; this.fly('luudan', v.lx, v.ly - 24, e.x, e.y - 6, 0.28, 46, () => this.boom(e.x, e.y, e.r));
        }
        break;
      }
      case 'stun': ringBits(this.bits, e.x, e.y, e.r * 1.3, 0.4, C.ice, 1); sparks(this.bits, e.x, e.y - 12, 10, 160, 0xbfe8ff); audio.play('jam', 0.6); break;
      case 'item': {
        const def = DATA.items.find(i => i.id === e.id)!, W = this.ctx.level.world;
        if (!this.ctx.level.test) { const n = (this.meta.items[e.id] ?? 0) - 1; if (n > 0) this.meta.items[e.id] = n; else delete this.meta.items[e.id]; saveMeta(this.meta); }
        this.banner(def.name);
        if (e.id === 'bomlanh') { ringBits(this.bits, W.width / 2, W.height / 2, W.width * 0.8, 0.8, C.ice, 1); for (const v of this.enemyViews.values()) frostHit(this.bits, v.lx, v.ly - 14); audio.play('frost'); audio.play('shatter', 0.7); this.bump(3); }
        else if (e.id === 'cuuthuong') { for (const h of this.world.heroes) { ringBits(this.bits, h.x, h.y, 46, 0.6, C.hp, 1); glowAt(this.bits, h.x, h.y - 16, 34, 0.6, C.hp, 0.9); } audio.play('upgrade'); }
        else if (e.id === 'phao') { this.beams.push({ x1: e.x + 40, y1: e.y - 480, x2: e.x, y2: e.y, life: 0.4, w: 4 }); this.bump(3); audio.play('beam'); }
        else if (e.id === 'emp') { ringBits(this.bits, W.width / 2, W.height / 2, W.width * 0.8, 0.6, C.gold, 1); audio.play('jam'); }
        else audio.play('coin');
        break;
      }
      case 'turbine': this.say('turbine'); this.map.spinTurbine?.(); audio.play('turbine'); setTimeout(() => { if (!this.dead) { this.bump(3); audio.play('bash'); } }, 450); break;
      case 'heroJoin': {
        const h = this.world.heroes.find(h => h.id === e.hero)!, name = this.ctx.heroes[h.type].name;
        this.syncPortraits();
        dust(this.bits, h.x, h.y); smoke(this.bits, h.x, h.y - 8, { n: 6, light: true, spread: 14 }); ringBits(this.bits, h.x, h.y, 60, 0.6, C.accent, 0.9);
        this.bump(3); audio.play('land'); this.banner(`${name} nhập trận!`);
        this.tell('join');
        break;
      }
      case 'reapStart': audio.play('reapWarn'); this.trigger('reapStart'); this.say('reap'); break;
      case 'reap': {
        audio.play('reap'); this.bump(3); this.freeze = Math.max(this.freeze, 0.05);
        ringBits(this.bits, e.x, e.y - 6, e.r * 1.6, 0.45, 0xff3420, 1);
        for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28; sparks(this.bits, e.x + Math.cos(a) * e.r * 0.6, e.y + Math.sin(a) * e.r * 0.35, 6, 170, 0xffb070); }
        saltCloud(this.bits, e.x, e.y, e.r * 0.7, 8);
        break;
      }
      case 'jam': {
        const v = this.enemyViews.get(e.id);
        if (v) { sparks(this.bits, v.lx, v.ly - 14, 16, 220, 0xffe0a0); this.textFx(v.lx, v.ly - 84, 'KẸT LƯỠI!', C.gold, 20); }
        audio.play('jam'); this.freeze = Math.max(this.freeze, 0.08); this.bump(3);
        buzz(40); this.say('jam');
        break;
      }
      case 'salt': {
        saltCloud(this.bits, e.x, e.y - 20, e.r, 26); audio.play('salt');
        if (e.towers.length) this.toast('Muối che mắt tháp vài giây');
        for (const id of e.towers) { const t = this.world.towers.find(t => t.id === id); if (t) { const s = this.slotViewPos(t.slot); saltCloud(this.bits, s.x, s.y - 26, 24, 5); } }
        break;
      }
      case 'heroShot': {
        const v = this.heroViews.get(e.hero);
        if (!v) break;
        const h = this.world.heroes.find(h => h.id === e.hero)!;
        const my = this.midY(e.target);
        v.art.look?.(e.tx - h.x, e.ty + my + 12 - h.y);
        v.art.attack();
        const imp = Art.unit('hero.' + h.type).attack?.impact ?? 0;
        setTimeout(() => {
          if (this.dead || !this.heroViews.get(e.hero)) return;
          const mz = v.art.muzzle?.() ?? { x: 14, y: -18 }, x1 = v.lx + mz.x * UNIT_Z, y1 = v.ly + mz.y * UNIT_Z, y2 = e.ty + my;
          if (h.type === 'bao') { this.trail(x1, y1, e.tx + (Math.random() - 0.5) * 8, y2 + (Math.random() - 0.5) * 8, this.ctx.level.juice ? 0.14 : undefined); if (this.ctx.level.juice && Math.random() < 0.6) casing(this.bits, x1, y1, v.ly, e.tx > x1 ? -1 : 1); glowAt(this.bits, x1, y1, 12, 0.08, 0xff9a3c, 0.9); return; }
          if (h.type === 'loi' || h.type === 'chap') { this.zap([{ x: x1, y: y1 }, { x: e.tx, y: y2 }], 0.16, 0.8); if (this.ctx.level.juice) { glowAt(this.bits, x1, y1, 16, 0.12, VOLT, 1); glowAt(this.bits, e.tx, y2, 18, 0.16, VOLT, 0.9); crawl(this.bits, e.tx, e.ty, 20, VOLT, 2); } return; }
          if (h.type === 'han' && this.ctx.level.juice) { glowAt(this.bits, x1, y1, 16, 0.12, C.ice, 1); this.fly('bang', x1, y1, e.tx, y2, 0.2, 10, () => { frostHit(this.bits, e.tx, y2); glowAt(this.bits, e.tx, y2, 16, 0.16, C.ice, 0.8); }); return; }
          if (h.type === 'han') { this.bits.put('fx2', 'manhbang', x1, y1, false, { life: 0.12, vx: (e.tx - x1) / 0.12, vy: (y2 - y1) / 0.12, rot: Math.atan2(y2 - y1, e.tx - x1), from: 0.5, to: 0.5, pow: 0.1 }); glowAt(this.bits, x1, y1, 12, 0.1, C.ice, 0.9); setTimeout(() => { if (!this.dead) frostHit(this.bits, e.tx, y2); }, 110); return; }
          if (this.ctx.level.juice) {
            // phát bắn tỉa của Vy: viên sáng xanh lao đi, trúng thì toé
            this.fly('luc', x1, y1, e.tx, y2, 0.13, 0, () => { beamHit(this.bits, e.tx, y2, 0.8); glowAt(this.bits, e.tx, y2, 18, 0.16, C.laser, 0.9); });
            glowAt(this.bits, x1, y1, 20, 0.14, C.laser, 1); this.bits.put('fx3', 'chop', x1, y1, true, { life: 0.1, rot: Math.atan2(y2 - y1, e.tx - x1), from: 0.2, to: 0.3 });
            return;
          }
          this.beams.push({ x1, y1, x2: e.tx, y2, life: 0.13 });
          glowAt(this.bits, x1, y1, 14, 0.12, C.laser, 0.9); glowAt(this.bits, e.tx, y2, 16, 0.16, C.laser, 0.9);
          sparks(this.bits, e.tx, y2, 5, 110, 0xa8ffe4);
        }, imp * 1000);
        this.hitEnemy(e.target, imp, true);
        audio.play(h.type === 'bao' ? 'mg' : h.type === 'loi' || h.type === 'chap' ? 'zap' : h.type === 'han' ? 'frost' : 'laser', h.type === 'bao' || h.type === 'loi' || h.type === 'chap' ? 0.6 : 1);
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
          if (f) {
            glowAt(this.bits, f.lx, f.ly - 12, 18, 0.14, C.ice, 0.9); sparks(this.bits, f.lx, f.ly - 12, 7, 130, 0xbfeeff);
            if (this.ctx.level.juice) { const w = this.heroViews.get(e.hero); if (w) sweep(this.bits, w.lx, w.ly - 14, Math.atan2(f.ly - w.ly, f.lx - w.lx), h.type === 'quang' ? 0x6dffcf : h.type === 'ven' ? 0xffc070 : C.ice, h.type === 'ven' ? 16 : 24); if (h.type === 'quang') embers(this.bits, w!.lx, w!.ly - 14, f.lx, f.ly - 12); this.shout(f.lx, f.ly - 34, h.type === 'quang' ? ['XOẸT!', 'PHẬP!'] : h.type === 'ven' ? ['GRỪ!', 'PHẬP!'] : ['CHOANG!', 'BỐP!', 'RẦM!'], h.type === 'quang' ? 0x6dffcf : h.type === 'ven' ? C.gold : C.ice); }
          }
        }, imp * 1000);
        break;
      }
      case 'explode': {
        if (this.lobbed && this.lobbed.x === e.x && this.lobbed.y === e.y) { this.lobbed = undefined; break; }
        this.boom(e.x, e.y, e.r);
        break;
      }
      case 'reaction': {
        const say = this.clock - (this.saidAt[e.kind] ?? -9) > 0.7; if (say) this.saidAt[e.kind] = this.clock;
        if (e.kind === 'conduct') {
          if (e.pts?.length) for (const q of e.pts) this.zap([{ x: e.x, y: e.y - 14 }, { x: q.x, y: q.y - 14 }], 0.4, 1.2);
          ringBits(this.bits, e.x, e.y, 46, 0.4, C.ice, 1); sparks(this.bits, e.x, e.y - 14, 12, 190, 0xbfe8ff); if (say) this.textFx(e.x, e.y - 44, 'DẪN SÉT!', VOLT, 18); audio.play('zap');
        } else if (e.kind === 'overload') {
          glowAt(this.bits, e.x, e.y - 14, e.r * 1.1, 0.3, VOLT, 1); this.bits.put('fx4', 'bung', e.x, e.y - 14, true, { life: 0.4, from: e.r / 80, to: e.r / 45 }); ringBits(this.bits, e.x, e.y, e.r * 1.5, 0.45, VOLT, 1); sparks(this.bits, e.x, e.y - 14, 18, 240, 0xd9b8ff);
          if (say) this.textFx(e.x, e.y - 48, 'QUÁ TẢI!', VOLT, 19); this.freeze = Math.max(this.freeze, 0.05); this.bump(3); audio.play('overload');
        }
        else if (e.kind === 'crack') { crackArmor(this.bits, e.x, e.y - 14); if (say) this.textFx(e.x, e.y - 44, 'NỨT GIÁP!', C.laser, 18); audio.play('shatter', 0.7); }
        else {
          shatter(this.bits, e.x, e.y, e.r); if (say) this.textFx(e.x, e.y - 40, 'VỠ VỤN!', C.ice, 18);
          this.freeze = Math.max(this.freeze, 0.05); this.bump(3); audio.play('shatter');
        }
        this.trigger('reaction');
        const seen = 'reaction.' + e.kind, kind = e.kind;
        if (!this.meta.seen.includes(seen)) {
          this.markSeen(seen);
          setTimeout(() => { Art.need(cardFiles([seen])).then(() => { if (!this.dead) this.notice(null, () => this.reactionCard(kind)); }, () => {}); }, 500);
        }
        break;
      }
      case 'die': {
        const ev = this.enemyViews.get(e.id);
        const b = BREAK['enemy.' + e.type] ?? BREAK['enemy.bogi'], x = ev ? ev.lx : e.x, y = ev ? ev.ly : e.y;
        robotBreak(this.bits, x, y, ev?.art.flipX ?? 1, true, b.sheet, b.size * UNIT_Z, (b.lift ?? 0) * UNIT_Z, b.pre, b.bio, this.ctx.level.juice ? 2.6 : 1);
        if (this.ctx.level.juice && !b.bio) this.shout(x, y - 40, ['ĐOÀNG!', 'BÙM!', 'RỤNG!'], 0xffa53a);
        if (!b.bio) this.burnMark(x, y, Math.min(1.1, 0.42 * b.size));
        if (ev) { ev.art.root.destroy({ children: true }); ev.hp.g.destroy(); this.enemyViews.delete(e.id); }
        this.textFx(e.x, e.y - 26, `+${e.gold}`, C.gold, 13);
        if (e.type === 'xeui') this.bump(3);
        if (this.ctx.enemies[e.type].boss) {
          // boss nổ dây chuyền rồi mới im
          this.freeze = 0.12; this.bump(3); this.banner(`${this.ctx.enemies[e.type].name} đã dừng`);
          for (let i = 0; i < 6; i++) setTimeout(() => { if (this.dead) return; bombBlast(this.bits, x + (Math.random() - 0.5) * 80, y - Math.random() * 40, 40); audio.play('boom', 0.7); this.bump(3); }, i * 170);
        }
        audio.play(b.bio ? 'splat' : 'robotDie');
        if (e.type === 'xeui') this.freeze = Math.max(this.freeze, 0.04);
        break;
      }
      case 'leak': this.bump(3); this.livesT.scale.set(1.6); audio.play('leak'); buzz(30); break;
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
        if ((towerAt(this.world, e.slot)?.level ?? 0) < 4) this.textFx(s.x, s.y - 78, 'Nâng cấp', C.gold, 14);
        audio.play('upgrade');
        this.trigger('upgrade');
        break;
      }
      case 'waveStart': {
        this.banner(`Đợt ${e.wave}`);
        if (e.bonus > 0) { this.toast(`Gọi sớm: +${e.bonus} vàng`); audio.play('coin'); }
        audio.play('wave');
        this.keep();
        this.checkNewEnemies(e.wave - 1); this.sayWave(e.wave);
        break;
      }
      case 'bargeWarn': {
        this.toast('Xà lan sẽ đổi chỗ khi đợt sau bắt đầu');
        if (!this.meta.seen.includes('barge')) { this.markSeen('barge'); this.notice(null, () => this.simpleCard('barge')); }
        this.say('barge'); break;
      }
      case 'barge': audio.play('barge'); this.banner('Xà lan đổi chỗ'); this.say('bargeGo'); break;
      case 'drop': {
        audio.play('drop');
        ringBits(this.bits, e.x, e.y, 46, 0.6, C.accent, 0.8);
        break;
      }
      case 'soldierDie': sparks(this.bits, e.x, e.y - 10, 6, 90, 0xffd9a0); smoke(this.bits, e.x, e.y - 6, { n: 2, light: true }); break;
      case 'heroDie': {
        const h = this.world.heroes.find(h => h.id === e.hero);
        if (h) this.toast(`${this.ctx.heroes[h.type].name} gục, ${this.ctx.heroes[h.type].respawnSeconds - this.ctx.mods.heroRespawn} giây sau đứng dậy tại chỗ`);
        if (this.sel.k === 'hero' && this.sel.id === e.hero) this.sel = { k: 'none' };
        break;
      }
      case 'ray': {
        const t = this.world.towers.find(t => t.id === e.tower), v = t && this.towerViews.get(t.id); if (!t || !v) break;
        if (!this.rays.has(e.tower)) v.art.fire();
        this.rays.set(e.tower, { target: e.target, heat: e.heat, life: 0.16 }); audio.play('hum', 0.4 + e.heat * 0.6);
        if (this.ctx.level.juice && Math.random() < 0.2 + e.heat * 0.5) { // càng nung lâu càng toé kim loại chảy
          const f = this.enemyViews.get(e.target); if (f) { const y = f.ly + this.midY(e.target); sparks(this.bits, f.lx, y, 1 + Math.round(e.heat * 3), 90 + e.heat * 90, e.heat > 0.6 ? 0xffb060 : 0x9dffe0); if (e.heat > 0.6) { smoke(this.bits, f.lx, y, { n: 1, size: 7, up: 20 }); this.shout(f.lx, y - 24, ['XÈO!', 'CHẢY RỒI!'], 0xffa53a); } }
        }
        break;
      }
      case 'wave': {
        const t = this.world.towers.find(t => t.id === e.tower), v = t && this.towerViews.get(t.id); if (!t || !v) break;
        const s = this.slotViewPos(t.slot); if (!e.again) v.art.fire();
        this.bits.put('fx4', 'vong', s.x, s.y + 4, true, { life: 0.42, from: e.r / 340, to: e.r / 75, ky: 1.7, alpha: e.again ? 0.6 : 0.95 }); ringBits(this.bits, s.x, s.y + 2, e.r * 1.9, 0.4, VOLT, 0.8);
        audio.play('wave2', e.again ? 0.6 : 1); if (t.form === 'a') this.bump(1);
        if (this.ctx.level.juice) { shockDust(this.bits, s.x, s.y + 4, e.r); if (!e.again) { glowAt(this.bits, s.x, s.y - 6, 40, 0.22, VOLT, 1); this.shout(s.x, s.y - 74, ['UỲNH!', 'RẦM!'], VOLT); } }
        break;
      }
      case 'chain': {
        const t = this.world.towers.find(t => t.id === e.tower), v = t && this.towerViews.get(t.id); if (!t || !v) break;
        const m = v.art.fire(), s = this.slotViewPos(t.slot), pts = e.pts.map((p, i) => i ? { x: p.x, y: p.y + this.liftAt(p) } : { x: s.x + m.x * TOWER_Z, y: s.y + m.y * TOWER_Z });
        this.zap(pts, 0.26, 1); for (const p of pts.slice(1)) { glowAt(this.bits, p.x, p.y, 18, 0.18, VOLT, 0.9); sparks(this.bits, p.x, p.y, 3, 110, 0xd9b8ff); }
        if (this.ctx.level.juice) { // con đầu tiên hứng luồng lớn, các con sau có tia bò dưới chân
          e.pts.slice(1).forEach((p, i) => crawl(this.bits, p.x, p.y, i ? 20 : 34, VOLT, i ? 2 : 5));
          if (pts[1]) { this.zap([pts[0], pts[1]], 0.14, 2); glowAt(this.bits, pts[0].x, pts[0].y, 26, 0.16, VOLT, 1); this.shout(pts[1].x, pts[1].y - 26, ['XẸT!', 'RẸT!', 'ĐÙNG!'], VOLT); }
        }
        audio.play('zap', 0.9);
        break;
      }
      case 'bolt': { const y = e.y + this.liftAt(e); this.zap([{ x: e.x + 26, y: e.y - 420 }, { x: e.x, y }], 0.3, 2); glowAt(this.bits, e.x, y, 40, 0.25, VOLT, 1); ringBits(this.bits, e.x, e.y, Math.max(40, e.r * 1.6), 0.35, VOLT, 1); this.burnMark(e.x, e.y, 0.35); if (this.ctx.level.juice) { this.zap([{ x: e.x - 18, y: e.y - 420 }, { x: e.x, y }], 0.18, 1); crawl(this.bits, e.x, e.y, 52, VOLT, 7); debris(this.bits, e.x, e.y, 26); this.shout(e.x, e.y - 40, ['ĐÙNG!', 'ẦM!'], VOLT); } this.bump(1); audio.play('bolt'); break; }
      case 'snow': { if (this.ctx.level.juice) { frostBurst(this.bits, e.x, e.y - 10, e.y); this.shout(e.x, e.y - 36, ['BỤP!', 'LẠNH!'], C.ice); } const v = this.heroViews.get(e.hero); if (v) v.art.attack(); ringBits(this.bits, e.x, e.y, e.r * 1.6, 0.5, C.ice, 1); frostHit(this.bits, e.x, e.y - 8); for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, q = e.r * Math.random(); this.bits.put('fx', 'khoi', e.x + Math.cos(a) * q, e.y + Math.sin(a) * q * 0.6, false, { life: 0.9, vy: -12, from: 0.4, to: 1, alpha: 0.4, tint: 0xd8f2ff }); } audio.play('shatter', 0.5); break; }
      case 'mend': for (const h of this.world.heroes) if (h.respawnAt === 0 && Math.hypot(h.x - e.x, h.y - e.y) <= e.r) glowAt(this.bits, h.x, h.y - 16, 24, 0.5, C.hp, 0.7); ringBits(this.bits, e.x, e.y, e.r * 1.4, 0.6, C.hp, 0.45); break;
      case 'pounce': { if (this.ctx.level.juice) { sweep(this.bits, e.x, e.y - 10, Math.random() * 6.28, 0xffc070, 16); sparks(this.bits, e.x, e.y - 10, 8, 150); this.shout(e.x, e.y - 34, ['PHẬP!', 'GRỪ!'], C.gold); } const v = this.heroViews.get(e.hero); if (v) { v.art.look?.(e.x - v.lx, e.y - v.ly); v.art.attack(); } dust(this.bits, e.x, e.y); audio.play('bash'); break; }
      case 'bark': if (this.ctx.level.juice) { setTimeout(() => { if (!this.dead) ringBits(this.bits, e.x, e.y, e.r * 1.6, 0.35, C.gold, 0.6); }, 90); this.shout(e.x, e.y - 34, ['GÂU!', 'GÂU GÂU!'], C.gold); } ringBits(this.bits, e.x, e.y, e.r * 1.6, 0.35, C.gold, 0.9); audio.play('bark'); break;
      case 'burst': ringBits(this.bits, e.x, e.y, e.r * 1.6, 0.45, SPORE, 1); robotBreak(this.bits, e.x, e.y, 1, false, 'dich_nam', 1.8, 0, 'namno', true); this.bump(3); audio.play('boom', 0.7); break;
      case 'leap': { const v = this.enemyViews.get(e.id); (v?.art as { leap?: () => void } | undefined)?.leap?.(); if (v) dust(this.bits, v.lx, v.ly); audio.play('drone', 0.5); break; }
      case 'ward': ringBits(this.bits, e.x, e.y, e.r * 1.6, 0.6, SHIELD, 0.9); audio.play('ward'); break;
      case 'spore': { const s = this.slotViewPos(e.slot); robotBreak(this.bits, s.x, s.y, 1, false, 'dich_nam', 1, 0, 'baotu', true); audio.play('splat'); this.trigger('spore'); this.firstCard('spore'); this.say('spore'); break; }
      case 'clean': { const s = this.slotViewPos(e.slot); robotBreak(this.bits, s.x, s.y, 1, false, 'dich_nam', 1.2, 0, 'baotu', true); audio.play('coin'); break; }
      case 'unlock': { const s = this.slotViewPos(e.slot); dust(this.bits, s.x, s.y); sparks(this.bits, s.x, s.y - 6, 14, 170); ringBits(this.bits, s.x, s.y, 70, 0.5, C.gold, 1); this.textFx(s.x, s.y - 30, 'Đã mở ô', C.gold, 15); audio.play('upgrade'); break; }
      case 'husk': { const v = this.enemyViews.get(e.id); if (v) { this.textFx(v.lx, v.ly - 104, e.open ? 'RA KIỆU! BẮN!' : 'RỤT VÀO KIỆU', e.open ? C.gold : C.muted, e.open ? 20 : 15); smoke(this.bits, v.lx, v.ly - 20, { n: 8, size: 18, spread: 30 }); } if (e.open) { this.trigger('husk'); this.say('husk'); } this.bump(3); audio.play(e.open ? 'jam' : 'bash'); break; }
      case 'slam': bombBlast(this.bits, e.x, e.y, e.r * 0.7); dust(this.bits, e.x, e.y); ringBits(this.bits, e.x, e.y, e.r * 1.6, 0.5, 0xff8c32, 1); this.bump(3); audio.play('reap'); break;
      case 'route': {
        if (e.by === 'sand') { this.live.gust(1, 0xe0ab6a); this.banner('Cát lấp lối cũ'); audio.play('wind'); }
        else { this.live.swing(); this.banner(e.by === 'boss' ? 'Lươn ném đá, lối đổi!' : 'Cẩu đổi lối'); this.bump(3); audio.play('barge'); setTimeout(() => { if (!this.dead) audio.play('land'); }, 350); if (e.by === 'crane') this.say('crane'); }
        break;
      }
      case 'routeWarn': this.toast(`Đợt sau cát lấp lối ${this.live.roadName(1 - e.route)}, địch đi lối ${this.live.roadName(e.route)}`); this.firstCard('sand'); this.say('sand'); break;
      case 'gate': { const p = this.ctx.level.gates!.at[e.path]; dust(this.bits, p.x, p.y); sparks(this.bits, p.x, p.y - 10, 14, 180); this.banner(`Đóng cổng ${['trên', 'giữa', 'dưới'][e.path]}`); this.bump(3); audio.play('land'); this.say('gate'); break; }
      case 'lamp': { const l = this.ctx.level.lamps![e.i]; ringBits(this.bits, l.x, l.y, l.r * 1.7, 0.8, 0xffc070, 1); glowAt(this.bits, l.x, l.y - 30, 60, 0.6); this.textFx(l.x, l.y - 70, 'Có điện!', C.gold, 17); audio.play('lamp'); this.say('lamp'); break; }
      case 'wind': this.live.gust(e.dir, 0xe6dcc4, 30); this.banner(e.dir > 0 ? 'Gió xuôi: địch bay nhanh hơn' : 'Gió ngược: địch bay chậm lại'); audio.play('wind'); if (this.world.wave.started > 1) this.say('wind'); break;
      case 'whirl': { if (this.ctx.level.juice) { for (let i = 0; i < 3; i++) sweep(this.bits, e.x, e.y - 10, i * 2.1, 0x6dffcf, e.r * 0.7); shockDust(this.bits, e.x, e.y, e.r * 0.8); this.shout(e.x, e.y - 40, ['XOẸT!', 'VÙT!'], 0x6dffcf); } const v = this.heroViews.get(e.hero); if (v) v.art.attack(); ringBits(this.bits, e.x, e.y - 8, e.r * 1.7, 0.3, 0x6dffcf, 1); ringBits(this.bits, e.x, e.y - 8, e.r * 1.2, 0.22, 0xffffff, 0.8); audio.play('saber', 0.7); break; }
      case 'slash': {
        const v = this.heroViews.get(e.hero); if (v) { v.art.look?.(e.tx - e.x, e.ty - e.y); v.art.attack(); }
        const up = 14; this.beams.push({ x1: e.x, y1: e.y - up, x2: e.tx, y2: e.ty - up, life: e.big ? 0.45 : 0.2, w: e.big ? 5 : 2 });
        for (let i = 0, n = e.big ? 16 : 6; i <= n; i++) { const u = i / n, x = e.x + (e.tx - e.x) * u, y = e.y + (e.ty - e.y) * u; glowAt(this.bits, x, y - up, e.big ? 30 : 14, 0.25 + u * 0.15, 0x6dffcf, 0.8); if (e.big) sparks(this.bits, x, y - up, 3, 160, 0xa8ffe4); }
        if (this.ctx.level.juice) { embers(this.bits, e.x, e.y - up, e.tx, e.ty - up); if (e.big) { debris(this.bits, e.tx, e.ty, 34); this.shout(e.tx, e.ty - 46, ['XOẸT!'], 0x6dffcf); } }
        if (e.big) { this.bump(3); this.freeze = Math.max(this.freeze, 0.05); } audio.play('saber', e.big ? 1 : 0.6); break;
      }
      case 'mini': dust(this.bits, e.x, e.y); ringBits(this.bits, e.x, e.y, 44, 0.4, VOLT, 0.9); audio.play('build', 0.6); break;
      case 'miniShot': this.zap([{ x: e.x, y: e.y - 26 }, { x: e.tx, y: e.ty + this.liftAt({ x: e.tx, y: e.ty }) }], 0.14, 0.7); audio.play('zap', 0.35); break;
      case 'fix': { const s = this.slotViewPos(e.slot); sparks(this.bits, s.x, s.y - 20, 14, 130, 0xffe0a0); glowAt(this.bits, s.x, s.y - 24, 34, 0.5, 0xffd27a, 0.9); this.textFx(s.x, s.y - 70, 'Sửa xong', C.gold, 14); audio.play('upgrade', 0.7); break; }
      case 'hack': ringBits(this.bits, e.x, e.y - 12, 44, 0.5, VOLT, 1); sparks(this.bits, e.x, e.y - 16, 10, 120, 0xd9b8ff); this.textFx(e.x, e.y - 46, 'HACK!', VOLT, 17); audio.play('jam', 0.7); break;
      case 'blackout': { const v = this.enemyViews.get(e.id), s = this.slotViewPos(e.slot); if (v) this.zap([{ x: v.lx, y: this.midY(e.id) + v.ly }, { x: s.x, y: s.y - 30 }], 0.4, 1.4); glowAt(this.bits, s.x, s.y - 26, 44, 0.4, C.red, 0.9); this.textFx(s.x, s.y - 74, 'MẤT ĐIỆN', C.red, 15); audio.play('jam'); this.hint1('blackout', 'Tháp mất điện vài giây. Hạ xe phá sóng, hoặc để Chập đứng gần sửa ngay'); break; }
      case 'jamWarn': { const v = this.enemyViews.get(e.id); if (v) this.textFx(v.lx, v.ly - 78, 'SẮP TẮT THÁP', C.red, 15); audio.play('ward'); break; }
      case 'jamFail': { const v = this.enemyViews.get(e.id); if (v) this.textFx(v.lx, v.ly - 78, 'HỎNG NHỊP', C.gold, 15); break; }
      case 'adapt': { const v = this.enemyViews.get(e.id), [c, name] = RESIST[e.group]; if (v) { this.textFx(v.lx, v.ly - 84, `KHÁNG ${name}`, c, 15); ringBits(this.bits, v.lx, v.ly, 60, 0.5, c, 0.9); } audio.play('ward'); break; }
      case 'gun': { const v = this.enemyViews.get(e.id); if (v) v.art.attack(); const y = e.y + (Art.unit('enemy.' + (this.world.enemies.find(q => q.id === e.id)?.type ?? 'xetangco')).center ?? -20); glowAt(this.bits, e.x, y, 26, 0.14, 0xffb347, 1); this.trail(e.x, y, e.tx, e.ty - 8); setTimeout(() => { if (!this.dead) bombBlast(this.bits, e.tx, e.ty, e.r * 0.8); }, 90); audio.play('boom', 0.7); this.bump(2); break; }
      case 'morph': { const v = this.enemyViews.get(e.id); if (v) { this.textFx(v.lx, v.ly - 60, 'LỘT GIÁP', C.gold, 15); crackArmor(this.bits, v.lx, v.ly - 18); } audio.play('shatter', 0.7); break; }
      case 'phase': {
        const v = this.enemyViews.get(e.id), P = this.ctx.enemies.tongquan.phases![e.phase];
        this.banner(P.name.toUpperCase()); this.bump(3); this.freeze = Math.max(this.freeze, 0.12); audio.play('reapWarn'); audio.play('boom');
        if (v) { ringBits(this.bits, v.lx, v.ly - 40, 200, 0.8, e.phase > 1 ? SPORE : 0xff3420, 1); smoke(this.bits, v.lx, v.ly - 50, { n: 12, size: 20, spread: 40 }); sparks(this.bits, v.lx, v.ly - 50, 30, 240); }
        this.tell('phases', e.phase - 1);
        if (e.phase > 1 && !this.world.aid.length) this.say('aid:0', true);
        break;
      }
      case 'aid': {
        this.banner(`VIỆN BINH: ${['', 'Đồng Bằng Muối', 'Cao Nguyên Nấm', 'Duyên Hải Cát', 'Phương Bắc'][e.chapter].toUpperCase()}`); this.toast(['', 'bà con ra chặn boss', 'cứu thương, tuyệt chiêu sẵn sàng', 'pháo bờ biển nã thẳng', 'bom lạnh phủ sân'][e.chapter]); this.bump(3); this.say(`aid:${e.chapter}`, true);
        if (e.chapter === 1) { ringBits(this.bits, e.x, e.y, 80, 0.7, C.accent, 1); audio.play('land'); }
        else if (e.chapter === 2) { for (const h of this.world.heroes) glowAt(this.bits, h.x, h.y - 16, 44, 0.8, C.hp, 1); audio.play('upgrade'); }
        else if (e.chapter === 3) { this.beams.push({ x1: e.x + 260, y1: e.y - 460, x2: e.x, y2: e.y - 20, life: 0.4, w: 5 }); bombBlast(this.bits, e.x, e.y - 20, 80); this.burnMark(e.x, e.y, 0.8); audio.play('boom'); }
        else { ringBits(this.bits, e.x, e.y, 700, 0.9, C.ice, 1); for (const v of this.enemyViews.values()) frostHit(this.bits, v.lx, v.ly - 14); audio.play('frost'); audio.play('shatter', 0.7); }
        break;
      }
      case 'stageWarn': { const S = this.ctx.level.stages![e.i]; this.toast(`Đợt sau: ${S.name.toLowerCase()}. Chuẩn bị thêm một lối`); break; }
      case 'stage': { const S = this.ctx.level.stages![e.i]; this.banner(S.name); this.toast(S.text); this.bump(3); audio.play('shatter'); audio.play('land'); this.firstCard('stage'); this.say(`stage:${e.i}`); break; }
      case 'railWarn': this.toast('Tàu sắp chạy qua! Rút người khỏi đường ray'); audio.play('bell'); this.firstCard('rail'); this.say('train'); break;
      case 'rail': this.live.train(); audio.play('train'); this.bump(3); break;
      case 'rainWarn': this.toast(e.on ? 'Đợt sau có mưa axit: sét nhảy xa hơn, laser yếu tầm' : 'Đợt sau tạnh mưa'); this.firstCard('rain'); break;
      case 'rain': this.banner(e.on ? 'MƯA AXIT' : 'TẠNH MƯA'); if (e.on) audio.play('wind'); this.say(e.on ? 'rain:on' : 'rain:off'); break;
      case 'sneak': { const v = this.enemyViews.get(e.id); if (v && this.clock - this.sneakAt > 2) { this.sneakAt = this.clock; this.textFx(v.lx, v.ly - 40, 'LẺN VÀO HẺM', 0xff7a4a, 14); } this.firstCard('alley'); this.say('alley'); break; }
      case 'end': this.finish(e.result); break;
    }
  }

  private sneakAt = -9;

  // ---------------- lời thoại ----------------

  private get tale(): Tale { return this.mode ? {} : (story.levels as unknown as Record<string, Tale>)[this.ctx.level.id] ?? {}; }
  private taleKey(k: string) { return `st.${this.ctx.level.id}.${k}`; }
  private heard(k: string) { return this.meta.seen.includes(this.taleKey(k)); }
  private told(k: string) { this.markSeen(this.taleKey(k)); }
  /** Thoại dừng trận, chỉ có lần đầu; đã xem rồi thì trả về rỗng. */
  private once(k: 'before' | 'after'): Line[] { return this.heard(k) ? [] : this.tale[k] ?? []; }
  /** Lời của hero mới tới và của boss: đọc qua bộ đàm, trận vẫn chạy, một lần duy nhất. */
  private tell(k: 'join' | 'phases' | 'bossStory', i = 0) {
    const lines = k === 'phases' ? this.tale.phases?.[i] : this.tale[k], id = k === 'phases' ? `${k}:${i}` : k;
    if (!lines || this.heard(id)) return;
    this.told(id); this.radio.say(lines, true);
  }
  /** Lời bộ đàm theo mốc, trận vẫn chạy. again: mỗi lần chơi đều nói lại. */
  private say(k: string, again = false) {
    const lines = this.tale.radio?.[k];
    if (!lines || !again && this.heard(k)) return;
    if (!again) this.told(k);
    this.radio.say(lines);
  }
  /** Đã xem thoại mở màn từ lần chơi trước. */
  private replay = false;
  private sayWave(n: number) {
    // đợt đầu của lần chơi lại: một câu nhắc thay cho lời cũ
    if (n === 1 && this.replay && (this.heard('wave:1') || !this.tale.radio?.['wave:1'])) this.radio.say(this.tale.replay ?? []);
    else this.say(`wave:${n}`);
    if (n > 1 && this.world.towers.some(t => t.type === 'barrack')) this.say('barrack');
  }

  /** Nhắc một lần bằng dòng chữ nhỏ. */
  private hint1(id: string, msg: string) { if (this.meta.seen.includes('h.' + id)) return; this.markSeen('h.' + id); this.toast(msg); }
  /** Thẻ giải thích một lần cho cơ chế mới gặp. */
  private firstCard(id: string) { if (this.meta.seen.includes(id)) return; this.markSeen(id); const file = cardFiles([id]); setTimeout(() => { Art.need(file).then(() => { if (!this.dead) this.notice(null, () => this.simpleCard(id)); }, () => {}); }, 700); }
  /** Địch bay ở điểm này thì nâng điểm trúng lên ngang thân nó. */
  private liftAt(p: { x: number; y: number }) { const e = this.world.enemies.find(e => Math.hypot(e.x - p.x, e.y - p.y) < 3); return e ? this.midY(e.id) : -12; }
  /** Tia sét gãy khúc đi qua các điểm. */
  private zap(at: { x: number; y: number }[], life: number, w: number) {
    const pts = [at[0]];
    for (let i = 1; i < at.length; i++) { const a = at[i - 1], b = at[i], d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(2, Math.round(d / 15)); for (let j = 1; j <= n; j++) { const u = j / n, q = j < n ? (Math.random() - 0.5) * 13 : 0; pts.push({ x: a.x + (b.x - a.x) * u - (b.y - a.y) / (d || 1) * q, y: a.y + (b.y - a.y) * u + (b.x - a.x) / (d || 1) * q }); } }
    this.zaps.push({ pts, life, w });
  }

  /** Nháy địch trúng đòn sau đúng thời điểm trúng của hoạt hình. */
  private hitEnemy(id: number, delay: number, flash: boolean) {
    const v = this.enemyViews.get(id);
    if (!v || !flash) return;
    if (delay <= 0.01) v.art.hit();
    else setTimeout(() => { if (!this.dead) this.enemyViews.get(id)?.art.hit(); }, delay * 1000);
  }

  /** Có điều mới (địch, phản ứng, cơ chế): một nút nhỏ cạnh nút tốc độ, trận vẫn chạy; chạm thì mới mở thẻ, để yên thì tự tắt. */
  private notice(enemy: string | null, open: () => void) {
    if (this.notices.length > 1) this.dropNotice(this.notices[0]);
    const s = this.deps.screen, c = new Container(), g = new Graphics().poly(cut(40, 40, 8)).fill({ color: 0x1c1b1e, alpha: 0.92 }).stroke({ width: 2, color: enemy ? C.red : C.accent });
    c.addChild(g);
    if (enemy) c.addChild(foeFace('enemy.' + enemy, 38, C.red));
    const mark = new Graphics().circle(15, -15, 8).fill(C.gold), t = plain('!', 12, 0x1d140a, { fontWeight: '700' }); t.position.set(15, -15);
    if (enemy) c.addChild(mark, t); else { t.style.fill = C.gold; t.style.fontSize = 24; t.position.set(0, 0); c.addChild(t); }
    this.hudTR.addChild(c);
    const n: Notice = { c, life: 14, btn: { view: c, hit: () => hitRect(s, c, 50, 56, s.ui * HUD_Z), onTap: () => { this.dropNotice(n); audio.play('tap'); open(); } } };
    this.notices.push(n); this.uiBtns.push(n.btn); this.placeNotices();
    this.hint1('notice', 'Có điều mới: chạm nút ở góc phải để xem');
  }
  private dropNotice(n: Notice) {
    this.notices = this.notices.filter(o => o !== n); this.uiBtns = this.uiBtns.filter(b => b !== n.btn);
    n.c.destroy({ children: true }); this.placeNotices();
  }
  private placeNotices() { this.notices.forEach((n, i) => n.c.position.set(-128 - i * 50, 23)); this.refreshTip(); }
  private updateNotices(dt: number) {
    for (const n of [...this.notices]) { n.life -= dt; if (n.life <= 0) this.dropNotice(n); else { n.c.alpha = Math.min(1, n.life); n.c.scale.set(n.life > 11 ? 1 + 0.08 * Math.sin(this.clock * 8) : 1); } }
  }

  /** Loại địch mới xuất hiện lần đầu: báo bằng nút nhỏ, không dừng trận. */
  private checkNewEnemies(waveIdx: number) {
    const groups = this.ctx.level.waves[waveIdx] ?? [];
    for (const g of groups) {
      const id = ENEMY_CARD_SEEN(g.enemy);
      if (this.meta.seen.includes(id)) continue;
      this.markSeen(id);
      const def = this.ctx.enemies[g.enemy];
      this.notice(g.enemy, () => this.overlay.card({
        kicker: def.boss ? 'BOSS VÙNG' : 'ĐỊCH MỚI', title: def.name,
        text: `${def.blurb ?? ''}\nMáu ${def.hp.toLocaleString('vi-VN')} · ${def.armor ? `giáp ${Math.round(def.armor * 100)}% · ` : ''}mất ${def.lives} mạng nếu lọt`,
        art: () => this.actorStage('enemy.' + g.enemy, ({ xeui: 1.9, mayhan: 1.8, maygat: 1, saumuoi: 2.1 } as Record<string, number>)[g.enemy] ?? 2.5, true),
        buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true,
      }));
    }
  }

  private reactionCard(kind: ReactionKind = 'shatter') {
    if (kind === 'conduct' || kind === 'overload') { this.voltCard(kind); return; }
    const c = (tutorial.cards as any)['reaction.' + kind], crack = kind === 'crack';
    this.overlay.card({
      kicker: 'PHẢN ỨNG', title: c.title, text: c.text,
      art: () => {
        const view = new Container(), bits = new Bits();
        const fz = Art.tower('frozen', 1), dr = Art.tower(crack ? 'lasergun' : 'drone', 1), beam = new Graphics(), en = Art.actor('enemy.xeui');
        fz.root.position.set(-112, 6); dr.root.position.set(112, 6); dr.air?.position.set(112, 6); dr.aim = Math.PI - 0.15; beam.blendMode = 'add'; en.root.position.set(0, 4);
        en.setCold(true); en.moving = false;
        view.addChild(fz.root, dr.root, en.root, bits.normal, beam); if (dr.air) view.addChild(dr.air); view.addChild(bits.add);
        let t = 1.4;
        return {
          view, update: (dt: number) => {
            const was = t; t = (t + dt) % 3;
            const at = (x: number) => (was < x && t >= x);
            fz.aim = 0.1;
            if (at(0.2)) { fz.fire(); en.setCold(true); }
            if (at(0.45)) frostHit(bits, 0, -12);
            if (crack) {
              if (at(1.5)) { const m = dr.fire(); beam.moveTo(112 + m.x, 6 + m.y).lineTo(0, -14).stroke({ width: 3, color: C.laser, cap: 'round' }); crackArmor(bits, 0, -14); beamHit(bits, 0, -14); en.hit(); en.setCold(false); }
              beam.alpha = Math.max(0, 1 - (t - 1.5) / 0.18); if (t < was) beam.clear();
            }
            if (!crack && at(1)) dr.fire({ x: -112, y: -2 }, 0.9);
            if (!crack && at(1.9)) { bombBlast(bits, 0, 0, 34); shatter(bits, 0, 0, 44); en.hit(); en.setCold(false); }
            fz.update(dt); dr.update(dt); en.update(dt); bits.update(dt);
          },
        };
      },
      buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true,
    });
  }

  /** Thẻ Dẫn Sét, Quá Tải: Tesla đánh một con đang lạnh hoặc có khiên, sét lan sang bên. */
  private voltCard(kind: 'conduct' | 'overload') {
    const c = (tutorial.cards as any)['reaction.' + kind], cold = kind === 'conduct';
    this.overlay.card({ kicker: 'PHẢN ỨNG', title: c.title, text: c.text, art: () => {
      const view = new Container(), bits = new Bits(), g = new Graphics(), tw = Art.tower('tesla', 1), foes = [0, 1, 2].map(i => { const a = Art.actor(cold ? 'enemy.xeui' : i ? 'enemy.bogi' : 'enemy.robotkhien'); a.root.position.set([-8, 62, 118][i], [2, -14, 12][i]); a.moving = false; return a; });
      tw.root.position.set(-112, 6); g.blendMode = 'add'; view.addChild(foes[1].root, tw.root, foes[0].root, foes[2].root, bits.normal, g, bits.add); if (cold) foes[0].setCold(true);
      let t = 1.2;
      return { view, update: (dt: number) => {
        const was = t; t = (t + dt) % 2.4;
        if (was < 1.5 && t >= 1.5) { const m = tw.fire(); g.clear(); const L = (x1: number, y1: number, x2: number, y2: number) => { for (const [w, a, col] of [[7, 0.3, VOLT], [2, 1, 0xffffff]]) { g.moveTo(x1, y1); for (let i = 1; i < 6; i++) g.lineTo(x1 + (x2 - x1) * i / 6 + (Math.random() - 0.5) * 9, y1 + (y2 - y1) * i / 6 + (Math.random() - 0.5) * 11); g.lineTo(x2, y2).stroke({ width: w, color: col, alpha: a }); } }; L(-112 + m.x, 6 + m.y, -8, -14); if (cold) { L(-8, -14, 62, -28); L(62, -28, 118, -4); } else { bits.put('fx4', 'bung', -8, -14, true, { life: 0.5, from: 0.7, to: 1.5 }); ringBits(bits, -8, 0, 120, 0.5, VOLT, 1); } for (const f of foes) f.hit(); }
        g.alpha = t > 1.5 ? Math.max(0, 1 - (t - 1.5) / 0.35) : 0;
        tw.update(dt); for (const f of foes) f.update(dt); bits.update(dt);
      } };
    }, buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true });
  }

  /** Thẻ dạy cơ chế của màn: lần đầu tự hiện, xem lại được từ bảng tạm dừng. */
  private lessons(fresh: boolean, done: () => void) {
    const ids = this.lessonIds().filter(id => !fresh || !this.meta.seen.includes(id)); let i = 0;
    const next = () => { const id = ids[i++]; if (!id) { this.overlay.close(); done(); return; } this.markSeen(id); this.simpleCard(id, next); };
    // tháp trên thẻ dạy có thể không nằm trong bộ đang mang; tải không được thì vẫn vào trận
    const files = cardFiles(ids);
    if (Art.ready(files)) next(); else Art.need(files).catch(() => {}).then(() => { if (!this.dead) next(); });
  }
  private lessonIds() { return ((tutorial as any).lessons[this.ctx.level.id] ?? []) as string[]; }
  private simpleCard(id: string, done = () => this.overlay.close()) {
    const c = (tutorial.cards as any)[id], show = (LESSONS as Record<string, (() => LessonView) | undefined>)[id];
    this.overlay.card({ kicker: show ? 'ĐỊA HÌNH MÀN NÀY' : undefined, title: c.title, text: c.text, art: show, stage: !!show, width: show ? 396 : undefined, buttons: [{ label: 'Rõ', onTap: done }], tapAnywhere: !show });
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
        shadow.scale.set(1.35 / 3 * 1.12 * TOWER_K, 0.66 / 3 * 1.12 * TOWER_K);
        const art = Art.tower(t.type, t.level, t.form), landed = w.time >= t.activeAt;
        art.aim = s.x < 400 ? 0.47 : Math.PI - 0.47;
        c.addChild(art.root); c.scale.set(TOWER_Z);
        this.decals.addChild(shadow); this.ents.addChild(c);
        if (art.air) { art.air.scale.set(TOWER_Z); this.airC.addChild(art.air); }
        v = { c, art, shadow, level: t.level, landed, slot: t.slot };
        this.towerViews.set(t.id, v);
        if (!landed) art.drop?.(this.ctx.rules.buildDropSeconds);
      }
      if (v.level !== t.level) { v.level = t.level; v.art.upgrade?.(t.level, t.form); }
      if (t.type === 'drone' && t.level > 3) v.art.setForm?.(towerStats(this.ctx, t).droneCount);
      v.c.position.set(s.x, s.y); v.c.zIndex = s.y;
      v.art.air?.position.set(s.x, s.y);
      v.shadow.position.set(s.x + 3, s.y + 3); v.shadow.alpha = v.landed ? 0.85 : 0.4;
      if (!v.landed && w.time >= t.activeAt - this.ctx.rules.buildDropSeconds * 0.45) {
        v.landed = true;
        this.bump(3);
        audio.play('land');
        buzz(18);
      }
      const blind = w.time < t.blindUntil;
      v.c.tint = blind ? 0xb9b4ad : 0xffffff;
      if (blind && Math.random() < fdt * 3) saltCloud(this.bits, s.x, s.y - 34, 14, 1);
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
    const seenE = new Set<number>(); this.shieldG.clear(); this.markG.clear();
    for (const e of w.enemies) {
      if (e.hp <= 0) continue;
      seenE.add(e.id);
      const uid = 'enemy.' + e.type;
      let v = this.enemyViews.get(e.id);
      if (!v) {
        const art = Art.actor(uid); art.root.scale.set(UNIT_Z * (this.ctx.enemies[e.type].big ?? 1));
        const hp = this.newBar();
        this.ents.addChild(art.root);
        v = { art, hp, lx: e.x, ly: e.y, atkT: Math.random(), flash: 0 };
        this.enemyViews.set(e.id, v);
        if (e.type === 'tongquan') { // boss cuối đứng trên nền tối: quầng sáng sau lưng cho tách hẳn ra
          const back = Art.sheet('fx').sprite('quang'); back.blendMode = 'add'; back.tint = 0x4fc7e8; back.alpha = 0.55; back.scale.set(back.scale.x * 5.2, back.scale.y * 4.6); back.position.set(0, -44); v.art.root.addChildAt(back, 0);
        }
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
      v.art.update(v.art.moving ? fdt * enemyPace(this.ctx.level) : fdt);
      const spec = Art.unit(uid);
      if (e.boss) v.art.setBoss?.(e.boss.reapAt > 0 && this.ctx.enemies[e.type].reap ? 1 - Math.max(0, e.boss.reapAt - w.time) / this.ctx.enemies[e.type].reap!.windup : 0, w.time < Math.max(e.boss.jammedUntil, e.boss.openUntil ?? 0));
      if (e.boss) (v.art as { setPhase?: (n: number) => void }).setPhase?.(e.boss.phase ?? 0);
      if (w.time < (e.hackUntil ?? 0) && Math.random() < fdt * 8) this.bits.put('fx', 'quang', x + (Math.random() - 0.5) * 22, y + (spec.center ?? -12) * UNIT_Z, true, { life: 0.5, vy: -20, from: 0.16, to: 0.04, tint: VOLT, alpha: 1 });
      const out = hidden(w, this.ctx, e); if (e.dist < 6) v.art.root.alpha = 0; v.art.root.alpha += ((out ? (this.ctx.enemies[e.type].burrow ? 0.16 : 0.42) : 1) - v.art.root.alpha) * Math.min(1, fdt * 8);
      if (out && this.ctx.enemies[e.type].burrow && fdt > 0 && Math.random() < fdt * 12) this.bits.put('fx', 'khoi', x + (Math.random() - 0.5) * 16, y, false, { life: 0.8, vy: -9, from: 0.35, to: 0.8, alpha: 0.55, tint: 0xd9a868, ky: 0.6 });
      if (e.shield > 0) { const cy = y + (spec.center ?? -12) * UNIT_Z, H = spec.height * 0.62 * UNIT_Z, f = Math.min(1, e.shield / (e.maxShield || e.shield)); this.shieldG.ellipse(x, cy, H * 0.95, H).fill({ color: SHIELD, alpha: 0.05 + 0.08 * f }).stroke({ width: 1.4, color: SHIELD, alpha: 0.25 + 0.35 * f }); this.shieldG.moveTo(x + Math.cos(-2.5) * H * 0.86, cy + Math.sin(-2.5) * H * 0.86).arc(x, cy, H * 0.86, -2.5, -1.5).stroke({ width: 2.2, color: 0xffffff, alpha: 0.25 + 0.4 * f, cap: 'round' }); this.shieldG.rect(x - 14, y + spec.hpBarY * UNIT_Z - 5, 28 * f, 2.6).fill(SHIELD); }
      const E = this.ctx.enemies[e.type];
      if (E.elite) {
        const G = this.shieldG, beat = 0.5 + 0.5 * Math.sin(this.clock * 9);
        if (E.adapt) { const c = e.resist ? RESIST[e.resist][0] : 0xffffff; G.ellipse(x, y, 29, 13).fill({ color: c, alpha: e.resist ? 0.2 : 0.05 }).stroke({ width: e.resist ? 3 : 1.4, color: c, alpha: e.resist ? 0.95 : 0.4 }); }
        if (E.escort) G.ellipse(x, y, E.escort.radius, E.escort.radius * this.ctx.rules.groundSquash).fill({ color: SHIELD, alpha: 0.06 }).stroke({ width: 1.8, color: SHIELD, alpha: 0.6 });
        if (e.jamAt) for (const slot of e.jamSlots ?? []) { const s = this.slotViewPos(slot), left = Math.max(0, e.jamAt - w.time) / E.blackout!.warn!; G.ellipse(s.x, s.y, 24 + 22 * left, (24 + 22 * left) * 0.7).stroke({ width: 3, color: C.red, alpha: 0.55 + 0.45 * beat }).moveTo(x, y + (spec.center ?? -12) * UNIT_Z).lineTo(s.x, s.y - 30).stroke({ width: 1.6, color: C.red, alpha: 0.35 + 0.4 * beat }); }
      }
      if (w.time < (e.coverUntil ?? 0)) this.shieldG.ellipse(x, y, 13, 6).stroke({ width: 1.6, color: SHIELD, alpha: 0.75 });
      if (w.time < (e.markUntil ?? 0)) { const cy = y + spec.hpBarY * UNIT_Z - 9; this.shieldG.poly([x - 6, cy - 5, x + 6, cy - 5, x, cy + 3]).fill(C.red).stroke({ width: 1.4, color: 0xffffff }); }
      v.art.root.tint = w.time < e.freezeUntil ? 0x9fe6ff : w.time < (e.hackUntil ?? 0) ? 0xcfa8ff : 0xffffff;
      if (w.time < e.burnUntil && Math.random() < fdt * 9) this.bits.put('fx', 'quang', x + (Math.random() - 0.5) * 14, y + (spec.center ?? -12) * UNIT_Z + 4, true, { life: 0.45, vy: -34, from: 0.16, to: 0.04, tint: 0xff8a2c, alpha: 0.9 });
      if (w.time < e.crackUntil && Math.random() < fdt * 5) sparks(this.bits, x, y + (spec.center ?? -12) * UNIT_Z, 1, 60, 0xa8ffe4);
      this.showBar(v.hp, x, y + spec.hpBarY * UNIT_Z, Math.max(20, spec.height * 0.8), e.hp / e.maxHp, 0xff7a3d, !e.boss);
      if (settings.marks && !out) this.drawMarks(e, x, y + spec.hpBarY * UNIT_Z - 9);
    }
    for (const [id, v] of this.enemyViews) if (!seenE.has(id)) { v.art.root.destroy({ children: true }); v.hp.g.destroy(); this.enemyViews.delete(id); }

    this.syncBoss();
    this.syncFoe();
    this.drawZones(fdt);
    this.healT -= fdt;
    if (this.healT <= 0 && fdt > 0) {
      // tia sửa của Máy Hàn
      this.healT = 0.45;
      for (const e of w.enemies) {
        const H = this.ctx.enemies[e.type].heal;
        if (H && e.hp > 0) for (const o of w.enemies) if (o !== e && o.hp > 0 && o.hp < o.maxHp && !o.boss && Math.hypot(o.x - e.x, o.y - e.y) <= H.radius) { glowAt(this.bits, o.x, o.y - 14, 14, 0.4, 0x9fd8ff, 0.7); sparks(this.bits, o.x, o.y - 14, 2, 50, 0xbfe8ff); }
      }
    }
    if (this.ctx.level.turbine) this.map.setTurbine?.(w.time >= w.turbine.readyAt ? 1 : 0);

    // lính Barrack và lính Thả Dù
    const seenS = new Set<number>();
    const unit = (id: number, kind: 'soldier' | 'para', sx: number, sy: number, px: number, py: number, hpv: number, maxHp: number, target: number, fall: number) => {
      seenS.add(id);
      let v = this.soldierViews.get(id);
      if (!v) {
        const art = Art.actor(kind); art.root.scale.set(UNIT_Z);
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
          const f = foe; setTimeout(() => { if (!this.dead && !f.art.root.destroyed) { glowAt(this.bits, f.lx, f.ly - 11, 9, 0.12, C.ice, 0.8); if (this.ctx.level.juice) { sweep(this.bits, v!.lx, v!.ly - 12, Math.atan2(f.ly - v!.ly, f.lx - v!.lx), C.ice, 15); sparks(this.bits, f.lx, f.ly - 11, 2, 90, 0xbfeeff); } f.art.hit(); } }, 140);
        }
      }
      v.art.update(fdt);
      this.showBar(v.hp, x, y + Art.unit(kind).hpBarY * UNIT_Z, 16, fall > 0 ? 1 : hpv / maxHp, C.hp);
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
    w.heroes.forEach(h => {
      let v = this.heroViews.get(h.id);
      const uid = 'hero.' + h.type;
      if (!v) {
        const art = Art.actor(uid); art.root.scale.set(UNIT_Z);
        const hp = this.newBar(), ring = new Graphics();
        const label = txt('', 14);
        this.ents.addChild(ring, art.root, label);
        v = { art, hp, ring, label, lx: h.x, ly: h.y, atkT: 0 };
        this.heroViews.set(h.id, v);
      }
      const dead = h.respawnAt > 0;
      const x = dead ? h.x : lerp(h.px, h.x), y = dead ? h.y : lerp(h.py, h.y);
      v.art.moving = !dead && Math.hypot(x - v.lx, y - v.ly) > 0.05;
      v.lx = x; v.ly = y;
      v.art.root.position.set(x, y);
      v.art.root.zIndex = y + 1;
      v.art.root.alpha = dead ? 0.3 : 1;
      if (!dead && !h.moving) v.art.facing = h.facing;
      v.art.update(v.art.moving ? fdt * (this.ctx.level.pace?.hero ?? this.ctx.rules.pace.hero) : fdt);
      const spec = Art.unit(uid);
      this.showBar(v.hp, x, y + spec.hpBarY * UNIT_Z, 26, dead ? 1 : h.hp / h.maxHp, C.hp, !dead);
      v.label!.text = dead ? `${Math.ceil(h.respawnAt - w.time)}` : '';
      v.label!.position.set(x, y - 50); v.label!.zIndex = y + 2;
      const selected = this.sel.k === 'hero' && this.sel.id === h.id;
      const r = v.ring!;
      r.clear(); r.zIndex = y - 1;
      if (!dead) { const q = HERO_TINT[h.type] ?? C.accent; r.ellipse(x, y + 1, 15, 7).fill({ color: 0x0c0d10, alpha: 0.32 }).stroke({ width: 1.8, color: q, alpha: 0.85 }); }
      if (selected) r.ellipse(x, y, 18, 9).fill({ color: C.accent, alpha: 0.2 }).stroke({ width: 2.5, color: C.accent });
      if (!dead && w.time < (h.safeUntil ?? 0)) r.ellipse(x, y - 12, 17, 22).fill({ color: C.ice, alpha: 0.16 }).stroke({ width: 2, color: C.ice, alpha: 0.8 });
      if (!dead && h.moving || h.next) {
        const fx = h.next?.x ?? h.ax, fy = h.next?.y ?? h.ay;
        r.moveTo(fx, fy).lineTo(fx, fy - 16).stroke({ width: 2, color: C.ink });
        r.poly([fx, fy - 16, fx + 10, fy - 12, fx, fy - 8]).fill(C.accent).stroke({ width: 1.5, color: C.ink });
      }
    });

    // đạn băng (bom của drone do hình tháp Drone tự vẽ)
    const alive = new Set<number>();
    for (const p of w.projectiles) {
      if (p.kind !== 'shard') continue;
      alive.add(p.id);
      let sp = this.shards.get(p.id);
      if (!sp) { sp = Art.sheet('fx2').sprite('manhbang', false, this.shots); sp.scale.set(sp.scale.x * 0.62); this.shards.set(p.id, sp); }
      const t = Math.min(1, (p.t + (this.paused ? 0 : this.acc)) / p.flight), sy = p.sy - 30, ty = p.ty + this.midY(p.target);
      if (this.ctx.level.juice) {
        // mảnh băng bay vồng, xoay tít, rắc bụi lạnh
        const h = Math.min(20, Math.hypot(p.tx - p.sx, ty - sy) * 0.16);
        sp.position.set(p.sx + (p.tx - p.sx) * t, sy + (ty - sy) * t - Math.sin(t * Math.PI) * h);
        sp.rotation = Math.atan2(ty - sy - Math.cos(t * Math.PI) * Math.PI * h, p.tx - p.sx);
        if (fdt > 0) tail(this.bits, 'bang', sp.x, sp.y);
        continue;
      }
      sp.position.set(p.sx + (p.tx - p.sx) * t, sy + (ty - sy) * t); sp.rotation = Math.atan2(ty - sy, p.tx - p.sx);
      if (Math.random() < fdt * 30) this.bits.put('fx', 'quang', sp.x, sp.y, true, { life: 0.35, from: 0.12, to: 0.03, tint: 0x9fecff, alpha: 0.7 });
    }
    for (const [id, sp] of this.shards) if (!alive.has(id)) { if (!w.result) { if (this.ctx.level.juice) frostBurst(this.bits, sp.x, sp.y, sp.y + 14); else frostHit(this.bits, sp.x, sp.y); } sp.destroy(); this.shards.delete(id); }

    // tia laser của Vy
    const bg = this.beamG;
    bg.clear();
    for (const b of this.beams) {
      if (b.dim) { bg.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: 3, color: C.laser, alpha: 0.35 * Math.min(1, b.life / 0.6), cap: 'round' }); continue; }
      const a = Math.min(1, b.life / 0.08);
      for (const [wd, al, col] of [[7, 0.22, C.laser], [3.2, 0.7, C.laser], [1.3, 1, 0xffffff]]) bg.moveTo(b.x1, b.y1).lineTo(b.x2, b.y2).stroke({ width: wd * (b.w ?? 1), color: col, alpha: al * a, cap: 'round' });
    }

    // nút gọi đợt
    const callable = canCallWave(w) && !this.intro;
    const next = this.ctx.level.waves[w.wave.started] ?? [];
    for (const b of this.waveBtns) {
      // chỉ hiện ở lối có địch của đợt sau
      const S = this.ctx.level.shift, way = S ? Math.floor(w.wave.started / S.every) % this.ctx.paths.length : this.ctx.level.crane ? 0 : -1;
      const used = way >= 0 ? b.path === way : next.some(gr => (gr.path ?? 0) === b.path) && !this.waveBtns.some(o => o.path < b.path && Math.hypot(o.c.x - b.c.x, o.c.y - b.c.y) < 20 && o.c.visible);
      // vòng chọn đang mở thì cất nút cờ, khỏi đè lên nhau
      b.c.visible = callable && used && !this.ringOpen();
      b.c.scale.set(FLAG_R / 26.5 / this.worldC.scale.x);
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

  /** Vách của An, lửa, mưa đạn của Bảo, tia vệ tinh của Vy; quầng nền tháp cấp 4. */
  private drawZones(fdt: number) {
    const g = this.zoneG, a = this.zoneAir, w = this.world;
    g.clear(); a.clear();
    for (const t of w.towers) if (t.level > 3 && w.time >= t.activeAt) {
      const s = this.slotViewPos(t.slot), col = FORM_COLOR[t.form];
      g.ellipse(s.x, s.y + 2, 29, 18).stroke({ width: 1.6, color: col, alpha: 0.38 + 0.1 * Math.sin(this.clock * 2.4 + t.id) });
      const st = towerStats(this.ctx, t);
      if (st.shot === 'net') for (const p of netPoints(w, this.ctx, t.slot, st.nets)) { const R = this.ctx.level.roadWidth * 0.6, x1 = p.x + p.nx * R, y1 = p.y + p.ny * R, x2 = p.x - p.nx * R, y2 = p.y - p.ny * R; for (const [x, y] of [[x1, y1], [x2, y2]]) a.rect(x - 2, y - 26, 4, 26).fill({ color: C.laser, alpha: 0.5 }); for (let i = 0; i < 4; i++) { const h = 4 + i * 7, al = 0.55 + 0.3 * Math.sin(this.clock * 9 + i * 1.7); a.moveTo(x1, y1 - h).lineTo(x2, y2 - h).stroke({ width: 6, color: C.laser, alpha: al * 0.3 }).moveTo(x1, y1 - h).lineTo(x2, y2 - h).stroke({ width: 1.6, color: 0xeafff6, alpha: al }); } }
      if (st.charge > 0) g.ellipse(s.x, s.y, st.range, st.range * this.ctx.rules.groundSquash).fill({ color: VOLT, alpha: 0.045 }).stroke({ width: 1.2, color: VOLT, alpha: 0.35 });
      if (this.ctx.towers[t.type].forms![t.form].set.shot === 'aura') { const R = towerStats(this.ctx, t).range; g.ellipse(s.x, s.y, R, R * this.ctx.rules.groundSquash).fill({ color: C.ice, alpha: 0.05 }).stroke({ width: 1.2, color: C.ice, alpha: 0.35 }); }
    }
    for (const [id, d] of this.dogs) if (!w.zones.some(z => z.id === id)) { dust(this.bits, d.root.x, d.root.y); d.root.destroy({ children: true }); this.dogs.delete(id); }
    for (const [id, s] of this.minis) if (!w.zones.some(z => z.id === id)) { sparks(this.bits, s.x, s.y - 14, 8, 100); s.destroy({ children: true }); this.minis.delete(id); }
    const walls = new Set<string>();
    for (const z of w.zones) {
      if (z.kind === 'wall') {
        const id = `${z.x | 0}.${z.y | 0}`; if (walls.has(id)) continue; walls.add(id);
        const p = this.ctx.paths[z.path].at(z.a), R = this.ctx.level.roadWidth * 0.62, H = 40 * Math.min(1, (w.time - z.from) * 6, (z.until - w.time) * 4), fl = 0.55 + 0.12 * Math.sin(this.clock * 17);
        // hộp mỏng bốn mặt, nhìn hướng nào cũng ra bức vách
        const tx = -p.ny * 9, ty = p.nx * 9, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([n, t]) => [p.x + p.nx * R * n + tx * t, p.y + p.ny * R * n + ty * t]);
        g.poly(q.flat()).fill({ color: C.ice, alpha: 0.35 });
        q.forEach(([x1, y1], i) => { const [x2, y2] = q[(i + 1) % 4]; a.poly([x1, y1, x2, y2, x2, y2 - H, x1, y1 - H]).fill({ color: C.ice, alpha: fl * 0.32 }).stroke({ width: 1.6, color: C.ice, alpha: 0.8 }); });
        a.poly(q.map(([x, y]) => [x, y - H]).flat()).fill({ color: 0xffffff, alpha: 0.28 });
      } else if (z.kind === 'fire') {
        g.ellipse(z.x, z.y, z.r, z.r * 0.6).fill({ color: 0xff6a1c, alpha: 0.16 * Math.min(1, z.until - w.time) });
        if (Math.random() < fdt * 22) { const q = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r; this.bits.put('fx', 'quang', z.x + Math.cos(q) * r, z.y + Math.sin(q) * r * 0.6, true, { life: 0.5, vy: -30, from: 0.22, to: 0.04, tint: 0xff8a2c, alpha: 0.9 }); }
      } else if (z.kind === 'storm') {
        g.ellipse(z.x, z.y, 60, 34).fill({ color: VOLT, alpha: 0.06 });
        if (Math.random() < fdt * 10) this.bits.put('fx', 'khoi', Math.random() * 800, 20 + Math.random() * 60, false, { life: 1.4, vx: 30, from: 1.6, to: 3, alpha: 0.35, tint: 0x5a4a78, fadeIn: 0.3 });
      } else if (z.kind === 'dog') {
        const u = Math.min(1, Math.max(0, w.time - z.from) / (z.until - z.from)), p = this.ctx.paths[z.path].at(z.a + (z.b - z.a) * u), q = this.ctx.paths[z.path].at(z.a + (z.b - z.a) * Math.min(1, u + 0.02));
        let d = this.dogs.get(z.id); if (!d) { d = Art.actor('hero.ven'); d.root.scale.set(UNIT_Z * 0.85); d.moving = true; this.ents.addChild(d.root); this.dogs.set(z.id, d); d.root.tint = 0xbfe6ff; }
        d.root.visible = w.time >= z.from; d.look?.(q.x - p.x, q.y - p.y); d.root.position.set(p.x, p.y); d.root.zIndex = p.y; d.update(fdt);
      } else if (z.kind === 'mini') {
        if (!this.minis.has(z.id)) { const s = Art.sheet('vatthe4').sprite('trumini', false, this.ents), l = Art.sheet('vatthe4').sprite('trumini.den', true, s); l.blendMode = 'add'; l.scale.set(2); s.position.set(z.x, z.y); s.zIndex = z.y; this.minis.set(z.id, s); }
        g.ellipse(z.x, z.y, z.r, z.r * this.ctx.rules.groundSquash).stroke({ width: 1.2, color: VOLT, alpha: 0.25 * Math.min(1, z.until - w.time) });
      } else if (z.kind === 'over') {
        const left = Math.min(1, z.until - w.time);
        for (const t of w.towers) { const s = this.slotViewPos(t.slot); g.ellipse(s.x, s.y + 2, 36 + 2 * Math.sin(this.clock * 9 + t.id), 23).stroke({ width: 2.4, color: VOLT, alpha: 0.8 * left }); if (Math.random() < fdt * 5) this.bits.put('fx', 'quang', s.x + (Math.random() - 0.5) * 36, s.y - 8, true, { life: 0.6, vy: -46, from: 0.14, to: 0.03, tint: 0xd9b8ff, alpha: 0.9 }); }
      } else if (z.kind === 'rain') {
        g.ellipse(z.x, z.y, z.r, z.r * 0.8).fill({ color: C.accent, alpha: 0.1 }).stroke({ width: 2, color: C.accent, alpha: 0.7 });
        for (let n = fdt * 34; n > Math.random(); n--) { const q = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r, x = z.x + Math.cos(q) * r, y = z.y + Math.sin(q) * r * 0.8; this.trail(x + 26, y - 130, x, y); }
      } else {
        const p = strikeAt(w, this.ctx, z);
        for (const [wd, al, col] of [[30, 0.18, C.laser], [14, 0.5, C.laser], [5, 1, 0xffffff]]) a.moveTo(p.x + 60, p.y - 520).lineTo(p.x, p.y).stroke({ width: wd, color: col, alpha: al, cap: 'round' });
        a.ellipse(p.x, p.y, z.r, z.r * 0.6).fill({ color: C.laser, alpha: 0.35 });
        if (Math.random() < fdt * 40) { sparks(this.bits, p.x, p.y, 3, 150, 0xa8ffe4); this.burnMark(p.x, p.y, 0.35); }
      }
    }
  }

  // ---------------- đồ vẽ nhỏ ----------------

  /** Giữa thân một con địch so với chân (địch bay thì cao hẳn lên). */
  private midY(id: number) { const e = this.world.enemies.find(e => e.id === id); return e ? (Art.unit('enemy.' + e.type).center ?? -12) * UNIT_Z : -10; }

  /** Thanh máu boss trên cùng, vòng đỏ báo cú gặt và chữ nhắc chạm. */
  private syncBoss() {
    const g = this.dangerG, all = this.world.enemies.filter(e => e.boss && e.hp > 0), e = all[0], cars = !!e && !!this.ctx.enemies[e.type].car;
    g.clear();
    this.bossC.visible = !!e; this.bossHint.visible = false;
    if (!e) return;
    const def = this.ctx.enemies[e.type], q = Math.max(0, e.hp / e.maxHp), P = def.phases, b = e.boss!, G = this.bossG, open = this.world.time < (b.openUntil ?? 0), jam = this.world.time < b.jammedUntil || open;
    G.clear();
    G.poly(cut(BOSS_W, 24, 6, 0, 12)).fill({ color: 0x1c1b1e, alpha: 0.86 }).stroke({ width: 1.5, color: jam ? C.gold : C.red });
    // vòng nút đang mở ngay dưới thanh này thì thanh mờ đi, nhường chỗ
    const z = this.bossC.scale.x, bx = this.bossC.x - BOSS_W / 2 * z, by = this.bossC.y, under = this.ringOpen() && this.cover.some(c => c.x < bx + BOSS_W * z && c.x + c.w > bx && c.y < by + 28 * z && c.y + c.h > by);
    this.bossC.alpha = under ? 0.18 : 1;
    G.rect(-86, 15, 172, 6).fill(0x0f0e10); if (q > 0 && !cars) G.rect(-85, 16, 170 * q, 4).fill(jam ? C.gold : C.red);
    if (cars) for (let i = 0; i < 5; i++) { const c = all.find(o => this.ctx.enemies[o.type].car === i + 1), x = -85 + i * 34.2; if (c) G.rect(x, 16, 32.4 * Math.max(0.02, c.hp / c.maxHp), 4).fill(C.red); G.rect(x + 32.7, 15, 1.2, 6).fill(0x1c1b1e); }
    if (P) P.forEach((p, i) => { if (i) G.rect(-85 + 170 * p.at - 0.8, 13.5, 1.6, 9).fill(0xffffff); });
    const label = cars ? `Lươn DDM · còn ${all.length} toa` : `${def.name}${P ? ` · ${P[b.phase ?? 0].name}` : ''}${open ? ' · lộ thân' : jam ? ' · kẹt lưỡi' : ''}`;
    if (this.bossT.text !== label) { this.bossT.text = label; this.bossT.scale.set(1); fit(this.bossT, BOSS_W - 16); }
    const v = this.enemyViews.get(e.id);
    if (b.reapAt > 0 && v && def.reap) {
      const R = def.reap, u = 1 - Math.max(0, b.reapAt - this.world.time) / R.windup, blink = 0.5 + 0.5 * Math.sin(this.clock * (10 + u * 14));
      g.ellipse(v.lx, v.ly, R.radius, R.radius * 0.62).fill({ color: 0xff3420, alpha: 0.1 + 0.08 * blink }).stroke({ width: 2.5, color: 0xff3420, alpha: 0.9 });
      g.ellipse(v.lx, v.ly, R.radius * u, R.radius * 0.62 * u).fill({ color: 0xff3420, alpha: 0.22 });
      this.bossHint.visible = true; this.bossHint.position.set(Math.max(110, Math.min(this.ctx.level.world.width - 110, v.lx)), v.ly - 92); this.bossHint.scale.set(1 + 0.08 * blink);
    }
  }

  /** Địch đứng gần chỗ chạm nhất (tính ở ngang thân nó). */
  private foeAt(x: number, y: number): number {
    let best = 0, bd = 26;
    for (const e of this.world.enemies) { const v = this.enemyViews.get(e.id); if (!v || e.hp <= 0 || !v.art.root.visible) continue; const d = Math.hypot(v.lx - x, v.ly + this.midY(e.id) - y); if (d < bd) { bd = d; best = e.id; } }
    return best;
  }

  /** Bảng của hero đang chọn, không thì của con địch vừa chạm; địch gục hoặc lọt thì tự tắt. */
  private syncFoe() {
    const s = this.deps.screen, sel = this.sel, h = sel.k === 'hero' ? this.world.heroes.find(o => o.id === sel.id && o.respawnAt === 0) : undefined;
    if (sel.k === 'hero') this.foeId = 0;
    const e = this.foeId ? this.world.enemies.find(o => o.id === this.foeId && o.hp > 0) : undefined, v = e && this.enemyViews.get(e.id);
    this.foeRing.clear();
    if (!e || !v) this.foeId = 0;
    else { const r = Math.max(15, (this.ctx.enemies[e.type].size ?? 15) * 1.05); this.foeRing.ellipse(v.lx, v.ly, r, r * 0.6).stroke({ width: 2, color: C.gold, alpha: 0.6 + 0.3 * Math.sin(this.clock * 6) }); }
    if (this.resultSpec || this.ringOpen() || (!h && !(e && v))) { this.info.show(undefined); return; }
    if (h) {
      const d = this.ctx.heroes[h.type];
      this.info.show({ id: 'hero.' + h.type, name: d.name, line: h.type === 'vy' ? C.laser : C.accent, hp: h.hp, maxHp: h.maxHp, shield: h.guard ?? 0, maxShield: 0, dps: Math.round(d.damage / d.interval), reach: d.range ? `${d.range}` : 'gần', respawn: Math.round(d.respawnSeconds - this.ctx.mods.heroRespawn) });
    } else if (e) {
      const d = this.ctx.enemies[e.type], kit = towerKit(this.world, this.ctx);
      this.info.show({ id: 'enemy.' + e.type, name: d.name, line: C.red, hp: e.hp, maxHp: e.maxHp, shield: e.shield, maxShield: e.maxShield ?? 0, dps: Math.round(d.dps), armor: defenceOf(this.ctx, e).armor, lives: d.lives, weak: foesOf(this.ctx, e).filter(k => kit.includes(k)).slice(0, 2) });
    }
    this.info.place(s, Math.min(2, this.world.heroes.length), !!this.ctx.level.ults, this.world.items.length);
  }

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
  private boom(x: number, y: number, r: number) {
    bombBlast(this.bits, x, y, r);
    if (this.ctx.level.juice) { debris(this.bits, x, y, r); this.shout(x, y - r * 0.7, ['BÙM!', 'ẦM!', 'ĐOÀNG!'], 0xffa53a); }
    this.burnMark(x, y, 0.5); this.bump(1); audio.play('boom', 0.6);
  }
  /** Viên đạn bay thật trên màn hình; `arc` là độ vồng. */
  private fly(kind: Flight, x1: number, y1: number, x2: number, y2: number, life: number, arc: number, done: () => void, wait = 0) {
    const s = Art.sheet('fx').sprite(kind === 'luudan' ? 'quang' : 'vet', false, this.shots);
    if (kind === 'luudan') { s.scale.set(s.scale.x * 0.3); s.tint = 0x3a3f36; } else { s.blendMode = 'add'; s.tint = 0x7dffd2; s.scale.set(0.4, 0.85); }
    s.position.set(x1, y1); s.rotation = Math.atan2(y2 - y1, x2 - x1);
    this.flyers.push({ s, kind, x1, y1, x2, y2, t: 0, life, arc, wait, done });
  }
  /** Chữ kêu bật ra rồi tan, thưa thôi để khỏi rối mắt. */
  private shout(x: number, y: number, words: string[], color: number) {
    if (this.clock - this.shoutAt < 1.6 || Math.random() < 0.45) return;
    this.shoutAt = this.clock;
    const g = txt(words[Math.floor(Math.random() * words.length)], 17, color);
    g.style.stroke = { color: 0x1a120c, width: 5, join: 'round' }; g.rotation = (Math.random() - 0.5) * 0.35; g.position.set(x, y);
    this.fxC.addChild(g); this.fx.push({ g, life: 0.7, max: 0.7, vy: -10, pop: true });
  }
  private trail(x1: number, y1: number, x2: number, y2: number, life = art1a.states.tracer, heavy = false) {
    const s = this.trailPool.pop() ?? Art.sheet('fx').sprite('vet'), dir = Math.atan2(y2 - y1, x2 - x1);
    s.blendMode = 'add'; s.anchor.set(0.8, s.anchor.y); s.rotation = dir;
    const len = Math.min(1, Math.hypot(x2 - x1, y2 - y1) / 130);
    s.scale.set(0.42 * len + 0.06, 0.42); s.position.set(x1, y1);
    this.shots.addChild(s); s.tint = heavy ? 0xffa24a : 0xffffff; if (heavy) s.scale.set(0.5, 0.95);
    this.trails.push({ s, x1, y1, x2, y2, t: 0, dir, life, heavy });
  }
  private burnMark(x: number, y: number, k: number) {
    if (this.scorch.some(c => c.t < 3 && Math.hypot(c.s.x - x, (c.s.y - y) * 1.6) < 26)) return; // chỗ vừa cháy thì thôi, khỏi chồng thành mảng đen
    const s = Art.sheet('fx').sprite('chay', false, this.decals); s.scale.set(k, k * 0.52); s.position.set(x, y); s.rotation = Math.random() * 0.4 - 0.2;
    this.scorch.push({ s, t: 0 });
    if (this.scorch.length > 24) this.scorch.shift()!.s.destroy();
  }

  // ---------------- vòng chọn và tầm bắn ----------------

  private drawSelection() {
    const g = this.ringG, r = this.rangeG, sel = this.sel;
    const k = Math.max(1, 23 / (20 * this.worldC.scale.x));
    r.alpha = sel.k === 'drop' || sel.k === 'ult' ? 0.6 + Math.abs(Math.sin(this.clock * 4)) * 0.4 : 1;
    // chỉ dựng lại khi có gì đổi: khung nào cũng dựng thì máy yếu giật
    const p0 = 'slot' in sel ? this.slotViewPos(sel.slot) : { x: 0, y: 0 }, tw0 = 'slot' in sel ? towerAt(this.world, sel.slot) : undefined;
    const w0 = this.world.wave;
    const key = sel.k === 'none' || sel.k === 'hero' ? 'none' : [JSON.stringify(sel), Math.round(p0.x), Math.round(p0.y), this.camX | 0, this.camY | 0, k.toFixed(3), tw0?.id, tw0?.level, tw0?.skills.join(), tw0?.rally.x, tw0?.rally.y,
      sel.k === 'act' ? this.world.gold >= sel.act.cost : sel.k === 'slot' ? towerKit(this.world, this.ctx).map(t => this.world.gold >= buildCost(this.ctx, t)).join() : '', !tw0 ? '' : tw0.level < this.ctx.level.maxTowerLevel ? this.world.gold >= upgradeCost(this.ctx, tw0) : [0, 1].map(i => this.world.gold >= skillCost(this.ctx, tw0, i)).join(), sel.k === 'wave' ? `${w0.started} ${earlyBonus(this.ctx, this.world)}` : ''].join('|');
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
    this.cardC.removeChildren().forEach(c => c.destroy({ children: true }));
    this.ring = []; this.cover = []; this.ringBox = undefined;
    const sc = this.worldC.scale.x, hide = (x: number, y: number, w: number, h: number, solid = false) => { this.cover.push({ x: this.worldC.x + (x - w / 2) * sc, y: this.worldC.y + (y - h / 2) * sc, w: w * sc, h: h * sc, solid }); };
    const T = this.ctx.towers;
    /** Nửa trục của vành nút quanh tháp. */
    const D = 58 * k, RX = 70 * k, RY = 60 * k;
    // phần bản đồ đang thấy: vòng nút luôn nằm trọn trong đó
    const a0 = this.toWorld(0, 0), a1 = this.toWorld(this.deps.screen.LW, this.deps.screen.LH);
const sf = this.deps.screen.safe, z = 1 / this.worldC.scale.x, box = { l: a0.x + sf.l * z, r: a1.x - sf.r * z };
    // `under`: có nút ở đỉnh vòng thì vòng phải hạ thấp thêm khi nằm dưới bảng vàng (trái) hoặc nút tạm dừng (phải)
    const fit = (x: number, y: number, mx: number, top: number, bottom: number, under = top) => {
      const X = Math.max(box.l + mx * k, Math.min(box.r - mx * k, x)), hit = X - 30 * k < box.l + 290 * k || X + 30 * k > box.r - 128 * k;
      return { x: X, y: Math.max(a0.y + sf.t * z + (hit ? under : top) * k, Math.min(a1.y - bottom * k, y)) };
    };

    const rangeCircle = (x: number, y: number, rad: number, color: number = C.accent) => {
      // elip nằm trên mặt đất, đúng bằng vùng tháp bắn tới: nền mờ, viền sáng, thêm vành ngoài cho nổi trên đường sáng
      const ry = rad * this.ctx.rules.groundSquash;
      r.ellipse(x, y, rad, ry).fill({ color, alpha: 0.13 }).stroke({ width: 5, color: 0x141316, alpha: 0.35 }).ellipse(x, y, rad, ry).stroke({ width: 2.2, color, alpha: 0.95 });
      r.ellipse(x, y, rad - 5, ry - 3.5).stroke({ width: 1, color, alpha: 0.35 });
    };
    /** Tầm sau khi nâng cấp: elip nét đứt. */
    const rangeNext = (x: number, y: number, rad: number) => {
      const ry = rad * this.ctx.rules.groundSquash, n = 44;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = a + Math.PI / n * 1.1; r.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * ry).lineTo(x + Math.cos(b) * rad, y + Math.sin(b) * ry).stroke({ width: 2, color: C.gold, alpha: 0.9 }); }
    };
    /** Vành thép bầu dục nối các nút quanh tháp. */
    const frame = (o: { x: number; y: number }, color: number = C.accent) => {
      this.ringBox = { x: o.x, y: o.y, rx: RX + 25 * k, ry: RY + 34 * k };
      g.ellipse(o.x, o.y + 2 * k, RX, RY).stroke({ width: 9 * k, color: 0x000000, alpha: 0.35 });
      g.ellipse(o.x, o.y, RX, RY).stroke({ width: 7 * k, color: 0x1c1b1e }).ellipse(o.x, o.y, RX, RY).stroke({ width: 4 * k, color: 0x6b6259 }).ellipse(o.x, o.y - 0.8 * k, RX, RY).stroke({ width: 1.4 * k, color: 0xb9aa95, alpha: 0.8 });
      for (const a of [0, 45, 135, 180, 225, 315]) { const q = a * Math.PI / 180, x = o.x + Math.cos(q) * RX, y = o.y + Math.sin(q) * RY; g.poly(cut(9 * k, 9 * k, 2.6 * k, x, y)).fill(0x262528).stroke({ width: 1.4 * k, color }); }
    };
    const btn = (x: number, y: number, key: string, armed: boolean, enabled: boolean, draw: (c: Container) => void, label: string) => {
      const c = new Container(); c.position.set(x, y); c.scale.set(k);
      c.addChild(new Graphics().poly(cut(50, 50, 11, 0, 3)).fill({ color: 0x000000, alpha: 0.45 }).poly(cut(50, 50, 11)).fill(armed ? 0xf09a1e : 0x262528).stroke({ width: 2, color: armed ? 0xffdc9a : enabled ? C.accent : C.line }));
      const inner = new Container(); inner.alpha = enabled ? 1 : 0.4; c.addChild(inner);
      if (armed) inner.addChild(Art.icon('check', 34, 0x1d140a)); else draw(inner);
      const t = plain(label, 12, enabled ? C.gold : C.muted, { fontWeight: '700' }); t.position.set(0, 30);
      c.addChild(new Graphics().poly(cut(Math.max(36, t.width + 14), 17, 4, 0, 30)).fill(0x141316).stroke({ width: 1.2, color: C.line }), t);
      this.ringC.addChild(c);
      this.ring.push({ x, y, r: 27 * k, key }); hide(x, y + 6 * k, 54 * k, 66 * k);
    };
    /** Bảng mô tả bên có nhiều chỗ hơn: phải hoặc trái vòng nút. */
    const info = (title: string, text: string, o: { x: number; y: number }, reach: number) => {
      const box = new Container(), name = txt(title, 17, C.gold);
      const bl = plain(text, 11, C.armor, { wordWrap: true, wordWrapWidth: 184, align: 'center' });
      const bh = 34 + bl.height, bg = panel(208, bh);
      name.y = -bh / 2 + 15; bl.anchor.set(0.5, 0); bl.y = -bh / 2 + 26;
      box.addChild(bg, name, bl);
      box.scale.set(k);
      const right = o.x < (a0.x + a1.x) / 2, bx = o.x + (right ? 1 : -1) * (D * reach + 138 * k);
      box.position.set(bx, Math.max(a0.y + (bh / 2 + 56) * k, Math.min(a1.y - (bh / 2 + 8) * k, o.y)));
      this.ringC.addChild(box); hide(box.x, box.y, 208 * k, bh * k, true);
    };
    const roads = (color: number) => {
      for (const p of this.ctx.paths) {
        p.pts.length && r.moveTo(p.pts[0].x, p.pts[0].y);
        for (const q of p.pts) r.lineTo(q.x, q.y);
        r.stroke({ width: this.ctx.level.roadWidth, color, alpha: 0.32, join: 'round' });
      }
    };
    const hintLine = (s: string) => { const h = txt(s, 15); const L = box.l + (this.portraits.length > 2 ? 130 : 8) * k, w = box.r - 8 * k - L; h.scale.set(Math.min(k, (w - 26 * k) / h.width)); h.position.set((L + box.r - 8 * k) / 2, a0.y + 70 * k); this.ringC.addChild(new Graphics().poly(cut(h.width + 24 * k, 26 * k, 6 * k, h.x, h.y)).fill({ color: 0x1c1b1e, alpha: 0.85 }), h); };

    if (sel.k === 'slot') {
      const s = this.slotViewPos(sel.slot);
      g.ellipse(s.x, s.y, 30, 20).stroke({ width: 2.5, color: C.accent });
      if (sel.armed) {
        const def = T[sel.armed];
        rangeCircle(s.x, s.y, def.range ? towerStats(this.ctx, { type: sel.armed, level: 1 }).range : (def.rallyRange ?? 0), def.range ? C.accent : C.ice);
        const ghost = Art.towerIcon(sel.armed, Art.towerSpec(sel.armed).height);
        ghost.alpha = 0.55; ghost.position.set(s.x, s.y - Art.towerSpec(sel.armed).height / 2 + 10);
        this.ringC.addChild(ghost);
      }
      const list = towerKit(this.world, this.ctx), two = list.length <= 2, o = fit(s.x, s.y - 12, 100, 92, 100, two ? 92 : 140);
      // hai tháp thì nằm hai bên, nhiều hơn thì chia đều từ đỉnh
      const at = list.map((_, i) => { const a = (two ? 180 + i * 180 : list.length === 4 ? -135 + [0, 90, 270, 180][i] : -90 + i * 360 / list.length) * Math.PI / 180; return [Math.cos(a) * RX, Math.sin(a) * RY]; });
      frame(o);
      list.forEach((type, i) => btn(o.x + at[i][0], o.y + at[i][1], type, sel.armed === type, this.world.gold >= buildCost(this.ctx, type), c => c.addChild(Art.towerIcon(type, 44)), `${buildCost(this.ctx, type)}`));
      if (sel.armed) {
        info(T[sel.armed].name, T[sel.armed].blurb ?? '', o, 1.2);
        this.towerCard(sel.armed, { type: sel.armed, level: 1 });
      }
    } else if (sel.k === 'act') {
      const A = sel.act, ok = this.world.gold >= A.cost, o = fit(A.x, A.y - 16, 100, 92, 100, 140), L = A.cmd.c === 'lamp' ? this.ctx.level.lamps![A.cmd.i] : null;
      if (L) rangeCircle(L.x, L.y, L.r, C.gold);
      btn(o.x, o.y - RY * 0.55, 'act', false, ok, c => c.addChild(Art.icon(A.cmd.c === 'unlock' ? 'lock' : A.cmd.c === 'lamp' ? 'storm' : 'no', 32, C.gold)), A.cost ? `${A.cost}` : 'Đóng');
      info(A.title, A.text, o, 0.75);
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
      const nextUp = sel.armed === 'upgrade' ? { type: t.type, level: t.level + 1 } : sel.armed?.startsWith('form.') ? { type: t.type, level: 4, form: sel.armed.slice(5) } : sel.armed?.startsWith('skill.') && t.skills[+sel.armed.slice(6)] < 3 ? { ...t, skills: t.skills.map((v, i) => v + (i === +sel.armed!.slice(6) ? 1 : 0)) } : undefined;
      if (def.range) {
        const R = towerStats(this.ctx, t).range, N = nextUp ? towerStats(this.ctx, nextUp).range : R;
        rangeCircle(s.x, s.y, R); if (N > R + 0.5) rangeNext(s.x, s.y, N);
      } else rangeCircle(s.x, s.y, def.rallyRange ?? 0, C.ice);
      this.towerCard(t.type, t, nextUp);
      if (def.soldiers) g.ellipse(t.rally.x, t.rally.y, 12, 6).stroke({ width: 2.5, color: C.ice });
      g.ellipse(s.x, s.y, 30, 20).stroke({ width: 2.5, color: C.accent });
      const o = fit(s.x, s.y - 16, 100, 92, 100, 140), form = t.level > 3 ? def.forms?.[t.form] : undefined;
      frame(o, form ? FORM_COLOR[t.form] : C.accent);
      const side = (i: number) => ({ x: o.x + (i ? 1 : -1) * RX * 0.72, y: o.y - RY * 0.72 });
      if (t.level === 3 && this.ctx.level.maxTowerLevel > 3 && def.forms) {
        const cost = upgradeCost(this.ctx, t);
        Object.entries(def.forms).forEach(([f, F], i) => btn(side(i).x, side(i).y, 'form.' + f, sel.armed === 'form.' + f, this.world.gold >= cost, c => c.addChild(Art.towerIcon(t.type, 38, 4, f)), `${cost}`));
        const a = sel.armed?.startsWith('form.') ? def.forms[sel.armed.slice(5)] : undefined;
        if (a) info(a.name, `${a.blurb}\n${a.skills.map(s => '• ' + s.name + ': ' + s.blurb).join('\n')}`, o, 1.2);
      } else if (form) {
        form.skills.forEach((S, i) => {
          const cost = skillCost(this.ctx, t, i), lv = t.skills[i];
          btn(side(i).x, side(i).y, 'skill.' + i, sel.armed === 'skill.' + i && cost > 0, !cost || this.world.gold >= cost, c => {
            c.addChild(Art.icon(S.icon as IconId, 30, FORM_COLOR[t.form]));
            const pips = new Graphics(); for (let j = 0; j < 3; j++) pips.rect(-13 + j * 9, -22, 7, 4).fill(j < lv ? C.gold : 0x4a463f); c.addChild(pips);
          }, cost ? `${cost}` : 'Tối đa');
        });
        const a = sel.armed?.startsWith('skill.') ? form.skills[+sel.armed.slice(6)] : undefined;
        if (a) info(a.name, a.blurb, o, 1.2);
      } else if (t.level < this.ctx.level.maxTowerLevel) {
        const cost = upgradeCost(this.ctx, t);
        btn(o.x, o.y - RY, 'upgrade', sel.armed === 'upgrade', this.world.gold >= cost, c => c.addChild(Art.icon('upgrade', 38)), `${cost}`);
      } else {
        const m = txt('Cấp cao\nnhất ở đây', 11, C.muted, { align: 'center' }); m.scale.set(k); m.position.set(o.x, o.y - RY); this.ringC.addChild(new Graphics().poly(cut(74 * k, 32 * k, 7 * k, o.x, o.y - RY)).fill({ color: 0x1c1b1e, alpha: 0.95 }).stroke({ width: 1.5 * k, color: C.line }), m);
      }
      btn(o.x, o.y + RY, 'sell', sel.armed === 'sell', true, c => c.addChild(Art.icon('sell', 34)), `+${sellValue(this.ctx, t)}`);
      if (def.soldiers) btn(o.x - RX * 0.98, o.y + RY * 0.5, 'rally', false, true, c => c.addChild(Art.icon('rally', 34, C.ice)), 'Tập kết');
    } else if (sel.k === 'drop') {
      roads(C.accent); hintLine('Chạm lên đường để thả lính');
    } else if (sel.k === 'ult') {
      const h = this.world.heroes.find(h => h.id === sel.id)!, U = this.ctx.heroes[h.type].ult!;
      const road = U.kind === 'wall' || U.kind === 'strike';
      if (road) roads(U.kind === 'wall' ? C.ice : C.laser);
      if (U.kind === 'line' && h.respawnAt === 0) r.ellipse(h.x, h.y, U.half!, U.half! * this.ctx.rules.groundSquash).fill({ color: C.laser, alpha: 0.07 }).stroke({ width: 2, color: C.laser, alpha: 0.7 });
      hintLine(`${U.name}: chạm ${U.kind === 'rain' ? 'chỗ muốn dội đạn' : U.kind === 'line' ? `hướng muốn chém` : road ? 'lên đường' : 'bất kỳ đâu để tung'}`);
    } else if (sel.k === 'item') {
      const def = DATA.items.find(i => i.id === sel.id)!;
      hintLine(`${def.name}: ${def.desc}. ${def.point ? 'Chạm chỗ muốn bắn' : 'Chạm nút lần nữa để dùng'}`);
    } else if (sel.k === 'wave') {
      const w = this.world;
      const idx = w.wave.started;
      const groups = this.ctx.level.waves[idx];
      if (!groups) return;
      const lines = [this.waveName(idx + 1)];
      for (const gr of groups) lines.push(`${gr.count} ${this.ctx.enemies[gr.enemy].name}${this.ctx.paths.length > 1 && !this.ctx.level.shift && !this.ctx.level.crane ? ` · lối ${this.live.roadName(gr.path ?? 0)}` : ''}`);
      const bonus = earlyBonus(this.ctx, w);
      lines.push(bonus > 0 ? `Chạm lần nữa: gọi sớm, +${bonus} vàng` : 'Chạm lần nữa để gọi');
      const ts = lines.map((l, i) => plain(l, i === 0 ? 14 : 12, i === 0 || i === lines.length - 1 ? C.gold : C.armor));
      const bw = Math.max(...ts.map(t => t.width)) + 28, hgt = lines.length * 18 + 18;
      const c = new Container(), bg = panel(bw, hgt); bg.position.set(bw / 2, hgt / 2); c.addChild(bg);
      ts.forEach((t, i) => { t.anchor.set(0, 0.5); t.position.set(14, 18 + i * 18); c.addChild(t); });
      const b = this.waveBtns.find(b => b.c.visible) ?? this.waveBtns[0];
      c.scale.set(k); c.position.set(b.c.x + (32 + bw + 8) * k > a1.x ? b.c.x - (32 + bw) * k : b.c.x + 32 * k, Math.max(a0.y + 56 * k, Math.min(b.c.y - 10, a1.y - (hgt + 8) * k)));
      this.waveTip.addChild(c);
    }
  }

  /** Thẻ số liệu của tháp đang chọn; sắp nâng cấp thì ghi số cũ → số mới. */
  private towerCard(type: string, t: { type: string; level: number; form?: string; skills?: number[] }, next?: { type: string; level: number; form?: string; skills?: number[] }) {
    const s = this.deps.screen, k = s.ui, def = this.ctx.towers[type], a = towerStats(this.ctx, t), b = next ? towerStats(this.ctx, next) : a;
    const num = (n: number) => (n < 10 ? n.toFixed(1).replace('.0', '').replace('.', ',') : `${Math.round(n)}`);
    const to = (x: string, y: string) => (x === y ? x : `${x} → ${y}`);
    const pace = (i: number) => (i <= 0.3 ? 'Rất nhanh' : i <= 1.05 ? 'Nhanh' : i <= 2.5 ? 'Vừa' : 'Chậm'), dmg = (q: typeof a) => num(q.damage) + (def.drones ? ` × ${q.droneCount * q.bombCount} bom` : '');
    const rows: [string, string][] = def.soldiers
      ? [['MÁU LÍNH', to(num(a.soldierHp), num(b.soldierHp))], ['ĐÁNH MỖI GIÂY', to(num(a.soldierDps), num(b.soldierDps))], ['HỒI LÍNH', to(`${num(a.respawn)}s`, `${num(b.respawn)}s`)]]
      : [['SÁT THƯƠNG', to(dmg(a), dmg(b))], ['NHỊP', to(pace(a.interval), pace(b.interval))], ['TẦM', to(num(a.range), num(b.range))]];
    const form = t.level > 3 && t.form ? def.forms?.[t.form] : undefined, nf = next && next.level > 3 && next.form ? def.forms?.[next.form] : undefined;
    const name = plain(form ? form.name : `${def.name} · cấp ${t.level}${nf ? ` → ${nf.name}` : next && next.level !== t.level ? ` → ${next.level}` : ''}`, 14, C.gold, { fontWeight: '700' });
    const cols = rows.map(([l, v]) => ({ l: plain(l, 9, C.muted, { fontWeight: '700' }), v: plain(v, 12.5, v.includes('→') ? C.gold : C.armor, { fontWeight: '700' }) }));
    const w = cols.map(c => Math.max(c.l.width, c.v.width) + 18), W = Math.max(w.reduce((x, y) => x + y, 0), name.width + 20) + 46, H = 54, c = this.cardC;
    c.addChild(new Graphics().poly(cut(W, H, 9, 0, 2)).fill({ color: 0x000000, alpha: 0.4 }).poly(cut(W, H, 9)).fill({ color: 0x1c1b1e, alpha: 0.94 }).stroke({ width: 1.6, color: C.line }));
    const pic = Art.towerIcon(type, 42, next?.level ?? t.level, next?.form ?? t.form ?? ''); pic.position.set(-W / 2 + 25, 0); c.addChild(pic);
    name.anchor.set(0, 0.5); name.position.set(-W / 2 + 50, -15); c.addChild(name);
    let x = -W / 2 + 50;
    cols.forEach((q, i) => { q.l.anchor.set(0, 0.5); q.v.anchor.set(0, 0.5); q.l.position.set(x, 2); q.v.position.set(x, 15); x += w[i]; c.addChild(q.l, q.v); });
    // tháp ở nửa dưới thì thẻ nằm trên, nửa trên thì thẻ nằm dưới, khỏi đè vòng nút
    const p = this.slotViewPos((this.sel as { slot: number }).slot), low = this.worldC.y + p.y * this.worldC.scale.x > s.LH * 0.5;
    const st = strips(s, Math.min(2, this.world.heroes.length), !!this.ctx.level.ults, this.world.items.length), gapR = Math.min(st.right, s.LW - s.safe.r) - 8;
    // dưới đáy: lọt khe bên phải hàng nút thì nằm đó, không thì nằm trên hàng nút, về phía xa tháp; đừng đè nút nào
    const row = low || W * k <= gapR - st.left - 8, L = low ? s.safe.l + 290 * k * HUD_Z : row ? st.left + 8 : s.safe.l + 8, R = low ? s.LW - s.safe.r - 128 * k * HUD_Z : row ? gapR : s.LW - s.safe.r - 8, q = Math.min(k, (R - L) / W);
    c.scale.set(q);
    const busy = low && (this.bossC.visible || !!this.tip);
    const far = this.worldC.x + p.x * this.worldC.scale.x < s.LW / 2 ? R - W / 2 * q : L + W / 2 * q;
    c.position.set(row ? (low ? (L + R) / 2 : L + W / 2 * q) : far, low ? s.safe.t + 8 + (busy ? (this.tip ? 62 : 32) * k : 0) + H / 2 * q : row ? s.LH - rowLift(s.safe.b) - 8 - H / 2 * q : st.top - 4 - H / 2 * q);
    this.cover.push({ x: c.x - W / 2 * q, y: c.y - H / 2 * q, w: W * q, h: H * q, solid: true });
  }

  /** Trợ năng: trạng thái của địch bằng hình thay vì chỉ bằng màu. Vuông là giáp, tròn là khiên, lục giác là cách điện; dấu hoa thị là lạnh, ngọn lửa là cháy, chữ V là nứt giáp. */
  private drawMarks(e: World['enemies'][number], x: number, y: number) {
    const w = this.world, d = defenceOf(this.ctx, e), g = this.markG, on: ((cx: number) => void)[] = [], ink = { width: 1, color: C.ink }, white = 0xffffff;
    if (d.armor >= 0.2) on.push(c => g.rect(c - 4.6, y - 4.6, 9.2, 9.2).fill(white).stroke(ink));
    if (e.shield > 0) on.push(c => g.circle(c, y, 4.6).fill(C.ink).stroke({ width: 2.4, color: white }));
    if (d.insulated) on.push(c => g.poly([c - 5.6, y, c - 2.8, y - 4.9, c + 2.8, y - 4.9, c + 5.6, y, c + 2.8, y + 4.9, c - 2.8, y + 4.9]).fill(white).stroke(ink));
    if (w.time < e.slowUntil || w.time < e.freezeUntil) on.push(c => { for (const o of [{ width: 4, color: C.ink }, { width: 1.9, color: white }]) { for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + Math.PI / 6; g.moveTo(c - Math.cos(a) * 5.8, y - Math.sin(a) * 5.8).lineTo(c + Math.cos(a) * 5.8, y + Math.sin(a) * 5.8); } g.stroke(o); } });
    if (w.time < e.burnUntil) on.push(c => g.poly([c, y - 7, c + 4.8, y + 1.2, c + 2.8, y + 5.2, c - 2.8, y + 5.2, c - 4.8, y + 1.2]).fill(white).stroke(ink));
    if (w.time < e.crackUntil) on.push(c => { for (const o of [{ width: 4.4, color: C.ink }, { width: 2.2, color: white }]) g.moveTo(c - 5, y - 4.5).lineTo(c, y + 4.5).lineTo(c + 5, y - 4.5).stroke(o); });
    on.forEach((f, i) => f(x + (i - (on.length - 1) / 2) * 13));
  }

  // ---------------- hiệu ứng ----------------

  private ringFx(x: number, y: number, r: number, color: number) { ringBits(this.bits, x, y, r * 1.6, 0.35, color, 0.9); }
  private textFx(x: number, y: number, s: string, color: number, size: number) {
    const t = txt(s, size * 0.88, color);
    t.position.set(x, y);
    this.fxC.addChild(t); this.fx.push({ g: t, life: 0.9, max: 0.9, vy: -32 });
  }
  private spawnMarker(x: number, y: number) { this.ringFx(x, y, 16, C.accent); }

  private updateFx(dt: number, realDt: number) {
    // giảm chớp: mọi lớp sáng cộng dồn chỉ còn một phần ba
    const soft = settings.calm ? 0.33 : 1; for (const c of [this.bits.add, this.live.bits.add, this.zoneAir]) c.alpha = soft; this.beamG.alpha = settings.calm ? 0.55 : 1;
    // chữ chạy theo giờ thật để còn thấy khi trận khựng lại
    this.fx = this.fx.filter(f => {
      f.life -= realDt;
      if (f.life <= 0) { f.g.destroy(); return false; }
      if (f.pop) { const q = (f.max - f.life) / 0.14; f.g.scale.set(q < 1 ? 0.5 + 0.8 * q : Math.max(1, 1.3 - (q - 1) * 0.3)); }
      f.g.y += f.vy * realDt; f.g.alpha = Math.min(1, f.life / f.max * 2);
      return true;
    });
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const r = this.trails[i]; r.t += dt; const u = Math.min(1, r.t / r.life);
      r.s.position.set(r.x1 + (r.x2 - r.x1) * u, r.y1 + (r.y2 - r.y1) * u);
      if (r.heavy && dt > 0 && u < 1) { this.bits.put('fx', 'khoi', r.s.x, r.s.y, false, { life: 0.5, from: 0.14, to: 0.4, alpha: 0.5, tint: 0xe8dcc6, vy: -6, rot: Math.random() * 6 }); this.bits.put('fx', 'quang', r.s.x, r.s.y, true, { life: 0.2, from: 0.3, to: 0.08, tint: 0xff9a3c }); }
      if (u >= 1) { if (r.heavy) heavyHit(this.bits, r.x2, r.y2, r.y2 + 12, r.dir); else impact(this.bits, r.x2, r.y2, r.dir); r.s.removeFromParent(); this.trailPool.push(r.s); this.trails.splice(i, 1); }
    }
    if (dt > 0) this.flyers = this.flyers.filter(f => {
      if ((f.wait -= dt) > 0) return true;
      f.t += dt; const u = Math.min(1, f.t / f.life);
      f.s.position.set(f.x1 + (f.x2 - f.x1) * u, f.y1 + (f.y2 - f.y1) * u - Math.sin(u * Math.PI) * f.arc);
      if (u < 1) { tail(this.bits, f.kind, f.s.x, f.s.y); return true; }
      f.s.destroy(); f.done(); return false;
    });
    this.scorch = this.scorch.filter(c => { c.t += dt; c.s.alpha = Math.min(1, (6 - c.t) / 2) * 0.8; if (c.t < 6) return true; c.s.destroy(); return false; });
    this.beams = this.beams.filter(b => (b.life -= dt) > 0);
    this.zaps = this.zaps.filter(z => (z.life -= dt) > 0);
    for (const z of this.zaps) { const al = Math.min(1, z.life * 9) * (0.7 + Math.random() * 0.3); for (const [wd, a, col] of [[9, 0.22, VOLT], [4, 0.6, VOLT], [1.6, 1, 0xffffff]]) { this.beamG.moveTo(z.pts[0].x, z.pts[0].y); for (const p of z.pts) this.beamG.lineTo(p.x, p.y); this.beamG.stroke({ width: wd * z.w, color: col, alpha: a * al, join: 'round', cap: 'round' }); } }
    for (const [id, r] of this.rays) {
      r.life -= dt; const t = this.world.towers.find(t => t.id === id), v = t && this.towerViews.get(id), f = this.enemyViews.get(r.target);
      if (r.life <= 0 || !t || !v || !f) { this.rays.delete(id); continue; }
      const spec = Art.towerSpec(t.type), base = this.slotViewPos(t.slot), y2 = f.ly + this.midY(r.target);
      v.art.aim = Math.atan2((y2 - (base.y + spec.aimY)) / spec.aimSquash, f.lx - base.x);
      const m = v.art.muzzle?.() ?? { x: 0, y: spec.aimY }, x1 = base.x + m.x * TOWER_Z, y1 = base.y + m.y * TOWER_Z, h = r.heat, col = h > 0.75 ? 0xffc24a : C.laser, wob = 1 + Math.sin(this.clock * 50) * 0.12;
      for (const [wd, a, cl] of [[10, 0.2, col], [4.5, 0.65, col], [1.8, 1, 0xffffff]]) this.beamG.moveTo(x1, y1).lineTo(f.lx, y2).stroke({ width: wd * (0.55 + h * 1.1) * wob, color: cl, alpha: a, cap: 'round' });
      if (Math.random() < dt * (10 + h * 30)) { sparks(this.bits, f.lx, y2, 1, 120, h > 0.75 ? 0xffd890 : 0xa8ffe4); glowAt(this.bits, f.lx, y2, 9 + h * 14, 0.12, col, 0.8); }
      if (Math.random() < dt * 8) f.art.hit();
    }
    this.bits.update(this.ended ? realDt : dt);
  }

  /** "Đợt 3/10"; Vô Tận thì không có số cuối. */
  private waveName(n: number) { return this.mode === 'endless' ? `Đợt ${n}` : `Đợt ${n}/${this.ctx.level.waves.length}`; }

  private updateHud(dt: number) {
    const w = this.world;
    if (this.portraits.length < w.heroes.length) this.syncPortraits();
    this.livesT.text = `${w.lives}`;
    this.goldT.text = `${w.gold}`; this.goldT.scale.set(1); if (this.goldT.width > 44) this.goldT.scale.set(44 / this.goldT.width);
    this.waveT.text = this.ctx.level.maxTowers ? `Tháp ${w.towers.length}/${this.ctx.level.maxTowers}` : this.waveName(Math.max(1, w.wave.started));
    if (this.livesT.scale.x > 1) this.livesT.scale.set(Math.max(1, this.livesT.scale.x - dt * 2));
    for (const p of this.portraits) {
      const h = w.heroes.find(x => x.id === p.id)!;
      const sel = this.sel.k === 'hero' && this.sel.id === h.id;
      const dead = h.respawnAt > 0;
      p.ring.clear();
      p.ring.poly(cut(52, 52, 11)).fill({ color: sel ? C.accent : 0x1c1b1e, alpha: sel ? 1 : 0.8 });
      const hw = 40 * (dead ? 0 : h.hp / h.maxHp);
      p.ring.rect(-21, 26, 42, 6).fill(0x0f0e10); if (hw > 0) p.ring.rect(-20, 27, hw, 4).fill(h.hp / h.maxHp > 0.3 ? C.hp : C.red);
      p.por.alpha = dead ? 0.4 : 1;
      p.t.text = dead ? `${Math.ceil(h.respawnAt - w.time)}` : '';
    }
    for (const b of this.ultBtns) {
      const h = w.heroes.find(x => x.id === b.id)!, left = h.ultAt - w.time, ready = left <= 0, on = this.sel.k === 'ult' && this.sel.id === h.id;
      b.g.clear();
      b.g.poly(cut(50, 50, 10, 0, 3)).fill({ color: 0x000000, alpha: 0.4 }).poly(cut(50, 50, 10)).fill(on ? 0xf09a1e : 0x262528).stroke({ width: 2, color: ready ? C.gold : C.line });
      if (!ready) { const f = Math.min(1, left / ultCooldown(this.ctx, h.type)); b.g.rect(-23, 23 - 46 * f, 46, 46 * f).fill({ color: 0x000000, alpha: 0.5 }); }
      b.c.children[1].alpha = ready ? 1 : 0.35; b.t.text = ready ? '' : `${Math.ceil(left)}`;
    }
    this.syncItems();
    // chỉ nút nào bị vòng nút hoặc bảng mô tả đè lên mới mờ đi
    for (const b of this.uiBtns) if (b.view.parent !== this.hudTR) b.view.alpha += ((this.covered(b) ? 0.07 : 1) - b.view.alpha) * Math.min(1, dt * 14);
    // Thả Dù
    const unlocked = dropUnlocked(w, this.ctx);
    this.dropBtn.visible = unlocked;
    if (unlocked) {
      const ready = dropReady(w, this.ctx);
      const g = this.dropG;
      di0(this.dropBtn, ready);
      g.clear();
      g.poly(cut(50, 50, 10, 0, 3)).fill({ color: 0x000000, alpha: 0.4 });
      g.poly(cut(50, 50, 10)).fill(this.sel.k === 'drop' ? 0xf09a1e : 0x262528).stroke({ width: 2, color: ready ? C.accent : C.line });
      if (!ready) {
        const frac = Math.max(0, (w.drop.readyAt - w.time) / dropCooldown(this.ctx));
        g.rect(-23, 23 - 46 * frac, 46, 46 * frac).fill({ color: 0x000000, alpha: 0.5 });
      } else if (this.tip?.point === 'drop') g.poly(cut(58 + Math.sin(this.clock * 6) * 4, 58 + Math.sin(this.clock * 6) * 4, 12)).stroke({ width: 2.5, color: C.accent });
      this.dropT.text = ready ? '' : `${Math.max(1, Math.ceil(w.drop.readyAt - w.time))}`;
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

  private keep() { perf.save(); if (!this.ctx.level.test) saveBattle(this.world); }

  private pauseAndSave() {
    if (this.ended) return;
    this.keep();
    if (!this.paused && !this.overlay.active) { this.paused = true; this.showPause(); }
  }

  private showPause() {
    this.sel = { k: 'none' };
    this.keep();
    const m = this.meta;
    this.overlay.card({
      title: 'Tạm dừng', text: `${this.mode ? MODES[this.mode].name + ' · ' : ''}${this.ctx.level.name} · ${this.waveName(Math.max(1, this.world.wave.started)).toLowerCase()} · đã lưu`,
      buttons: [
        { label: 'Tiếp tục', onTap: () => { this.overlay.close(); this.paused = false; audio.suspend(false); } },
        { label: 'Cài đặt', color: C.panelHi, onTap: () => { const big = m.settings.big; settingsCard(this.overlay, m, () => { if (m.settings.big !== big && !this.ctx.level.test) { this.keep(); this.deps.reload(); } else this.showPause(); }); } },
        ...(this.mode === 'endless' ? [{ label: 'Rút quân, tính điểm', color: C.panelHi, onTap: () => { this.overlay.close(); this.paused = false; this.finish('lose'); } }] : []),
        ...(this.lessonIds().length ? [{ label: 'Xem lại cơ chế', color: C.panelHi, onTap: () => this.lessons(false, () => this.showPause()) }] : []),
        { label: 'Chơi lại', color: C.panelHi, onTap: () => { clearBattle(); this.deps.restart(); } },
        { label: 'Về bản đồ', color: C.panelHi, onTap: () => { this.keep(); this.deps.toMap(); } },
      ],
    });
  }

  // ---------------- kết thúc: chấm sao ----------------

  private resultSpec: { won: boolean; stars: number; t: number; shown: number; btns: Btn[]; root: Container; starViews: Container[]; reclaim: number } | null = null;
  private result: BattleResult | null = null;

  private caRes?: CaResult; private cores = 0; private held = 0; private newBest = false;
  private fresh: { name: string; cores: number }[] = [];
  private exp = 0; private ups: string[] = []; private loot: Drop | null = null; private got: Spoils | null = null;
  private finish(res: 'win' | 'lose') {
    if (this.ended) return;
    this.ended = true; perf.save(); this.radio.clear();
    this.sel = { k: 'none' };
    this.tip = null; this.refreshTip();
    clearBattle();
    const id = this.ctx.level.id, test = this.ctx.level.test, m = this.meta, mode = this.mode;
    this.world.result ??= res;
    const stars = res === 'win' && !mode ? starsFor(this.ctx.rules, this.world.lives) : 0;
    const prev = m.levels[id] ?? { stars: 0, bestLives: 0, wins: 0, diff: -1 };
    const firstWin = res === 'win' && !mode && prev.wins === 0;
    const diff = this.world.diff;
    if (!test && mode === 'endless') {
      // số đợt đã dọn xong; mỗi năm đợt một Lõi
      this.held = Math.max(0, this.world.wave.started - (res === 'win' ? 0 : 1)); this.newBest = this.held > (m.endless[id] ?? 0);
      if (this.newBest) m.endless[id] = this.held;
      this.cores = Math.floor(this.held / MODES.endless.coresEvery);
    } else if (mode === 'ca') { this.caRes = scoreCa(m, this.world); this.cores = this.caRes.cores; }
    else if (!test && mode && mode !== 'endless' && res === 'win') {
      const key = `${id}.${mode}`, fresh = !m.trials.includes(key);
      this.cores = fresh ? MODES[mode].cores : MODES[mode].again;
      if (fresh) m.trials.push(key);
    } else if (!test && res === 'win') {
      // Lõi Năng Lượng: 2 mỗi sao mới, thắng lại thì 1
      this.cores = Math.max(1, (stars - prev.stars) * 2);
      m.wins++;
      m.bestLives = Math.max(m.bestLives, this.world.lives);
      m.levels[id] = { stars: Math.max(prev.stars, stars), bestLives: Math.max(prev.bestLives, this.world.lives), wins: prev.wins + 1, diff: Math.max(prev.diff, diff) };
    }
    if (!test && !mode) {
      // EXP chia đều cho người ra trận; boss rơi một món, ghi vào kho ngay nên thoát ra vào lại không đổi được
      const n = this.ctx.level.waves.length, team = this.world.heroes.map(h => h.type), ids = [...new Set([...Object.keys(m.exp), ...team])], was = ids.map(q => heroLevel(m, q));
      this.exp = res === 'win' ? winExp(id, firstWin) : Math.floor(GROWTH.gain.lose * Math.max(0, this.world.wave.started - 1) / n);
      grant(m, this.exp, team, res === 'win' ? joinedBy(id) : []);
      let s = this.world.rng; if (res === 'win') this.loot = roll(m, id, diff, firstWin, () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; });
      if (res === 'win') { const q = spoils(m, id, diff, prev.diff); this.got = q.got; this.loot ??= q.drop; }
      const up = ids.map((q, i) => ({ q, a: was[i], b: heroLevel(m, q) })).filter(u => u.b > u.a);
      this.ups = up.filter(u => team.includes(u.q)).map(u => `${this.ctx.heroes[u.q].name} lên cấp ${u.b}`);
      if (this.loot && this.loot.out !== 'parts' && !m.seen.includes(NEW_GEAR + this.loot.m)) m.seen.push(NEW_GEAR + this.loot.m);
      if (!m.seen.includes(FRESH) && (this.loot && this.loot.out !== 'parts' || up.some(u => GROWTH.pickAt.some(p => p > u.a && p <= u.b)))) m.seen.push(FRESH);
    }
    if (!test) { m.cores += this.cores; addBattle(m, this.world, this.ctx.level); this.fresh = claim(m); }
    if (!test) saveMeta(this.meta);
    this.result = { levelId: id, won: res === 'win', stars, firstWin, prevStars: prev.stars, ...(mode ? { mode } : {}) };
    if (res === 'win') { this.map.lightBeacon(); audio.play('win'); }
    else audio.play('lose');
    audio.music('off');
    const R = this.ctx.rules.reclaim[this.ctx.level.boss ? 'boss' : 'normal'];
    const reclaim = stars > 0 ? R[stars - 1] - (prev.stars > 0 ? R[prev.stars - 1] : 0) : 0;
    setTimeout(() => {
      if (this.dead) return;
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
    const sad = r.won ? undefined : this.tale.lose?.[0], sadT = sad && plain(`${speakerName(sad.who)}: ${sad.text}`, 13, C.gold, { wordWrap: true, wordWrapWidth: 264, align: 'center' });
    const deep = this.mode === 'endless', shift = this.caRes, trial = this.mode && !deep && !shift, got = this.fresh.length, w = got ? 330 : 300, h = (shift ? 244 : deep ? 176 : trial && r.won ? 196 : r.won ? 232 : sadT ? 206 + Math.max(34, Math.ceil(sadT.height)) : 190) + (got ? 24 : 0) + (r.won && this.exp ? 20 : 0) + (this.loot ? (this.ctx.level.boss ? 64 : 48) : r.won && this.got?.piece ? 22 : 0);
    box.addChild(panel(w, h, 0x1c1b1e, r.won ? C.accent : C.red));
    const title = txt(deep ? `Giữ được ${this.held} đợt` : r.won ? (shift ? 'Xong ca!' : trial ? 'Xong thử thách!' : 'Giữ được trạm!') : 'Mất trạm', 28, r.won ? C.gold : C.armor);
    title.position.set(0, -h / 2 + 30);
    box.addChild(title);
    if (shift) drawCaResult(box, shift, this.ctx.level.name, w, -h / 2);
    else if (deep || trial && r.won) {
      const best = this.meta.endless[this.ctx.level.id] ?? 0;
      const a = txt(deep ? `Hạ ${this.world.stats.kills} địch · ${this.newBest ? 'kỷ lục mới' : `kỷ lục ${best} đợt`}` : `${MODES[this.mode as Trial].name} · ${this.ctx.level.name}`, 14, deep && this.newBest ? C.gold : C.armor); a.position.set(0, -h / 2 + 66); box.addChild(a);
      if (!deep) { const bd = Art.icon(this.mode as Trial, 44); bd.position.set(0, -h / 2 + 98); box.addChild(bd); }
      const c = txt(this.cores ? `+${this.cores} Lõi Năng Lượng` : `Mỗi ${MODES.endless.coresEvery} đợt được 1 Lõi Năng Lượng`, 15, C.ice); c.position.set(0, -h / 2 + (deep ? 94 : 132)); box.addChild(c);
    } else if (r.won) {
      for (let i = 0; i < 3; i++) {
        const slot = Art.icon('star.empty', 52);
        slot.position.set((i - 1) * 58, -h / 2 + 82 - (i === 1 ? 8 : 0));
        box.addChild(slot);
        const st = Art.icon('star', 52);
        st.position.copyFrom(slot.position);
        st.visible = i < r.shown;
        box.addChild(st);
        r.starViews.push(st);
      }
      const info = txt(`Còn ${this.world.lives}/${this.ctx.level.lives} mạng · hạ ${this.world.stats.kills} địch${this.world.stats.reactions ? ` · Phản Ứng ${this.world.stats.reactions}` : ''}`, 13, C.armor);
      info.position.set(0, -h / 2 + 126);
      box.addChild(info);
      const lk = this.got?.parts ?? 0, loi = this.cores + (this.got?.cores ?? 0);
      if (r.reclaim > 0 || loi || lk) { const rc = fit(txt([r.reclaim > 0 ? `+${r.reclaim}% có điện` : '', loi ? `+${loi} Lõi` : '', lk ? `+${lk} linh kiện` : ''].filter(Boolean).join(' · '), 15, C.ice), w - 24); rc.position.set(0, -h / 2 + 147); box.addChild(rc); }
      if (this.exp) { const e = fit(txt([`+${this.exp} EXP`, ...this.ups].join(' · '), 13, C.gold), w - 24); e.position.set(0, -h / 2 + 168); box.addChild(e); }
      if (!this.loot && this.got?.piece) { const p = this.got.piece, t = fit(txt(`${GROWTH.gear[p.m].name}: ${p.n}/${GROWTH.farm.wins} lần thắng`, 13, C.armor), w - 24); t.position.set(0, -h / 2 + 188); box.addChild(t); }
      if (this.loot) {
        const q = this.loot, d = GROWTH.gear[q.m], y = -h / 2 + 202, ic = gearIcon(q.m, q.r, 42), nm = fit(txt(d.name, 15, RARITY[q.r]), 200);
        ic.position.set(-w / 2 + 44, y); nm.anchor.set(0, 0.5); nm.position.set(-w / 2 + 74, y - 9); box.addChild(ic, nm);
        const t = fit(plain(q.out === 'new' ? `Món mới · bậc ${GROWTH.rarity[q.r].name.toLowerCase()}` : q.out === 'up' ? `Lên bậc ${GROWTH.rarity[q.r].name.toLowerCase()} · +${q.parts} linh kiện` : `Đã có rồi, rã thành ${q.parts} linh kiện`, 12.5, C.armor), w - 90); t.anchor.set(0, 0.5); t.position.set(-w / 2 + 74, y + 10); box.addChild(t);
        if (this.ctx.level.boss) {
        const wait = (k: number, n: number) => Math.max(1, n - this.meta.luck[k]), sure = fit(plain(`Boss sau: chắc có tím trong ${wait(0, GROWTH.drop.purpleIn)} lần, cam trong ${wait(1, GROWTH.drop.orangeIn)} lần`, 11, C.muted), w - 28); sure.position.set(0, y + 32); box.addChild(sure);
        }
      }
    } else {
      const info = txt(`Thua ở đợt ${this.world.wave.started}/${this.ctx.level.waves.length} · hạ ${this.world.stats.kills} địch${this.exp ? ` · +${this.exp} EXP` : ''}`, 14, C.armor);
      info.position.set(0, -h / 2 + 62);
      box.addChild(info);
      let under = 0;
      if (sadT) {
        const line = sadT;
        line.position.set(0, -h / 2 + 78 + line.height / 2); box.addChild(line); under = line.y + line.height / 2 + 8;
      }
      const hint = plain(this.loseTip ??= this.loseHint(), 13, C.muted, { wordWrap: true, wordWrapWidth: 264, align: 'center' });
      hint.position.set(0, sad ? under + hint.height / 2 : -h / 2 + 94);
      box.addChild(hint);
    }
    if (got) { const t = txt(`Thành tựu: ${this.fresh.slice(0, 2).map(a => a.name).join(', ')}${got > 2 ? ` và ${got - 2} món nữa` : ''} · +${this.fresh.reduce((a, q) => a + q.cores, 0)} Lõi`, 12, C.gold); t.scale.set(Math.min(1, (w - 24) / t.width)); t.position.set(0, h / 2 - 62); box.addChild(t); }
    const ready = !r.won || r.shown >= r.stars;
    if (ready) {
      const labels = r.won ? [['Tiếp tục', C.accent], ['Chơi lại', C.panelHi]] : [['Thử lại', C.accent], ['Về bản đồ', C.panelHi]];
      labels.forEach(([label, color], i) => {
        const b = makeButton(label as string, 124, 38, color as number, 16);
        b.view.position.set((i - 0.5) * 134, h / 2 - 30);
        box.addChild(b.view);
        r.btns.push({ view: b.view, hit: () => hitRect(s, b.view, 136, 44), onTap: () => this.resultTap(i) });
      });
    }
    r.root.addChild(dim, box);
  }

  private loseTip?: string;
  private loseHint() {
    const w = this.world;
    const boss = w.enemies.find(e => e.boss); if (boss) return (tutorial.lose as Record<string, string>)[boss.type];
    if (this.mode === 'ration') return `Mẹo: chỉ ${this.ctx.level.maxTowers} tháp nên dồn vàng nâng cấp, đừng dàn mỏng.`;
    if (this.mode === 'red') return 'Mẹo: có sẵn nhiều vàng, dựng đủ tháp rồi mới gọi đợt đầu.';
    const map = (tutorial.lose as Record<string, string>)[this.ctx.level.id]; if (map && Math.random() < 0.6) return map;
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
      buzz(25);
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
    // Thoại sau trận (lần đầu), thẻ mở khoá (lần thắng đầu), rồi về bản đồ hoặc chơi lại. Bấm Chơi lại cũng không mất phần nào.
    const go = () => { if (i === 1) this.deps.again(this.result!); else this.deps.toMap(this.result!); };
    r.root.destroy({ children: true });
    this.resultSpec = null;
    const id = this.ctx.level.id;
    const after = this.once('after'); if (after.length) this.told('after');
    this.overlay.dialogue(after, () => {
      const un = (story.unlocks as Record<string, Unlock | undefined>)[id];
      if (this.result!.firstWin && un && (un.towers.length || un.heroes.length)) Art.need(Art.sheetsOf([...un.towers.map((t: string) => 'tower.' + t), ...un.heroes.map((h: string) => 'hero.' + h)])).catch(() => {}).then(() => { if (!this.dead) this.unlockCards(un, go); });
      else go();
    });
  }

  /** Thẻ mở khoá: tháp mới bắn thử ngay trên thẻ, hero mới đứng chào. */
  private unlockCards(un: Unlock, done: () => void) {
    const items: (() => void)[] = [];
    for (const t of un.towers) {
      const def = this.ctx.towers[t];
      items.push(() => this.overlay.card({
        kicker: un.title.toUpperCase(), title: `Mở khoá: ${def.name}`, text: `${def.blurb ?? ''}${un.note && t === un.towers[0] ? `\n"${un.note}"` : ''}`,
        art: () => this.towerDemo(t),
        buttons: [{ label: 'Nhận', onTap: () => next() }], tapAnywhere: true,
      }));
    }
    for (const h of un.heroes) {
      const def = this.ctx.heroes[h];
      items.push(() => this.overlay.card({
        kicker: 'NHẬP ĐỘI', title: `${def.name} "${def.title}"`, text: (def.blurb ?? '') + (heroesOwned(loadMeta()).length > 2 ? '\nMuốn đổi người ra trận: nút Hero trên bản đồ.' : ''),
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
    const beam = new Graphics(); beam.blendMode = 'add'; view.addChild(beam);
    const laser = type === 'lasergun';
    const shard = Art.sheet('fx2').sprite('manhbang', false, view); shard.scale.set(shard.scale.x * 0.62); shard.visible = false;
    const every = type === 'drone' ? 1.9 : 1.3, flight = type === 'drone' ? 0.9 : laser ? 0.02 : 0.35;
    let t = every - 0.5, m = { x: 0, y: 0 }, coldT = 0;
    return {
      view, update: (dt: number) => {
        const was = t; t += dt; coldT -= dt;
        tw.aim = 0.2;
        if (t >= every) { t -= every; m = tw.fire({ x: 170, y: 0 }, flight); }
        if (was < flight && t >= flight) {
          foe.hit();
          if (type === 'drone') bombBlast(bits, 84, 8, 30); else if (laser) beamHit(bits, 84, -8); else { frostHit(bits, 84, -8); coldT = 0.8; }
        }
        beam.clear();
        if (laser && t < 0.16) for (const [wd, al, col] of [[8, 0.25, C.laser], [3.6, 0.8, C.laser], [1.4, 1, 0xffffff]]) beam.moveTo(-86 + m.x, 8 + m.y).lineTo(84, -8).stroke({ width: wd, color: col, alpha: al * (1 - t / 0.2), cap: 'round' });
        foe.setCold(coldT > 0);
        shard.visible = type === 'frozen' && t < flight;
        if (shard.visible) { const u = t / flight, y0 = 8 + m.y; shard.position.set(-86 + m.x + (170 - m.x) * u, y0 + (-8 - y0) * u); shard.rotation = Math.atan2(-8 - y0, 170 - m.x); }
        tw.update(dt); foe.update(dt); bits.update(dt);
      },
    };
  }
}
