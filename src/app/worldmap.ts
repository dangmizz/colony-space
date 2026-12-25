// Bản đồ vùng (1:00–1:20 và 14:00–15:00): đất nước hình chữ S phủ sương độc, máy quay lướt dọc
// từ bắc xuống rồi dừng ở đồng bằng phía nam. Thanh Tái chiếm. Thắng màn thì sương tan một phần.
// Sau màn 2: bóng boss vùng và thử thách khó hơn ở màn 1. Nút Nâng cấp mở bảng 4 nâng cấp đầu.

import { Container, Graphics } from 'pixi.js';
import { P, rng } from '../art/palette';
import { Art } from '../art/registry';
import { audio } from '../audio/audio';
import { DATA } from '../core/data';
import { loadBattle, loadMeta, Meta, saveMeta, starsTotal } from '../save/save';
import type { BattleResult } from './battle';
import { C, makeButton, panel, txt, hitRect } from './draw';
import type { Screen } from './screen';
import { UiScene } from './ui-scene';
import story from '../data/story.json';

const MW = 640, MH = 1120;
// Đường viền tự vẽ, cách điệu (không theo bản đồ đo đạc): bắc rộng, giữa hẹp, nam phình ra đồng bằng.
const COUNTRY: [number, number][] = [
  [205, 70], [262, 38], [320, 52], [372, 44], [420, 88], [410, 140], [362, 172], [336, 214], [352, 270], [392, 340],
  [438, 420], [474, 500], [500, 580], [512, 660], [500, 740], [520, 800], [508, 870], [462, 930], [404, 975],
  [348, 1012], [292, 1044], [258, 1020], [272, 980], [236, 958], [218, 912], [262, 880], [324, 862], [382, 838],
  [420, 790], [436, 720], [430, 640], [404, 560], [366, 480], [322, 400], [290, 330], [274, 262], [252, 214],
  [196, 186], [160, 140], [172, 100],
];
const DELTA = { x: 330, y: 945 };
const NODES: Record<string, { x: number; y: number }> = { level1: { x: 372, y: 905 }, level2: { x: 292, y: 975 } };
const BOSS = { x: 452, y: 852 };

export class WorldMap extends UiScene {
  private world = new Container();
  private land = new Graphics();
  private fog = new Graphics();
  private marks = new Container();
  private hud = new Container();
  private reclaimBar = new Graphics();
  private reclaimT = txt('', 14);
  private starsT = txt('', 16);
  private camY = 120;
  private panT = -1;
  private reveal = 0;
  private revealTo = 0;
  private reclaimShown = 0;
  private time = 0;
  private meta: Meta;
  private upgradesOpen: Container | null = null;

  constructor(screen: Screen, private go: { play: (levelId: string, resume: boolean) => void; title: () => void }, result?: BattleResult) {
    super(screen);
    this.meta = loadMeta();
    this.world.addChild(this.land, this.marks, this.fog);
    this.root.addChild(this.world, this.hud);
    this.mountOverlay();
    audio.music('menu');
    const r = reclaimOf(this.meta);
    this.revealTo = 70 + r * 9;
    if (result?.won && result.stars > result.prevStars) {
      // sương tan từ mức cũ tới mức mới
      const before = r - reclaimGain(result.levelId, result.prevStars) + 0;
      this.reveal = 70 + Math.max(0, before) * 9;
      this.reclaimShown = Math.max(0, before);
      this.camY = DELTA.y - 80;
    } else {
      this.reveal = this.revealTo;
      this.reclaimShown = r;
    }
    if (!this.meta.seen.includes('map.pan')) {
      // lần đầu: máy quay lướt từ bắc xuống nam
      this.camY = 120; this.panT = 0;
      this.meta.seen.push('map.pan'); saveMeta(this.meta);
    } else if (!result) this.camY = DELTA.y - 60;
    this.drawLand();
  }

