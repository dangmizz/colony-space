// Bản đồ chọn màn: cả nước Việt Nam vẽ từ dữ liệu địa lý thật (tools/anh/ban_do.py, src/data/map.json).
// Hai mức xem: toàn cảnh (năm vùng, thành phố lớn, Hoàng Sa, Trường Sa) và một vùng (các màn của vùng). Chạm vùng thì máy quay bay vào.
// Sương độc phủ từng vùng, tan dần theo % tái chiếm của vùng đó. Boss vùng chưa hạ thì có quầng đỏ sau trạm.

import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { cut } from '../art/icons';
import { Art } from '../art/registry';
import { audio } from '../audio/audio';
import { DATA } from '../core/data';
import { heroesOwned, loadBattle, loadMeta, Meta, saveMeta, starsTotal, trueEnding } from '../save/save';
import type { BattleResult } from './battle';
import { Btn, C, fit, HEAD, panel, plain, txt, hitRect } from './draw';
import { drawPrep, prepMode } from './prep';
import { caOpen, caWaiting, drawCa } from './ca-truc';
import { drawCodex, SHEET, SheetHost } from './sheets';
import { drawHeroes, heroPage, newGear, newHeroes } from './hero-page';
import { drawUpgrades, freeStars } from './upgrade-page';
import { Mode, MODES, TRIALS } from '../core/modes';
import { MAP_FILES } from './needs';
import { updates } from './updates';
import { nut } from './kit';
import { FRESH, NEW_GEAR } from '../save/growth';
import { claim } from '../save/progress';
import type { Screen } from './screen';
import { UiScene } from './ui-scene';
import story from '../data/story.json';
import MAP from '../data/map.json';

type P = { x: number; y: number };
interface Region { at: number[]; view: number[]; fog: number[][] }
interface Place { n: string; sub?: string; at: number[]; big: number }
interface RegionText { name: string; boss?: string; soon?: boolean }
const REG = MAP.regions as Record<string, Region>, TEXT = story.map.regions as Record<string, RegionText>;
const RIDS = Object.keys(REG).map(Number);
const KX = MAP.cos * MAP.unit;
const geo = (a: number[]): P => ({ x: (a[0] - MAP.lon0) * KX, y: (MAP.lat1 - a[1]) * MAP.unit });
const MW = (MAP.lon1 - MAP.lon0) * KX, MH = (MAP.lat1 - MAP.lat0) * MAP.unit;
const NODES = Object.fromEntries(Object.entries(MAP.levels).map(([id, a]) => [id, geo(a)])) as Record<string, P>;
const chapterOf = (id: string) => DATA.levels[id].chapter ?? 1;
const levelsOf = (r: number) => DATA.levelOrder.filter(id => chapterOf(id) === r);
/** Đường dích dắc đi theo `base`: `amp` là độ lệch sang hai bên, `wave` là khoảng cách giữa hai lần bẻ. */
function zigzag(base: P[], amp: number, wave: number): P[] {
  const seg = base.slice(1).map((q, i) => Math.hypot(q.x - base[i].x, q.y - base[i].y)), all = seg.reduce((a, b) => a + b, 0), n = Math.max(3, Math.round(all / wave));
  return Array.from({ length: n + 1 }, (_, i) => {
    let s = all * i / n, j = 0; while (j < seg.length - 1 && s > seg[j]) s -= seg[j++];
    const p = base[j], q = base[j + 1], d = seg[j] || 1, off = i === 0 || i === n ? 0 : i % 2 ? amp : -amp;
    return { x: p.x + (q.x - p.x) * s / d - (q.y - p.y) / d * off, y: p.y + (q.y - p.y) * s / d + (q.x - p.x) / d * off };
  });
}
/** Vẽ một đường: phần đã đi (`done` 0…1) là vệt liền sáng, phần còn lại là chấm xám. */
function trail(g: Graphics, pts: P[], done: number, color: number, u: number) {
  const seg = pts.slice(1).map((q, i) => Math.hypot(q.x - pts[i].x, q.y - pts[i].y)), all = seg.reduce((a, b) => a + b, 0);
  const at = (s: number) => { let j = 0; while (j < seg.length - 1 && s > seg[j]) s -= seg[j++]; const t = s / (seg[j] || 1), p = pts[j], q = pts[j + 1]; return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }; };
  for (let s = all * done + 4 * u; s < all; s += 6 * u) { const p = at(s); g.circle(p.x, p.y, 1.3 * u).fill({ color: 0x9a948c, alpha: 0.85 }); }
  if (done <= 0) return;
  const head = at(all * done), run = () => { g.moveTo(pts[0].x, pts[0].y); let s = 0; for (let j = 0; j < seg.length && s + seg[j] < all * done; j++) { s += seg[j]; g.lineTo(pts[j + 1].x, pts[j + 1].y); } g.lineTo(head.x, head.y); };
  run(); g.stroke({ width: 4.6 * u, color: 0x14181a, alpha: 0.6, cap: 'round', join: 'round' });
  run(); g.stroke({ width: 2.2 * u, color, cap: 'round', join: 'round' });
  if (done < 1) g.circle(head.x, head.y, 6 * u).fill({ color, alpha: 0.35 }).circle(head.x, head.y, 3 * u).fill(0xfff2d8);
}
/** Điểm trung gian của đường nối vùng trước tới vùng này trên toàn cảnh: lên Cao Nguyên thì tránh huy hiệu vùng 5, ra Bắc men theo dải miền Trung, về Sài Gòn thì vòng ra biển cho khỏi đè. */
const VIA: Record<number, number[][]> = { 2: [[106.9, 10.05], [108.3, 11.4]], 4: [[107.3, 17], [105.7, 19.2]], 5: [[107.6, 20.2], [109.4, 17.4], [110.9, 14.6], [110.3, 11.6], [108.6, 10.4]] };
/** Như trên, cho hai màn cùng vùng: 13 sang 14 vòng xuống nam để khỏi đi xuyên qua màn 15. */
const BEND: Record<string, number[][]> = { level14: [[106.1, 20.35], [104.95, 20.8]] };
const ease = (k: number) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

