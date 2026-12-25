// Bản đồ vùng (1:00–1:20 và 14:00–15:00): dải đất tưởng tượng (ảnh bandovung) phủ sương độc, máy quay lướt dọc
// từ núi tuyết xuống rồi dừng ở đồng bằng muối. Thanh Tái chiếm. Thắng màn thì sương tan một phần.
// Sau màn 2: bóng boss vùng và thử thách khó hơn ở màn 1. Nút Nâng cấp mở bảng 4 nâng cấp đầu.

import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { cut, IconId } from '../art/icons';
import { Art } from '../art/registry';
import { audio } from '../audio/audio';
import { DATA } from '../core/data';
import { loadBattle, loadMeta, Meta, saveMeta, starsTotal } from '../save/save';
import type { BattleResult } from './battle';
import { C, makeButton, panel, plain, txt, hitRect } from './draw';
import type { Screen } from './screen';
import { UiScene } from './ui-scene';
import story from '../data/story.json';

const MW = 1024, MH = 1536;
const DELTA = { x: 512, y: 1200 };
/** Chỗ máy quay dừng: thấy cả hai màn và nhà máy muối. */
const REST = 1158;
const NODES: Record<string, { x: number; y: number }> = { level1: { x: 250, y: 1250 }, level2: { x: 522, y: 1072 } };
const BOSS = { x: 842, y: 1000 };
/** Bán kính vùng quang sương theo % tái chiếm. */
const clearR = (r: number) => 380 + r * 16;