  layout() {
    const s = this.screen, k = s.ui;
    this.world.scale.set(this.mapScale());
    this.applyCam();
    this.hud.removeChildren().forEach(c => c.destroy({ children: true }));
    this.btns = [];
    // khung trên: tên vùng + thanh tái chiếm
    const top = new Container();
    top.scale.set(k);
    top.position.set(s.safe.l + 10, s.safe.t + 10);
    const bg = new Graphics().roundRect(0, 3, 236, 54, 12).fill({ color: 0x000000, alpha: 0.3 }).roundRect(0, 0, 236, 54, 12).fill({ color: C.ink, alpha: 0.9 }).stroke({ width: 2, color: 0x3b4656 });
    const name = txt(story.map.region, 15); name.anchor.set(0, 0.5); name.position.set(12, 15);
    this.reclaimT = txt('', 12, 0x7fd9cf); this.reclaimT.anchor.set(1, 0.5); this.reclaimT.position.set(224, 15);
    this.reclaimBar = new Graphics(); this.reclaimBar.position.set(12, 32);
    top.addChild(bg, name, this.reclaimT, this.reclaimBar);
    this.hud.addChild(top);
    // khung phải: sao + nút
    const right = new Container();
    right.scale.set(k);
    right.position.set(s.LW - s.safe.r - 10, s.safe.t + 10);
    const sb = new Graphics().roundRect(-110, 0, 110, 40, 12).fill({ color: C.ink, alpha: 0.9 }).stroke({ width: 2, color: 0x3b4656 });
    const si = Art.icon('star', 26); si.position.set(-88, 20);
    this.starsT = txt('', 16); this.starsT.anchor.set(0, 0.5); this.starsT.position.set(-70, 20);
    right.addChild(sb, si, this.starsT);
    this.hud.addChild(right);
    const bottom = new Container();
    bottom.scale.set(k);
    bottom.position.set(s.LW - s.safe.r - 10, s.LH - s.safe.b - 10);
    this.hud.addChild(bottom);
    const free = this.freeStars();
    const up = this.button(bottom, 'Nâng cấp', -74, -28, 140, 46, C.accent, 17, () => this.openUpgrades());
    if (free >= 2) { const dot = new Graphics().circle(62, -18, 9).fill(0xe23b3b).stroke({ width: 2, color: C.ink }); up.view.addChild(dot); }
    const left = new Container();
    left.scale.set(k);
    left.position.set(s.safe.l + 10, s.LH - s.safe.b - 10);
    this.hud.addChild(left);
    this.button(left, 'Màn chính', 64, -26, 120, 40, C.panelHi, 14, () => this.go.title());
    this.updateHudValues();
    this.overlay.layout();
    if (this.upgradesOpen) this.openUpgrades();
  }

  private mapScale() {
    const s = this.screen;
    return Math.max(s.LW / MW, s.LH / 520) * 1;
  }

  private applyCam() {
    const s = this.screen, sc = this.world.scale.x;
    const half = s.LH / 2 / sc;
    this.camY = Math.max(half, Math.min(MH - half, this.camY));
    this.world.position.set(s.LW / 2 - (MW / 2) * sc, s.LH / 2 - this.camY * sc);
  }

  protected drag(_dx: number, dy: number) {
    if (this.upgradesOpen) return;
    this.panT = -1;
    this.camY -= dy / this.world.scale.x;
    this.applyCam();
  }

  private freeStars() {
    const spent = this.meta.upgrades.reduce((a, id) => a + (DATA.upgrades.find(u => u.id === id)?.cost ?? 0), 0);
    return starsTotal(this.meta) - spent;
  }

  private updateHudValues() {
    const r = this.reclaimShown;
    this.reclaimT.text = `${story.map.reclaim} ${Math.round(r)}%`;
    const g = this.reclaimBar;
    g.clear();
    g.roundRect(0, 0, 212, 12, 6).fill(0x2b3442).stroke({ width: 2, color: C.ink });
    if (r > 0) g.roundRect(1, 1, Math.max(8, 210 * Math.min(1, r / 100)), 10, 5).fill(P.brine);
    this.starsT.text = `${starsTotal(this.meta)}`;
  }

  // ---------------- vẽ bản đồ ----------------