/** Một vật đứng trên bản đồ nhưng giữ nguyên cỡ trên màn hình. */
interface Mark { c: Container; at: P; far: number; near: number; region?: number; level?: string; boss?: boolean;
  /** Khung chữ quanh điểm đặt (điểm ảnh) và độ ưu tiên: chữ nào đè lên chữ ưu tiên cao hơn thì nhường. */
  box?: { x: number; y: number; w: number; h: number }; rank?: number }

export class WorldMap extends UiScene {
  private sea = new Graphics();
  private world = new Container();
  private land = Art.picture('vietnam');
  private links = new Graphics();
  /** Đường nối năm vùng, chỉ thấy ở toàn cảnh. */
  private routes = new Graphics();
  /** Màn vừa mở mà đường chưa chạy tới: tạm vẽ như còn khoá. `trip`: đường đã chạy được mấy phần. */
  private coming = '';
  private trip = 0;
  private fogL = new Container();
  private fogs: { s: Sprite; r: number; x: number; y: number; ph: number }[] = [];
  private markL = new Container();
  private marks: Mark[] = [];
  private ranked: Mark[] = [];
  private hud = new Container();
  private reclaimBar = new Graphics();
  private reclaimT = txt('', 14);
  private starsT = txt('', 16);
  /** Vùng đang xem; 0 là cả nước. */
  region = 0;
  private cam = { x: MW / 2, y: MH / 2, h: MH };
  private from: { x: number; y: number; h: number } | null = null;
  /** Đang bay: giây đã qua, -1 là đứng yên. */
  panT = -1;
  private panDur = 0.8;
  private intro = false;
  private zoom = 0;
  /** Độ quang sương từng vùng, 0…1. */
  private clear: Record<number, number> = {};
  private reclaimShown = 0;
  private time = 0;
  private meta: Meta;
  private sheet: { c: Container; draw: (h: SheetHost) => void; hold: string[]; files: string[]; full: boolean; ticks: ((dt: number) => void)[] } | null = null;
  private sheetBtns: Btn[] = [];

  constructor(screen: Screen, private go: { play: (levelId: string, resume: boolean, mode?: Mode) => void; title: () => void }, result?: BattleResult) {
    super(screen);
    this.meta = loadMeta();
    this.land.width = MW; this.land.height = MH;
    this.world.addChild(this.land, this.fogL, this.routes, this.links);
    this.root.addChild(this.sea, this.world, this.markL, this.hud);
    this.mountOverlay();
    audio.music('map');
    this.makeFog();
    // bản lưu cũ đã đủ điều kiện thì nhận thành tựu ngay
    const got = claim(this.meta); if (got.length) saveMeta(this.meta);
    const r = reclaimOf(this.meta);
    this.reclaimShown = r;
    for (const i of RIDS) this.clear[i] = this.clearTo(i);
    if (result?.mode === 'ca') { this.region = 0; this.after = () => this.openCa(); }
    else if (result) {
      this.region = chapterOf(result.levelId);
      if (result.won && result.stars > result.prevStars) {
        // sương tan từ mức cũ tới mức mới
        const gain = reclaimGain(result.levelId, result.stars) - reclaimGain(result.levelId, result.prevStars);
        this.reclaimShown = Math.max(0, r - gain);
        this.clear[this.region] = Math.max(0, this.clear[this.region] - gain / this.full(this.region));
      }
      // vừa hạ boss vùng lần đầu: về toàn cảnh cho thấy vùng kế
      if (result.won && !result.prevStars && DATA.levels[result.levelId].boss) this.region = 0;
      // thắng lần đầu: đường nối chạy sáng tới trạm kế
      if (result.won && result.firstWin && !result.mode) this.coming = DATA.levelOrder[DATA.levelOrder.indexOf(result.levelId) + 1] ?? '';
    } else if (!this.meta.seen.includes('map.pan')) {
      // lần đầu: bay từ bắc vào nam rồi dừng ở vùng đầu tiên
      this.intro = true; this.region = 1; this.panDur = 4.2; this.panT = 0;
      this.meta.seen.push('map.pan'); saveMeta(this.meta);
    }
    this.drawLand();
    if (got.length) this.overlay.card({ kicker: 'THÀNH TỰU', title: got.length > 1 ? `${got.length} thành tựu mới` : got[0].name, text: `${got.slice(0, 4).map(a => a.name).join(', ')}${got.length > 4 ? '…' : ''}\n+${got.reduce((a, q) => a + q.cores, 0)} Lõi Năng Lượng. Xem ở Sổ tay.`, buttons: [{ label: 'Nhận', onTap: () => { this.overlay.close(); this.layout(); } }], tapAnywhere: true });
    if (result?.won && !result.mode && DATA.levels[result.levelId].finale) this.after = () => this.epilogue();
  }
  /** Việc làm khi lớp phủ đã đóng hết (sau thẻ thành tựu). */
  private after?: () => void; private rowW = 236;
  /** Lần đầu về bản đồ sau cái kết: An điểm danh các tàu. Chưa đủ sao thì nhắc còn một cái kết nữa. */
  private epilogue() {
    const m = this.meta, first = !m.seen.includes('st.epilogue');
    const hint = () => { audio.music('map'); if (first && !trueEnding(m)) this.overlay.card({ title: 'Còn một cái kết', text: story.map.endingHint, buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true }); };
    if (!first) return;
    m.seen.push('st.epilogue'); saveMeta(m); audio.music('ending');
    this.overlay.dialogue(story.epilogue, hint);
  }