export class WorldMap extends UiScene {
  private world = new Container();
  private land = Art.picture('bandovung');
  private fog = new Sprite();
  private fogBase = document.createElement('canvas'); private fogCv = document.createElement('canvas'); private fogAt = -1;
  private marks = new Container();
  private hud = new Container();
  private reclaimBar = new Graphics();
  private reclaimT = txt('', 14);
  private starsT = txt('', 16);
  private camY = 200;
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
    this.revealTo = clearR(r);
    if (result?.won && result.stars > result.prevStars) {
      // sương tan từ mức cũ tới mức mới
      const before = r - reclaimGain(result.levelId, result.prevStars) + 0;
      this.reveal = clearR(Math.max(0, before));
      this.reclaimShown = Math.max(0, before);
      this.camY = REST;
    } else {
      this.reveal = this.revealTo;
      this.reclaimShown = r;
    }
    if (!this.meta.seen.includes('map.pan')) {
      // lần đầu: máy quay lướt từ bắc xuống nam
      this.camY = 200; this.panT = 0;
      this.meta.seen.push('map.pan'); saveMeta(this.meta);
    } else if (!result) this.camY = REST;
    this.drawLand();
    this.makeFog();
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
    const bg = panel(280, 54); bg.position.set(140, 27);
    const name = txt(story.map.region, 17); name.anchor.set(0, 0.5); name.position.set(12, 15);
    this.reclaimT = txt('', 12, C.ice); this.reclaimT.anchor.set(1, 0.5); this.reclaimT.position.set(266, 15);
    this.reclaimBar = new Graphics(); this.reclaimBar.position.set(12, 32);
    top.addChild(bg, name, this.reclaimT, this.reclaimBar);
    this.hud.addChild(top);
    // khung phải: sao + nút
    const right = new Container();
    right.scale.set(k);
    right.position.set(s.LW - s.safe.r - 10, s.safe.t + 10);
    const sb = panel(96, 40); sb.position.set(-48, 20);
    const si = Art.icon('star', 26); si.position.set(-72, 20);
    this.starsT = txt('', 18); this.starsT.anchor.set(0, 0.5); this.starsT.position.set(-50, 20);
    right.addChild(sb, si, this.starsT);
    this.hud.addChild(right);
    const bottom = new Container();
    bottom.scale.set(k);
    bottom.position.set(s.LW - s.safe.r - 10, s.LH - s.safe.b - 10);
    this.hud.addChild(bottom);
    const free = this.freeStars();
    const up = this.button(bottom, 'Nâng cấp', -74, -28, 140, 46, C.accent, 17, () => this.openUpgrades());
    if (free >= 2) { const dot = new Graphics().circle(62, -18, 9).fill(C.red).stroke({ width: 2, color: C.ink }); up.view.addChild(dot); }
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
    return Math.max(s.LW / MW, s.LH / 640);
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
    g.poly(cut(256, 10, 3, 128, 5)).fill(0x0f0e10).stroke({ width: 1.5, color: C.line });
    if (r > 0) g.poly(cut(Math.max(8, 252 * Math.min(1, r / 100)), 6, 2, 2 + Math.max(8, 252 * Math.min(1, r / 100)) / 2, 5)).fill(C.ice);
    this.starsT.text = `${starsTotal(this.meta)}`;
  }

  // ---------------- vẽ bản đồ ----------------

  private drawLand() {
    // nút màn chơi
    this.marks.removeChildren().forEach(c => c.destroy({ children: true }));
    for (const id of DATA.levelOrder) this.marks.addChild(this.levelNode(id));
    if (this.meta.levels.level2?.wins) this.marks.addChild(this.bossNode());
    // đường nối: chuỗi chấm
    const link = new Graphics();
    const dots = (p: { x: number; y: number }, q: { x: number; y: number }, color: number) => { const n = 9; for (let i = 2; i < n - 1; i++) { const u = i / n; link.ellipse(p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u + Math.sin(u * Math.PI) * 22, 6, 3.6).fill({ color, alpha: 0.85 }); } };
    dots(NODES.level1, NODES.level2, C.accent);
    if (this.meta.levels.level2?.wins) dots(NODES.level2, BOSS, C.red);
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
    // trạm 84 trên bãi đáp; đèn hiệu sáng khi đã giữ được
    const st = Art.sheet('tram').sprite('tram', false, c); st.scale.set(st.scale.x * 1.35); st.y = -14;
    if (!open) st.tint = 0x55524f;
    if (prog?.wins) { const gl = Art.sheet('fx').sprite('quang', false, c); gl.blendMode = 'add'; gl.tint = 0xffb347; gl.scale.set(1.1); gl.y = -44; gl.alpha = 0.7; }
    const nm = DATA.levels[id].name, tag = new Container(); tag.y = 58;
    const nt = txt(`${DATA.levelOrder.indexOf(id) + 1} · ${nm}`, 19, open ? C.armor : C.muted);
    const tw = nt.width + 34;
    tag.addChild(new Graphics().poly(cut(tw, 34, 8)).fill({ color: 0x1c1b1e, alpha: 0.92 }).stroke({ width: 2, color: open ? C.accent : C.line }), nt);
    c.addChild(tag);
    if (!open) { const lk = Art.icon('lock', 40); lk.y = -16; c.addChild(lk); }
    else for (let i = 0; i < 3; i++) { const sr = Art.icon(i < (prog?.stars ?? 0) ? 'star' : 'star.empty', 26); sr.position.set((i - 1) * 30, 90); c.addChild(sr); }
    // thử thách khó hơn ở màn 1, khoá tới bản sau
    if (id === 'level1' && this.meta.levels.level2?.wins) {
      const b = new Graphics().poly(cut(38, 38, 8, 66, -52)).fill(0x3a1512).stroke({ width: 2.5, color: C.red });
      b.poly([66, -66, 80, -41, 52, -41]).fill(C.red).rect(64.5, -58, 3, 9).fill(0x1d0a08).rect(64.5, -47, 3, 3).fill(0x1d0a08);
      c.addChild(b);
    }
    (c as any).__level = id;
    return c;
  }

  private bossNode() {
    const c = new Container();
    c.position.set(BOSS.x, BOSS.y);
    // boss vùng nằm trong nhà máy muối: quầng đỏ và hai mắt trong khói
    for (const [x, y, r, al] of [[0, 0, 2.2, 0.55], [-14, -26, 0.35, 1], [14, -26, 0.35, 1]]) { const q = Art.sheet('fx').sprite('quang', false, c); q.blendMode = 'add'; q.tint = 0xff3420; q.scale.set(r); q.position.set(x, y); q.alpha = al; }
    const q = txt('???', 24, C.red); q.y = 34; c.addChild(q);
    (c as any).__boss = true;
    return c;
  }

  /** Sương độc: một tấm cỡ nhỏ phóng to. Chỉ đục lại vùng quang khi bán kính đổi, nên máy yếu vẫn mượt. */
  private makeFog() {
    const w = 384, h = 576;
    this.fogBase.width = this.fogCv.width = w; this.fogBase.height = this.fogCv.height = h;
    const g = this.fogBase.getContext('2d')!;
    g.fillStyle = 'rgba(58,54,62,.66)'; g.fillRect(0, 0, w, h);
    let seed = 1984;
    const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 420; i++) {
      const x = r() * w, y = r() * h, q = 24 + r() * 60, col = ['120,114,126', '96,108,88', '40,37,46'][i % 3], gr = g.createRadialGradient(x, y, 0, x, y, q);
      gr.addColorStop(0, `rgba(${col},${0.1 + r() * 0.14})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2);
    }
    // trình duyệt rắc hạt 8×8 khi tô chuyển màu, chồng nhiều lớp thành vân ô vuông: thu nhỏ 8 lần rồi phóng lại cho tan
    const sm = document.createElement('canvas'); sm.width = w / 8; sm.height = h / 8;
    const q = sm.getContext('2d')!; q.imageSmoothingQuality = 'high'; q.drawImage(this.fogBase, 0, 0, sm.width, sm.height);
    g.globalCompositeOperation = 'copy'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(sm, 0, 0, w, h);
    this.fog.texture = Texture.from(this.fogCv);
    this.fog.anchor.set(0.5); this.fog.width = MW * 1.06; this.fog.height = MH * 1.06;
  }
  private drawFog() {
    this.fog.position.set(MW / 2 + Math.sin(this.time * 0.25) * 16, MH / 2 + Math.cos(this.time * 0.19) * 10);
    if (Math.abs(this.reveal - this.fogAt) < 1) return;
    this.fogAt = this.reveal;
    const c = this.fogCv, g = c.getContext('2d')!, k = c.width / MW, R = (this.reveal + 220) * k;
    g.globalCompositeOperation = 'copy'; g.drawImage(this.fogBase, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    g.save(); g.translate(DELTA.x * k, DELTA.y * k); g.scale(1, 1 / 1.15);
    const gr = g.createRadialGradient(0, 0, Math.max(0, this.reveal * k), 0, 0, R);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.restore();
    this.fog.texture.source.update();
  }

  // ---------------- chạm ----------------

  protected tapEmpty(x: number, y: number) {
    if (this.upgradesOpen) return true;
    const sc = this.world.scale.x;
    const wx = (x - this.world.x) / sc, wy = (y - this.world.y) / sc;
    for (const id of DATA.levelOrder) {
      const p = NODES[id];
      if (Math.abs(wx - p.x) < 95 && wy > p.y - 85 && wy < p.y + 105) { audio.play('tap'); this.openLevel(id); return true; }
    }
    if (this.meta.levels.level2?.wins && Math.hypot(wx - BOSS.x, wy - BOSS.y) < 80) {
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
    const sub = plain('Mỗi nâng cấp 2 sao. Chia lại miễn phí bất cứ lúc nào.', 12, C.muted);
    sub.position.set(0, -h / 2 + 48); box.addChild(sub);
    DATA.upgrades.forEach((u, i) => {
      const x = -w / 2 + 70 + i * ((w - 140) / 3);
      const owned = this.meta.upgrades.includes(u.id);
      const can = !owned && free >= u.cost;
      const node = new Container();
      node.position.set(x, -10);
      const ng = new Graphics();
      ng.poly(cut(118, 170, 12, 0, 10)).fill(0x262528).stroke({ width: 2, color: owned ? C.ice : can ? C.accent : C.line });
      ng.poly(cut(48, 48, 10, 0, -30)).fill(0x151417).stroke({ width: 1.5, color: owned ? C.ice : C.line });
      node.addChild(ng);
      const gl = Art.icon(({ ongngam: 'ngam', giapday: 'khien', themghe: 'nhom' } as Record<string, IconId>)[u.id] ?? 'no', 34, owned ? C.ice : C.gold); gl.y = -30; node.addChild(gl);
      const br = plain(u.branch.toUpperCase(), 9.5, C.muted); br.y = -64; node.addChild(br);
      const nm = txt(u.name, 14); nm.y = 6; node.addChild(nm);
      const ds = plain(u.desc, 10.5, C.armor, { wordWrap: true, wordWrapWidth: 106, align: 'center' }); ds.anchor.set(0.5, 0); ds.y = 18; node.addChild(ds);
      box.addChild(node);
      const label = owned ? 'Đã có' : `${u.cost} sao`;
      const b = makeButton(label, 94, 34, owned ? C.panelHi : can ? C.accent : 0x232225, 13);
      b.view.position.set(x, 68);
      box.addChild(b.view);
      const btn = { view: b.view, hit: () => hitRect(s, b.view, 100, 40), onTap: () => {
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

  // ---------------- vòng lặp ----------------

  update(dtMs: number) {
    const dt = Math.min(0.1, dtMs / 1000);
    this.time += dt;
    if (this.panT >= 0) {
      // lướt dọc dải đất trong ~3 giây, chậm dần ở đồng bằng
      this.panT += dt;
      const k = Math.min(1, this.panT / 3.2);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.camY = 200 + (REST - 200) * e;
      this.applyCam();
      if (k >= 1) this.panT = -1;
    }
    if (this.reveal < this.revealTo && this.panT < 0) {
      this.reveal = Math.min(this.revealTo, this.reveal + dt * 110);
      if (Math.random() < 0.1) audio.play('coin', 0.5);
    }
    const target = reclaimOf(this.meta);
    if (this.reclaimShown < target && this.panT < 0) { this.reclaimShown = Math.min(target, this.reclaimShown + dt * 4); this.updateHudValues(); }
    this.drawFog();
    // nút màn chưa thắng nhấp nháy để gọi người chơi
    for (const m of this.marks.children) {
      const id = (m as any).__level as string | undefined;
      if (id && this.unlocked(id) && !this.meta.levels[id]?.wins) m.scale.set(1 + Math.sin(this.time * 4) * 0.035);
      if ((m as any).__boss) m.alpha = 0.75 + Math.sin(this.time * 2) * 0.25;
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