  private drawLand() {
    const g = this.land;
    g.clear();
    // biển
    g.rect(0, 0, MW, MH).fill(0x16454f);
    const r = rng(84);
    for (let i = 0; i < 160; i++) { const x = r() * MW, y = r() * MH; g.moveTo(x, y).lineTo(x + 10, y).stroke({ width: 1.5, color: 0x2a6a72, alpha: 0.6 }); }
    // nước nông quanh bờ
    const pts = COUNTRY.flat();
    g.poly(pts).stroke({ width: 26, color: 0x2a7a80, alpha: 0.5, join: 'round' });
    g.poly(pts).fill(P.sand).stroke({ width: 5, color: C.ink, join: 'round' });
    // núi (dãy dọc phía tây), sông, ruộng muối ở đồng bằng
    for (let i = 0; i < 26; i++) {
      const t = i / 26, idx = Math.floor(t * 18);
      const a = COUNTRY[COUNTRY.length - 1 - idx] ?? COUNTRY[0];
      const x = a[0] + 26 + r() * 20, y = a[1] + r() * 10;
      if (y > 840) continue;
      g.poly([x - 12, y + 8, x, y - 10, x + 12, y + 8]).fill(0xc79b62).stroke({ width: 2, color: C.ink, join: 'round' });
      g.poly([x - 4, y - 4, x, y - 10, x + 4, y - 4]).fill(0xf3f6f4);
    }
    g.moveTo(250, 90).quadraticCurveTo(300, 110, 340, 150).stroke({ width: 4, color: 0x4aa7b8 });
    g.moveTo(280, 1000).quadraticCurveTo(340, 940, 430, 900).stroke({ width: 5, color: 0x4aa7b8 });
    g.moveTo(262, 960).quadraticCurveTo(330, 920, 400, 870).stroke({ width: 3, color: 0x4aa7b8 });
    for (let i = 0; i < 14; i++) { const x = 270 + r() * 150, y = 880 + r() * 110; g.rect(x, y, 14, 8).fill(0xf6efe0).stroke({ width: 1.5, color: 0xd3a466 }); }
    // nút màn chơi
    this.marks.removeChildren().forEach(c => c.destroy({ children: true }));
    for (const id of DATA.levelOrder) this.marks.addChild(this.levelNode(id));
    if (this.meta.levels.level2?.wins) this.marks.addChild(this.bossNode());
    // đường nối
    const link = new Graphics();
    link.moveTo(NODES.level1.x, NODES.level1.y).quadraticCurveTo(320, 930, NODES.level2.x, NODES.level2.y).stroke({ width: 4, color: C.ink, alpha: 0.5 });
    if (this.meta.levels.level2?.wins) link.moveTo(NODES.level1.x, NODES.level1.y).quadraticCurveTo(430, 880, BOSS.x, BOSS.y).stroke({ width: 4, color: 0xe23b3b, alpha: 0.5 });
    this.marks.addChildAt(link, 0);
  }

  private unlocked(id: string) {
    const i = DATA.levelOrder.indexOf(id);
    return i === 0 || !!this.meta.levels[DATA.levelOrder[i - 1]]?.wins;
  }

  private levelNode(id: string) {
    const c = new Container();
    const p = NODES[id];
    c.position.set(p.x, p.y);
    const open = this.unlocked(id);
    const prog = this.meta.levels[id];
    const g = new Graphics();
    g.ellipse(0, 10, 22, 8).fill({ color: C.ink, alpha: 0.3 });
    // trạm phát tín hiệu: sáng màu cam khi đã giữ được
    g.roundRect(-14, -18, 28, 28, 8).fill(open ? C.armor : 0x8a94a3).stroke({ width: 3, color: C.ink });
    g.rect(-2, -34, 4, 18).fill(C.ink);
    g.circle(0, -36, 6).fill(prog?.wins ? C.accent : open ? 0xffe3a3 : 0x5b6472).stroke({ width: 2.5, color: C.ink });
    c.addChild(g);
    if (!open) { const lk = Art.icon('lock', 20); lk.y = -4; c.addChild(lk); }
    else { const n = txt(String(DATA.levelOrder.indexOf(id) + 1), 15, C.ink, { stroke: { width: 0, color: C.ink } }); n.y = -4; c.addChild(n); }
    const nm = txt(DATA.levels[id].name, 12); nm.y = 22; c.addChild(nm);
    if (open) for (let i = 0; i < 3; i++) {
      const st = Art.icon(i < (prog?.stars ?? 0) ? 'star' : 'star.empty', 16);
      st.position.set((i - 1) * 16, 40);
      c.addChild(st);
    }
    // thử thách khó hơn ở màn 1, khoá tới bản sau
    if (id === 'level1' && this.meta.levels.level2?.wins) {
      const b = new Graphics().roundRect(18, -40, 22, 22, 6).fill(0xe23b3b).stroke({ width: 2.5, color: C.ink });
      b.poly([29, -36, 36, -23, 22, -23]).fill(C.armor);
      c.addChild(b);
    }
    (c as any).__level = id;
    return c;
  }