  private full(r: number) { return levelsOf(r).reduce((a, id) => a + reclaimGain(id, 3), 0) || 1; }
  /** Vùng đã mở thì luôn nhìn được một phần, còn lại tan theo sao. */
  private clearTo(r: number) {
    const ids = levelsOf(r);
    if (!ids.length || !this.unlocked(ids[0])) return 0;
    return 0.4 + 0.6 * ids.reduce((a, id) => a + reclaimGain(id, this.meta.levels[id]?.stars ?? 0), 0) / this.full(r);
  }

  // ---------------- khung điều khiển ----------------

  layout() {
    const s = this.screen, k = s.ui;
    this.sea.clear().rect(0, 0, s.LW, s.LH).fill(0x0a161c);
    this.drawLinks();
    this.hud.removeChildren().forEach(c => c.destroy({ children: true }));
    this.btns = [];
    const corner = (x: number, y: number) => { const c = new Container(); c.scale.set(k); c.position.set(x, y); this.hud.addChild(c); return c; };
    // khung trên: tên vùng và thanh tái chiếm
    const top = corner(s.safe.l + 10, s.safe.t + 10);
    const bg = panel(280, 54); bg.position.set(140, 27);
    const name = txt(this.region ? TEXT[this.region].name : story.map.region, 17); name.anchor.set(0, 0.5); name.position.set(12, 15); name.scale.set(Math.min(1, 158 / name.width));
    this.reclaimT = txt('', 12, C.ice); this.reclaimT.anchor.set(1, 0.5); this.reclaimT.position.set(266, 15);
    this.reclaimBar = new Graphics(); this.reclaimBar.position.set(12, 32);
    top.addChild(bg, name, this.reclaimT, this.reclaimBar);
    // khung phải: sao và nâng cấp
    const right = corner(s.LW - s.safe.r - 10, s.safe.t + 10);
    // sao, Lõi và linh kiện đang có
    const sb = panel(220, 40); sb.position.set(-110, 20);
    const si = Art.icon('star', 24), li = Art.icon('loi', 20), ni = nut(18); si.position.set(-200, 20); li.position.set(-128, 20); ni.position.set(-62, 20);
    this.starsT = txt('', 16); this.starsT.anchor.set(0, 0.5); this.starsT.position.set(-184, 20);
    const lt = fit(txt(`${this.meta.cores}`, 16), 34), pt = fit(txt(`${this.meta.parts}`, 16), 38); for (const [t, x] of [[lt, -114], [pt, -49]] as const) { t.anchor.set(0, 0.5); t.position.set(x, 20); }
    right.addChild(sb, si, li, ni, this.starsT, lt, pt);
    const bottom = corner(s.LW - s.safe.r - 10, s.LH - s.safe.b - 10);
    const up = this.button(bottom, 'Nâng cấp', -74, -28, 140, 46, C.accent, 17, () => this.openUpgrades());
    if (freeStars(this.meta) >= 2) up.view.addChild(new Graphics().circle(62, -18, 9).fill(C.red).stroke({ width: 2, color: C.ink }));
    if (heroesOwned(this.meta).length) {
      const he = this.button(bottom, 'Hero', -200, -28, 100, 46, C.panelHi, 16, () => this.openHeroes());
      if (newHeroes(this.meta).length || this.meta.seen.includes(FRESH)) he.view.addChild(new Graphics().circle(42, -18, 9).fill(C.red).stroke({ width: 2, color: C.ink }));
    }
    const left = corner(s.safe.l + 10, s.LH - s.safe.b - 10);
    // hàng nút trái: máy hẹp thì thu nhỏ để không đè nút Hero bên phải
    const row: [string, number, () => void][] = [this.region ? ['« Cả nước', C.panelHi, () => this.goTo(0)] : ['Màn chính', C.panelHi, () => this.go.title()], ['Sổ tay', C.panelHi, () => this.openCodex()]];
    if (this.endless) row.push(['Vô Tận', 0x3a1512, () => this.openEndless()]);
    if (caOpen(this.meta)) row.push(['Ca trực', 0x33261a, () => this.openCa()]);
    const tight = (s.LW - s.safe.l - s.safe.r) / k < 740; let bx = 4;
    row.forEach(([label, color, tap], i) => { const w = tight ? (i ? 72 : 88) : i ? 100 : 120; const b = this.button(left, label, bx + w / 2, -26, w, 44, color, tight ? 12 : 14, tap); if (label === 'Ca trực' && caWaiting(this.meta)) b.view.addChild(new Graphics().circle(w / 2 - 8, -17, 7).fill(C.red).stroke({ width: 2, color: C.ink })); bx += w + (tight ? 5 : 8); });
    this.rowW = bx;
    const list = corner(s.safe.l + 10, s.safe.t + 10 + 62 * k), room = s.LH - s.safe.t - s.safe.b - (62 + 10 + 62) * k;
    if (this.region) this.regionTabs(list, room); else this.regionList(list, room);
    this.updateHudValues();
    if (this.panT < 0) this.cam = this.view(this.region);
    this.applyCam();
    this.overlay.layout();
    if (this.sheet) this.openSheet(this.sheet.draw, this.sheet.hold, this.sheet.full);
  }

  /** Dải năm vùng sát mép trái (xếp dọc để không che tên màn): đang ở vùng nào cũng sang thẳng vùng khác được. */
  private regionTabs(c: Container, room: number) {
    const h = Math.min(46, room / this.screen.ui / RIDS.length), H = h - 6;
    RIDS.forEach((r, i) => {
      const ids = levelsOf(r), open = ids.length > 0 && this.unlocked(ids[0]), on = r === this.region, v = new Container(); v.position.set(26, h * i + H / 2);
      v.addChild(new Graphics().poly(cut(52, H, 8)).fill({ color: on ? 0xf09a1e : 0x1c1b1e, alpha: 0.94 }).stroke({ width: 2, color: on ? 0xffdc9a : open ? C.accent : C.line }));
      if (open) v.addChild(plain(`${r}`, 18, on ? 0x1d140a : C.armor, { fontFamily: HEAD, fontWeight: '700' })); else { const l = Art.icon('lock', 20); if (on) l.tint = 0x1d140a; v.addChild(l); }
      c.addChild(v);
      this.btns.push({ view: v, hit: () => hitRect(this.screen, v, 64, h), onTap: () => this.goTo(r) });
    });
  }

  /** Danh sách năm vùng ở lề trái của toàn cảnh. */
  private regionList(c: Container, room: number) {
    const h = Math.min(52, room / this.screen.ui / RIDS.length), H = h - 6, W = 248;
    RIDS.forEach((r, i) => {
      const T = TEXT[r], ids = levelsOf(r), open = ids.length > 0 && this.unlocked(ids[0]), here = open && ids.some(id => !this.meta.levels[id]?.wins);
      const v = new Container(); v.position.set(W / 2, h * i + H / 2);
      v.addChild(new Graphics().poly(cut(W, H, 9)).fill({ color: here ? 0x3a2b14 : 0x1c1b1e, alpha: 0.92 }).stroke({ width: 2, color: here ? C.accent : C.line }));
      const n = txt(`${r} · ${T.name}`, 14.5, open ? C.armor : C.muted, { fontFamily: HEAD, fontWeight: '700' }); n.anchor.set(0, 0.5); n.scale.set(Math.min(1, 158 / n.width)); n.position.set(-W / 2 + 14, 0); v.addChild(n);
      if (open) {
        const st = Art.icon('star', 17); st.position.set(W / 2 - 56, 0);
        const t = txt(`${ids.reduce((a, id) => a + (this.meta.levels[id]?.stars ?? 0), 0)}/${ids.length * 3}`, 13); t.anchor.set(0, 0.5); t.position.set(W / 2 - 44, 0); v.addChild(st, t);
      } else if (T.soon) { const t = txt('Sắp có', 12, C.muted); t.anchor.set(1, 0.5); t.position.set(W / 2 - 12, 0); v.addChild(t); }
      else { const l = Art.icon('lock', 22); l.position.set(W / 2 - 22, 0); v.addChild(l); }
      c.addChild(v);
      this.btns.push({ view: v, hit: () => hitRect(this.screen, v, W, h), onTap: () => this.goTo(r) });
    });
  }

  private updateHudValues() {
    const r = this.reclaimShown, g = this.reclaimBar, w = Math.max(8, 252 * Math.min(1, r / 100));
    this.reclaimT.text = `${story.map.reclaim} ${Math.round(r)}%`;
    g.clear();
    g.poly(cut(256, 10, 3, 128, 5)).fill(0x0f0e10).stroke({ width: 1.5, color: C.line });
    if (r > 0) g.poly(cut(w, 6, 2, 2 + w / 2, 5)).fill(C.ice);
    this.starsT.text = `${starsTotal(this.meta)}`;
  }

  // ---------------- máy quay ----------------

  /** Khung nhìn của một vùng: tâm và số đơn vị bản đồ theo chiều cao màn hình. */
  private view(r: number) {
    const s = this.screen;
    if (r) { const v = REG[r].view, p = geo(v); return { x: p.x, y: p.y, h: v[2] }; }
    // toàn cảnh: đất liền và hai quần đảo nằm trong phần bên phải danh sách vùng
    const L = s.safe.l + 268 * s.ui, w = s.LW - s.safe.r - L, x0 = geo([102.1, 0]).x, x1 = geo([116.2, 0]).x;
    const sc = Math.min(s.LH / (MH * 0.955), w / (x1 - x0));
    // dạt trái cho Trường Sa không nằm dưới nút Nâng cấp
    const cx = Math.min(L + w / 2, Math.max(L + (x1 - x0) * sc / 2, s.LW - s.safe.r - 160 * s.ui - (x1 - x0) * sc / 2));
    return { x: (x0 + x1) / 2 - (cx - s.LW / 2) / sc, y: MH * 0.497, h: s.LH / sc };
  }

  get busy() { return this.panT >= 0 || !!this.sheet?.ticks.length; }

  goTo(r: number) {
    if (this.region === r && this.panT < 0) return;
    this.from = { ...this.cam }; this.region = r; this.panT = 0; this.panDur = 0.8; this.intro = false;
    this.layout();
  }