  private bossNode() {
    const c = new Container();
    c.position.set(BOSS.x, BOSS.y);
    // bóng boss: nhà máy muối biến thành cỗ máy khổng lồ, chỉ thấy hình đen trong sương
    const g = new Graphics();
    g.ellipse(0, 16, 46, 12).fill({ color: 0x000000, alpha: 0.35 });
    g.poly([-40, 14, -36, -20, -20, -34, -8, -60, 8, -60, 20, -34, 36, -20, 40, 14]).fill(0x14171d).stroke({ width: 3, color: 0x4a1f3a });
    g.rect(-26, -50, 7, 22).fill(0x14171d); g.rect(19, -56, 7, 26).fill(0x14171d);
    g.circle(-10, -30, 4).fill(0xe23b3b); g.circle(10, -30, 4).fill(0xe23b3b);
    c.addChild(g);
    const q = txt('?', 18, 0xe23b3b); q.y = -6; c.addChild(q);
    (c as any).__boss = true;
    return c;
  }

  private drawFog() {
    const g = this.fog;
    g.clear();
    const r = rng(1984);
    const t = this.time;
    for (let i = 0; i < 220; i++) {
      const x = r() * (MW + 80) - 40, y = r() * (MH + 40) - 20;
      const rad = 26 + r() * 34;
      const d = Math.hypot(x - DELTA.x, (y - DELTA.y) * 1.2);
      if (d < this.reveal) continue;
      const edge = Math.min(1, (d - this.reveal) / 70);
      const dx = Math.sin(t * 0.3 + i) * 6;
      // chỉ phủ đất liền đậm; ngoài biển sương mỏng
      const onLand = Math.abs(x - 330) < 170;
      g.circle(x + dx, y, rad).fill({ color: i % 3 ? 0x4a3f55 : 0x5a5266, alpha: (onLand ? 0.42 : 0.16) * edge + 0.05 });
    }
    // chấm độc xanh lơ lửng trong sương
    for (let i = 0; i < 40; i++) {
      const x = r() * MW, y = (r() * MH + t * 8 * (0.5 + r())) % MH;
      if (Math.hypot(x - DELTA.x, (y - DELTA.y) * 1.2) < this.reveal + 30) continue;
      g.circle(x, y, 2).fill({ color: P.bio, alpha: 0.5 });
    }
  }

  // ---------------- chạm ----------------

  protected tapEmpty(x: number, y: number) {
    if (this.upgradesOpen) return true;
    const sc = this.world.scale.x;
    const wx = (x - this.world.x) / sc, wy = (y - this.world.y) / sc;
    for (const id of DATA.levelOrder) {
      const p = NODES[id];
      if (Math.hypot(wx - p.x, wy - (p.y - 10)) < 34) { audio.play('tap'); this.openLevel(id); return true; }
    }
    if (this.meta.levels.level2?.wins && Math.hypot(wx - BOSS.x, wy - (BOSS.y - 20)) < 44) {
      audio.play('tap');
      this.overlay.card({ kicker: 'BOSS VÙNG', title: '???', text: story.map.bossHint + '\nMở ở bản sau.', buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true });
      return true;
    }
    return false;
  }

  private openLevel(id: string) {
    const L = DATA.levels[id];
    if (!this.unlocked(id)) {
      this.overlay.card({ title: L.name, text: `Thắng "${DATA.levels[DATA.levelOrder[DATA.levelOrder.indexOf(id) - 1]].name}" để mở.`, buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true });
      return;
    }
    const prog = this.meta.levels[id];
    const battle = loadBattle();
    const btns = [];
    if (battle && battle.world.levelId === id) btns.push({ label: `Tiếp tục · đợt ${Math.max(1, battle.world.wave.started)}`, color: C.panelHi, onTap: () => { this.overlay.close(); this.go.play(id, true); } });
    btns.push({ label: prog?.wins ? 'Chơi lại' : 'Vào trận', onTap: () => { this.overlay.close(); this.go.play(id, false); } });
    btns.push({ label: 'Đóng', color: C.panelHi, onTap: () => this.overlay.close() });
    const heroes = L.heroes.map(h => DATA.heroes[h.id].name).join(' + ');
    let extra = '';
    if (id === 'level1' && this.meta.levels.level2?.wins) extra = `\n${story.map.challengeHint}`;
    this.overlay.card({
      kicker: `MÀN ${DATA.levelOrder.indexOf(id) + 1}`, title: L.name,
      text: `${L.waves.length} đợt · ${L.paths.length > 1 ? 'hai lối vào' : 'một lối vào'} · hero: ${heroes}${prog ? `\nKỷ lục: ${prog.stars} sao, còn ${prog.bestLives} mạng` : ''}${extra}`,
      buttons: btns,
    });
  }