  private applyCam() {
    const s = this.screen, sc = s.LH / this.cam.h, v = this.view(0);
    this.zoom = Math.max(0, Math.min(1, (v.h - this.cam.h) / (v.h - 430)));
    this.world.scale.set(sc);
    this.world.position.set(s.LW / 2 - this.cam.x * sc, s.LH / 2 - this.cam.y * sc);
    for (const m of this.marks) {
      m.c.position.set(this.world.x + m.at.x * sc, this.world.y + m.at.y * sc);
      const a = m.far + (m.near - m.far) * Math.max(0, this.zoom * 2 - 1);
      m.c.alpha = m.region && this.region && m.region !== this.region ? 0 : a;
      m.c.visible = m.c.alpha > 0.02;
    }
    // chữ không nằm dưới khung điều khiển ở bốn góc
    const u = s.ui, R = s.LW - s.safe.r - 10, B = s.LH - s.safe.b - 10, L = s.safe.l + 10, T = s.safe.t + 10;
    const taken = [{ x: L, y: T, w: 284 * u, h: 58 * u }, { x: R - 222 * u, y: T, w: 222 * u, h: 42 * u }, { x: R - 252 * u, y: B - 54 * u, w: 252 * u, h: 54 * u }, ...(this.region ? [{ x: L, y: T + 62 * u, w: 52 * u, h: 230 * u }] : []), { x: L, y: B - 50 * u, w: this.rowW * u, h: 50 * u }];
    for (const m of this.ranked) {
      if (!m.c.visible) continue;
      const b = m.box!, r = { x: m.c.x + b.x, y: m.c.y + b.y, w: b.w, h: b.h };
      if (m.rank! < 9 && taken.some(q => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h)) m.c.visible = false; else taken.push(r);
    }
    this.links.alpha = Math.max(0, this.zoom * 2 - 1); this.routes.alpha = Math.max(0, 1 - this.zoom * 2);
  }

  protected drag(dx: number, dy: number) {
    if (this.sheet || !this.region || this.panT >= 0) return;
    const sc = this.world.scale.x, v = this.view(this.region), k = v.h * 0.35;
    this.cam.x = Math.max(v.x - k * 1.4, Math.min(v.x + k * 1.4, this.cam.x - dx / sc));
    this.cam.y = Math.max(v.y - k, Math.min(v.y + k, this.cam.y - dy / sc));
    this.applyCam();
  }

  // ---------------- vẽ bản đồ ----------------

  private drawLand() {
    this.markL.removeChildren().forEach(c => c.destroy({ children: true }));
    this.marks = [];
    const add = (m: Mark) => { this.markL.addChild(m.c); this.marks.push(m); if (m.rank) { const b = m.c.getLocalBounds(); m.box = { x: b.x, y: b.y, w: b.width, h: b.height }; } return m; };
    const k = this.screen.ui;
    // biển, thành phố, đảo
    const sea = txt(MAP.sea.n, 17, 0x9fd6da, { letterSpacing: 7, fontStyle: 'italic', stroke: { width: 3, color: 0x04252c } }); sea.scale.set(k);
    add({ c: wrap(sea), at: geo(MAP.sea.at), far: 0.8, near: 0.55, rank: 5 });
    for (const q of MAP.cities as Place[]) add({ c: this.city(q, k), at: geo(q.at), far: q.big === 2 ? 1 : 0, near: 0.95, rank: 1 + q.big });
    for (const q of MAP.islands as Place[]) add({ c: this.isle(q, k), at: geo(q.at), far: q.big === 2 ? 1 : 0, near: 1, rank: q.big === 2 ? 8 : 3 + q.big });
    // vùng: huy hiệu trên toàn cảnh
    for (const r of RIDS) add({ c: this.badge(r, k), at: geo(REG[r].at), far: 1, near: 0, rank: 9 });
    // các màn
    for (const r of RIDS) {
      const ids = levelsOf(r);
      ids.forEach(id => {
        if (DATA.levels[id].boss && !this.meta.levels[id]?.wins) add({ c: this.bossGlow(k), at: NODES[id], far: 0, near: 1, region: r, boss: true });
        add({ c: this.levelNode(id, k), at: NODES[id], far: 0, near: 1, region: r, level: id, rank: 9 });
      });
    }
    this.ranked = this.marks.filter(m => m.rank).sort((a, b) => b.rank! - a.rank!);
    this.drawLinks();
    this.applyCam();
  }

  /** Đường dích dắc nối các màn của vùng đang xem, và nối năm vùng trên toàn cảnh. Đã mở thì sáng, chưa mở thì chấm xám. */
  private drawLinks() {
    const g = this.links.clear(), r = this.region, ids = r ? levelsOf(r) : [], part = (id: string) => (id === this.coming ? ease(this.trip) : this.unlocked(id) ? 1 : 0);
    for (let i = 1; i < ids.length; i++) {
      const id = ids[i], p = NODES[ids[i - 1]], q = NODES[id], u = REG[r].view[2] / 300;
      trail(g, zigzag([p, ...(BEND[id] ?? []).map(geo), q], 9 * u, 24 * u), part(id), DATA.levels[id].boss && !this.meta.levels[id]?.wins ? C.red : C.accent, u);
    }
    const f = this.routes.clear(), u = MH / 480;
    for (let i = 1; i < RIDS.length; i++) {
      const to = RIDS[i], first = levelsOf(to)[0]; if (!first) continue;
      trail(f, zigzag([geo(REG[RIDS[i - 1]].at), ...(VIA[to] ?? []).map(geo), geo(REG[to].at)], 6 * u, 19 * u), part(first), C.accent, u);
    }
  }

  private city(q: Place, k: number) {
    const c = new Container(), b = q.big, i = new Container(); i.scale.set(k);
    const d = new Graphics();
    if (b === 2) d.star(0, 0, 5, 6, 2.7).fill(0xffd98a).stroke({ width: 1.5, color: C.ink });
    else d.circle(0, 0, b ? 3 : 2.3).fill(0xf3e3c4).stroke({ width: 1.3, color: C.ink });
    const t = txt(q.n, b === 2 ? 12 : b ? 11 : 10, b ? 0xfff2d8 : 0xd9ccb4, { stroke: { width: 3, color: 0x14181a } }); t.anchor.set(0, 0.5); t.position.set(8, 0);
    i.addChild(d, t); c.addChild(i); return c;
  }