  // ---------------- nâng cấp ----------------

  private openUpgrades() {
    this.upgradesOpen?.destroy({ children: true });
    const s = this.screen, k = s.ui;
    const c = new Container();
    this.upgradesOpen = c;
    // bỏ các nút cũ của bảng này
    this.btns = this.btns.filter(b => !(b as any).__up);
    const dim = new Graphics().rect(0, 0, s.LW, s.LH).fill({ color: 0x000000, alpha: 0.6 });
    const box = new Container();
    box.scale.set(k);
    box.position.set(s.LW / 2, s.LH / 2);
    const w = 560, h = 300;
    box.addChild(panel(w, h));
    const t = txt('Nâng cấp', 22); t.position.set(0, -h / 2 + 24); box.addChild(t);
    const free = this.freeStars();
    const fs = txt(`Sao rảnh: ${free}`, 14, C.gold); fs.position.set(w / 2 - 70, -h / 2 + 24); box.addChild(fs);
    const sub = txt('Mỗi nâng cấp 2 sao. Chia lại miễn phí bất cứ lúc nào.', 11, 0x9fb0c3, { stroke: { width: 0, color: C.ink } });
    sub.position.set(0, -h / 2 + 48); box.addChild(sub);
    DATA.upgrades.forEach((u, i) => {
      const x = -w / 2 + 70 + i * ((w - 140) / 3);
      const owned = this.meta.upgrades.includes(u.id);
      const can = !owned && free >= u.cost;
      const node = new Container();
      node.position.set(x, -10);
      const ng = new Graphics();
      ng.roundRect(-58, -62, 116, 150, 12).fill(owned ? 0x203a3a : 0x2b3646).stroke({ width: 3, color: owned ? P.brine : can ? C.accent : 0x4b5563 });
      ng.circle(0, -30, 24).fill(owned ? P.brine : 0x1b2430).stroke({ width: 3, color: C.ink });
      node.addChild(ng);
      node.addChild(this.upgradeGlyph(u.id, owned));
      const br = txt(u.branch.toUpperCase(), 9, 0x9fb0c3, { stroke: { width: 0, color: C.ink } }); br.y = -54; node.addChild(br);
      const nm = txt(u.name, 14); nm.y = 6; node.addChild(nm);
      const ds = txt(u.desc, 10, 0xdbe3ec, { wordWrap: true, wordWrapWidth: 104, align: 'center', stroke: { width: 0, color: C.ink } }); ds.anchor.set(0.5, 0); ds.y = 18; node.addChild(ds);
      box.addChild(node);
      const label = owned ? 'Đã có' : `${u.cost} ★`;
      const b = makeButton(label, 92, 30, owned ? C.panelHi : can ? C.accent : 0x4b5563, 13);
      b.view.position.set(x, 62);
      box.addChild(b.view);
      const btn = { view: b.view, hit: () => hitRect(s, b.view, 92, 30), onTap: () => {
        if (owned || !can) { if (!owned) this.toast('Chưa đủ sao: thắng thêm màn hoặc lấy thêm sao'); return; }
        this.meta.upgrades.push(u.id); saveMeta(this.meta); audio.play('upgrade'); this.openUpgrades(); this.layoutKeepUp();
      } };
      (btn as any).__up = true;
      this.btns.push(btn);
    });
    const respec = makeButton('Chia lại', 120, 36, C.panelHi, 14);
    respec.view.position.set(-70, h / 2 - 32);
    const close = makeButton('Xong', 120, 36, C.accent, 15);
    close.view.position.set(70, h / 2 - 32);
    box.addChild(respec.view, close.view);
    const b1 = { view: respec.view, hit: () => hitRect(s, respec.view, 120, 36), onTap: () => { this.meta.upgrades = []; saveMeta(this.meta); audio.play('sell'); this.openUpgrades(); } };
    const b2 = { view: close.view, hit: () => hitRect(s, close.view, 120, 36), onTap: () => { this.upgradesOpen?.destroy({ children: true }); this.upgradesOpen = null; this.layout(); } };
    (b1 as any).__up = true; (b2 as any).__up = true;
    this.btns.push(b1, b2);
    c.addChild(dim, box);
    this.root.addChildAt(c, this.root.children.indexOf(this.overlay.root));
    this.updateHudValues();
  }