  private isle(q: Place, k: number) {
    const c = new Container(), i = new Container(); i.scale.set(k); c.addChild(i);
    const t = txt(q.n, q.big === 2 ? 13 : 11, 0xfff2d8, { stroke: { width: 3, color: 0x04252c } }); if (q.big === 2) t.anchor.set(0, 0.5); else t.position.set(0, 13); i.addChild(t);
    if (q.sub) { const u = txt(q.sub, 10, 0xa9dde0, { stroke: { width: 3, color: 0x04252c } }); u.anchor.set(0, 0.5); u.position.set(0, 14); i.addChild(u); }
    return c;
  }

  private badge(r: number, k: number) {
    const c = new Container(), i = new Container(), ids = levelsOf(r), open = ids.length > 0 && this.shown(ids[0]), here = open && ids.some(id => !this.meta.levels[id]?.wins);
    i.scale.set(k); c.addChild(i);
    i.addChild(new Graphics().poly(cut(28, 28, 8)).fill({ color: here ? 0x5a3a08 : 0x1c1b1e, alpha: 0.95 }).stroke({ width: 2, color: open ? C.accent : C.line }));
    if (open) i.addChild(txt(`${r}`, 17)); else { const l = Art.icon('lock', 19); i.addChild(l); }
    (c as any).__here = here;
    return c;
  }

  private unlocked(id: string) {
    const i = DATA.levelOrder.indexOf(id);
    return i === 0 || !!this.meta.levels[DATA.levelOrder[i - 1]]?.wins;
  }

  /** Đã mở và đường nối đã chạy tới nơi. */
  private shown(id: string) { return id !== this.coming && this.unlocked(id); }

  private levelNode(id: string, k: number) {
    const out = new Container(), c = new Container(); c.scale.set(k); out.addChild(c);
    const open = this.shown(id), prog = this.meta.levels[id], side = (MAP.side as Record<string, number>)[id] ?? 1;
    // trạm 84 trên bãi đáp; đèn hiệu sáng khi đã giữ được
    if (prog?.wins) { const gl = Art.sheet('fx').sprite('quang', false, c); gl.blendMode = 'add'; gl.tint = 0xffb347; gl.scale.set(0.45); gl.y = -12; gl.alpha = 0.7; }
    const st = Art.sheet('tram').sprite('tram', false, c); st.scale.set(st.scale.x * 0.42); st.y = 2;
    if (!open) st.tint = 0x6a6663;
    const nt = txt(`${DATA.levelOrder.indexOf(id) + 1} · ${DATA.levels[id].name}`, 14, open ? C.armor : 0xb5ada2, { fontFamily: HEAD, fontWeight: '700' });
    const tw = nt.width + 22, tag = new Container(); tag.position.set(side * (tw / 2 + 22), -8);
    tag.addChild(new Graphics().poly(cut(tw, 26, 7)).fill({ color: 0x1c1b1e, alpha: 0.93 }).stroke({ width: 2, color: open ? C.accent : C.line }), nt);
    c.addChild(tag);
    if (!open) { const lk = Art.icon('lock', 24); lk.y = -10; c.addChild(lk); }
    else for (let i = 0; i < 3; i++) { const sr = Art.icon(i < (prog?.stars ?? 0) ? 'star' : 'star.empty', 17); sr.position.set(tag.x + (i - 1) * 19, 15); c.addChild(sr); }
    // bốn huy hiệu độ khó: thắng tới mức nào sáng tới mức đó
    if (open && prog?.wins) { const g = new Graphics(); [0x9fd6da, 0x6fd36a, 0xffa63d, 0xff5a3c].forEach((col, i) => { const x = tag.x + (i - 1.5) * 13, y = 30, s = 4.6, on = prog.diff >= i; g.poly([x, y - s, x + s, y, x, y + s, x - s, y]).fill(on ? col : 0x1c1b1e).stroke({ width: 1.4, color: on ? 0x14181a : 0x8a857c }); }); c.addChild(g); }
    // đủ ba sao: hai thử thách, xong thì huy hiệu sáng
    if ((prog?.stars ?? 0) >= 3) TRIALS.forEach((t, i) => {
      const won = this.meta.trials.includes(`${id}.${t}`), b = new Container(); b.addChild(new Graphics().poly(cut(20, 20, 5)).fill({ color: won ? (t === 'red' ? 0x5a1a12 : 0x3d4a1a) : 0x1c1b1e, alpha: 0.95 }).stroke({ width: 1.6, color: won ? C.gold : C.line }));
      const ic = Art.icon(t, 15); ic.alpha = won ? 1 : 0.45; b.addChild(ic); b.position.set(tag.x + side * (tw / 2 + 13 + i * 22), -8); c.addChild(b);
    });
    return out;
  }

  private bossGlow(k: number) {
    const c = new Container();
    for (const [x, y, r, al] of [[0, 0, 0.85, 0.6], [-6, -16, 0.14, 1], [6, -16, 0.14, 1]]) { const q = Art.sheet('fx').sprite('quang', false, c); q.blendMode = 'add'; q.tint = 0xff3420; q.scale.set(r * k); q.position.set(x * k, (y - 14) * k); q.alpha = al; }
    return c;
  }