  private layoutKeepUp() { /* giữ bảng mở; số sao trên HUD cập nhật trong openUpgrades */ }

  private toast(msg: string) {
    this.overlay.card({ title: 'Nâng cấp', text: msg, buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true });
  }

  private upgradeGlyph(id: string, owned: boolean) {
    const g = new Graphics();
    g.y = -30;
    const col = owned ? C.ink : C.armor;
    if (id === 'ongngam') { g.circle(0, 0, 11).stroke({ width: 3, color: col }); g.moveTo(-16, 0).lineTo(16, 0).moveTo(0, -16).lineTo(0, 16).stroke({ width: 2, color: col }); g.circle(0, 0, 2.5).fill(C.accent); }
    else if (id === 'giapday') { g.poly([0, -14, 12, -8, 10, 6, 0, 14, -10, 6, -12, -8]).fill(owned ? C.armor : 0x3b4656).stroke({ width: 3, color: col }); g.rect(-2, -8, 4, 14).fill(C.accent); }
    else if (id === 'themghe') { g.moveTo(-14, -2).quadraticCurveTo(0, -20, 14, -2).lineTo(-14, -2).fill(C.accent).stroke({ width: 2.5, color: C.ink }); g.moveTo(-12, -2).lineTo(-2, 10).moveTo(12, -2).lineTo(2, 10).stroke({ width: 1.5, color: col }); g.circle(0, 11, 4).fill(C.armor).stroke({ width: 2, color: C.ink }); }
    else { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.poly([Math.cos(a) * 4, Math.sin(a) * 4, Math.cos(a + 0.25) * 14, Math.sin(a + 0.25) * 14, Math.cos(a - 0.25) * 14, Math.sin(a - 0.25) * 14]).fill(0xdff7ff).stroke({ width: 1.5, color: 0x3a8fb8 }); } g.circle(0, 0, 5).fill(C.accent).stroke({ width: 2, color: C.ink }); }
    return g;
  }

  // ---------------- vòng lặp ----------------

  update(dtMs: number) {
    const dt = Math.min(0.1, dtMs / 1000);
    this.time += dt;
    if (this.panT >= 0) {
      // lướt dọc đất nước trong ~3 giây, chậm dần ở đồng bằng
      this.panT += dt;
      const k = Math.min(1, this.panT / 3.2);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.camY = 120 + (DELTA.y - 60 - 120) * e;
      this.applyCam();
      if (k >= 1) this.panT = -1;
    }
    if (this.reveal < this.revealTo && this.panT < 0) {
      this.reveal = Math.min(this.revealTo, this.reveal + dt * 60);
      if (Math.random() < 0.1) audio.play('coin', 0.5);
    }
    const target = reclaimOf(this.meta);
    if (this.reclaimShown < target && this.panT < 0) { this.reclaimShown = Math.min(target, this.reclaimShown + dt * 4); this.updateHudValues(); }
    this.drawFog();
    // nút màn chưa thắng nhấp nháy để gọi người chơi
    for (const m of this.marks.children) {
      const id = (m as any).__level as string | undefined;
      if (id && this.unlocked(id) && !this.meta.levels[id]?.wins) m.scale.set(1 + Math.sin(this.time * 4) * 0.06);
      if ((m as any).__boss) m.alpha = 0.7 + Math.sin(this.time * 2) * 0.2;
    }
    this.overlay.update(dt);
  }
}

/** % tái chiếm vùng: cộng theo sao của từng màn (rules.reclaim). */
export function reclaimOf(m: Meta) {
  let r = 0;
  for (const id of DATA.levelOrder) r += reclaimGain(id, m.levels[id]?.stars ?? 0);
  return r;
}
function reclaimGain(_id: string, stars: number) {
  const R = DATA.rules.reclaim.normal;
  return stars > 0 ? R[stars - 1] : 0;
}