  /** Một cụm sương vẽ sẵn, đặt nhiều lần lên từng vùng, trôi chậm và mờ dần khi vùng được tái chiếm. */
  private makeFog() {
    const n = 192, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d')!;
    let seed = 1984;
    const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 90; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * n * 0.27, x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, q = n * (0.09 + r() * 0.13), col = ['124,118,132', '96,108,92', '62,57,70'][i % 3], gr = g.createRadialGradient(x, y, 0, x, y, q);
      gr.addColorStop(0, `rgba(${col},${0.16 + r() * 0.16})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2);
    }
    const tex = Texture.from(cv);
    for (const id of RIDS) for (const [lon, lat, rad] of REG[id].fog) for (let j = 0; j < 2; j++) {
      const s = new Sprite(tex), p = geo([lon, lat]), w = rad * MAP.unit * 3.1; s.anchor.set(0.5); s.width = w; s.height = w * 0.92; s.rotation = j * 2.1 + lon;
      this.fogL.addChild(s); this.fogs.push({ s, r: id, x: p.x + (j ? 9 : -9), y: p.y + (j ? -6 : 6), ph: j * 3 + lat });
    }
  }

  // ---------------- chạm ----------------

  protected tapEmpty(x: number, y: number) {
    if (this.sheet) return true;
    if (this.panT >= 0) { this.panT = this.panDur; return true; }
    const k = this.screen.ui;
    if (!this.region) {
      const sc = this.world.scale.x, wx = (x - this.world.x) / sc, wy = (y - this.world.y) / sc;
      let best = 0, bd = 1.35;
      for (const r of RIDS) for (const [lon, lat, rad] of REG[r].fog) { const p = geo([lon, lat]), d = Math.hypot(wx - p.x, wy - p.y) / (rad * MAP.unit); if (d < bd) { bd = d; best = r; } }
      if (best) { audio.play('tap'); this.goTo(best); return true; }
      return false;
    }
    // màn gần ngón tay nhất, kể cả khi chạm vào bảng tên
    let hit: Mark | null = null, bd = 1e9;
    for (const m of this.marks) if (m.level && m.region === this.region) {
      const b = m.c.getLocalBounds(), dx = Math.max(b.x - (x - m.c.x), 0, x - m.c.x - b.x - b.width), dy = Math.max(b.y - (y - m.c.y), 0, y - m.c.y - b.y - b.height), d = Math.hypot(dx, dy) * 100 + Math.abs(y - m.c.y);
      if (Math.hypot(dx, dy) < 12 * k && d < bd) { bd = d; hit = m; }
    }
    if (hit) { audio.play('tap'); this.openLevel(hit.level!); return true; }
    return false;
  }

  private openLevel(id: string) {
    const L = DATA.levels[id];
    if (!this.unlocked(id)) {
      this.overlay.card({ title: L.name, text: `Thắng "${DATA.levels[DATA.levelOrder[DATA.levelOrder.indexOf(id) - 1]].name}" để mở.`, buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true });
      return;
    }
    this.openPrep(id);
  }
  private openPrep(id: string, mode?: Mode) { const b = loadBattle()?.world ?? null; prepMode(mode); const prep = (h: SheetHost) => drawPrep(h, id, b, (lv, resume, md) => this.go.play(lv, resume, md), hero => this.openHeroes(hero, () => this.openSheet(prep, [], true))); this.openSheet(prep, [], true); }
  private openCa() { const b = loadBattle()?.world ?? null; this.openSheet(h => drawCa(h, b, (lv, resume, md) => this.go.play(lv, resume, md))); }
  private get endless() { return !!this.meta.levels[MODES.endless.opens]?.wins; }
  private openEndless() { const m = this.meta.endless, maps = MODES.endless.maps; this.openPrep([...maps].sort((a, b) => (m[b] ?? 0) - (m[a] ?? 0))[0], 'endless'); }

  // ---------------- bảng lớn: nâng cấp, chuẩn bị trận, sổ tay ----------------

  private openUpgrades() { this.openSheet(drawUpgrades); }
  private actor = (id: string, scale: number) => { const a = Art.actor(id); a.facing = -1; a.root.scale.set(scale); a.update(0); return a.root; };
  private openCodex() { this.openSheet(h => drawCodex(h, this.actor)); }
  /** Trang Hero. Mở từ bảng chuẩn bị trận (có `back`) thì đổi xong hay đóng đều quay lại bảng đó. */
  private openHeroes(id?: string, back?: () => void) {
    const got = newGear(this.meta); heroPage(id, got, this.meta); if (got.length) { this.meta.seen = this.meta.seen.filter(q => !q.startsWith(NEW_GEAR)); saveMeta(this.meta); }
    const fresh = newHeroes(this.meta); if (this.meta.seen.includes(FRESH)) { this.meta.seen = this.meta.seen.filter(q => q !== FRESH); saveMeta(this.meta); }
    if (fresh.length) { this.meta.seen.push(...fresh.map(q => 'gap.' + q)); saveMeta(this.meta); }
    this.openSheet(h => drawHeroes(back ? { ...h, close: back } : h, back), back ? this.sheet?.files : []);
  }

  /** `hold`: ảnh của bảng phía sau, giữ lại để lúc quay về khỏi nạp lần nữa. `full`: bảng trọn màn hình, tự vẽ nền (rộng ít nhất 632×352). */
  private openSheet(draw: (h: SheetHost) => void, hold: string[] = [], full = false) {
    this.sheet?.c.destroy({ children: true });
    // bỏ vùng chạm cũ của bảng
    this.sheetBtns = [];
    const s = this.screen, room = { w: s.LW - s.safe.l - s.safe.r - 8, h: s.LH - (full ? s.safe.b * 0.6 : 0) - 8 }, k = full ? Math.min(room.w / 632, room.h / 352) : Math.min(s.ui, room.w / SHEET.w, room.h / SHEET.h);
    const size = full ? { w: Math.min(room.w / k, 780), h: Math.min(room.h / k, 420) } : SHEET, ticks: ((dt: number) => void)[] = [];
    const c = new Container(), box = new Container(), files = [...MAP_FILES, ...hold];
    this.sheet = { c, draw, hold, files, full, ticks };
    c.addChild(new Graphics().rect(0, 0, s.LW, s.LH).fill({ color: 0x000000, alpha: 0.65 }), box);
    box.scale.set(k); box.position.set((s.LW + s.safe.l - s.safe.r) / 2, s.LH / 2 - (full ? s.safe.b * 0.3 : 0));
    if (!full) box.addChild(panel(SHEET.w, SHEET.h));
    this.root.addChildAt(c, this.root.children.indexOf(this.overlay.root));
    draw({
      meta: this.meta, box, size, tick: f => { ticks.push(f); },
      hit: (v, w, h, onTap) => { this.sheetBtns.push({ view: v, hit: () => hitRect(s, v, w, h, k), onTap }); },
      redraw: () => { if (this.sheet) this.openSheet(this.sheet.draw, this.sheet.hold, this.sheet.full); },
      close: () => { this.sheet?.c.destroy({ children: true }); this.sheet = null; this.sheetBtns = []; Art.keep(MAP_FILES); this.layout(); },
      art: ids => {
        const f = Art.sheetsOf(ids); files.push(...f);
        if (Art.ready(f)) return true;
        Art.need(f).then(() => { if (this.sheet?.c === c) this.openSheet(draw, hold, full); else if (!this.sheet && !this.root.destroyed) Art.keep(MAP_FILES); }, () => {}); // bảng đóng trước khi ảnh về thì trả ảnh luôn
        return false;
      },
    });
    Art.keep(files); // trang vừa rời thì trả bộ nhớ
    this.btns = [...this.sheetBtns]; // nút bản đồ nằm dưới bảng thì không ăn chạm
  }

  // ---------------- vòng lặp ----------------

  update(dtMs: number) {
    const dt = Math.min(0.1, dtMs / 1000);
    this.time += dt;
    if (this.after && !this.overlay.active) { const f = this.after; this.after = undefined; f(); }
    if (this.panT >= 0) {
      this.panT += dt;
      const k = Math.min(1, this.panT / this.panDur), to = this.view(this.region);
      if (this.intro) {
        // bay dọc đất nước: núi tuyết phía bắc, qua duyên hải và cao nguyên, xuống đồng bằng
        const path = [this.view(4), { ...geo([108, 15.2]), h: 420 }, { ...geo([107.6, 12.6]), h: 380 }, to], u = ease(k) * 3, i = Math.min(2, Math.floor(u)), t = u - i, c = (q: (v: { x: number; y: number; h: number }) => number) => {
          const p0 = q(path[Math.max(0, i - 1)]), p1 = q(path[i]), p2 = q(path[i + 1]), p3 = q(path[Math.min(3, i + 2)]);
          return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
        };
        this.cam = { x: c(v => v.x), y: c(v => v.y), h: c(v => v.h) };
      } else if (this.from) { const e = ease(k), f = this.from; const h = f.h * Math.pow(to.h / f.h, e), q = Math.abs(to.h - f.h) < 1 ? e : (h - f.h) / (to.h - f.h); this.cam = { x: f.x + (to.x - f.x) * q, y: f.y + (to.y - f.y) * q, h }; }
      if (k >= 1) { this.panT = -1; this.intro = false; this.from = null; this.cam = to; }
      this.applyCam();
    }
    const still = this.panT < 0;
    if (this.coming && still && !this.overlay.active && !this.sheet) {
      this.trip = Math.min(1, this.trip + dt / 1.2);
      if (this.trip >= 1) { this.coming = ''; this.trip = 0; audio.play('stamp'); this.drawLand(); } else this.drawLinks();
    }
    for (const r of RIDS) { const to = this.clearTo(r); if (still && this.clear[r] < to) this.clear[r] = Math.min(to, this.clear[r] + dt * 0.12); }
    for (const f of this.fogs) {
      f.s.position.set(f.x + Math.sin(this.time * 0.22 + f.ph) * 7, f.y + Math.cos(this.time * 0.17 + f.ph) * 5);
      f.s.alpha = Math.max(0, 0.9 * (1 - this.clear[f.r]) * (this.clear[f.r] ? 0.8 : 1)); f.s.visible = f.s.alpha > 0.01;
    }
    const target = reclaimOf(this.meta);
    if (this.reclaimShown < target && still) { this.reclaimShown = Math.min(target, this.reclaimShown + dt * 4); this.updateHudValues(); if (Math.random() < 0.1) audio.play('coin', 0.5); }
    // màn chưa thắng và vùng đang đánh thì nhịp nhẹ để gọi người chơi
    for (const m of this.marks) {
      if (m.level && this.unlocked(m.level) && !this.meta.levels[m.level]?.wins || (m.c as any).__here) m.c.scale.set(1 + Math.sin(this.time * 4) * 0.045);
      if (m.boss && still && m.c.visible) m.c.alpha = 0.75 + Math.sin(this.time * 2) * 0.25;
    }
    this.sheet?.ticks.forEach(f => f(dt));
    this.overlay.update(dt);
    if (still && !this.sheet) updates.offer(this.overlay);
  }

  destroy() { this.sheet = null; super.destroy(); }
}

function wrap(o: Container) { const c = new Container(); c.addChild(o); return c; }

/** % tái chiếm vùng: cộng theo sao của từng màn (rules.reclaim). */
export function reclaimOf(m: Meta) {
  let r = 0;
  for (const id of DATA.levelOrder) r += reclaimGain(id, m.levels[id]?.stars ?? 0);
  return r;
}
function reclaimGain(id: string, stars: number) {
  const R = DATA.rules.reclaim[DATA.levels[id].boss ? 'boss' : 'normal'];
  return stars > 0 ? R[stars - 1] : 0;
}
