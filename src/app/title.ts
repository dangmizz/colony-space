// Màn mở máy (0:00–0:20): Trái Đất quay chậm, vệt sáng rơi xuống Đông Nam Á, tên game dập xuống như con dấu thép.
// Một nút lớn "Đổ bộ" (cũng là lần chạm mở khoá âm thanh trên iPhone). Không đăng nhập.

import { Container, Graphics } from 'pixi.js';
import { P } from '../art/palette';
import { audio } from '../audio/audio';
import { exportCode, importCode, loadBattle, loadMeta, saveMeta } from '../save/save';
import { C, txt } from './draw';
import { showCodeModal } from './modal';
import type { Screen } from './screen';
import { UiScene } from './ui-scene';
import story from '../data/story.json';
import { DATA } from '../core/data';

declare const __APP_VERSION__: string;

// Lục địa trên quả cầu: các mảng đất vẽ trên dải kinh độ 0..360, toạ độ (độ kinh, độ vĩ).
// Hình dáng tự vẽ, chỉ gợi ý; mảng thứ 3 là bán đảo Đông Dương nơi vệt sáng rơi xuống.
const LANDS: [number, number][][] = [
  [[10, 40], [40, 55], [80, 60], [120, 55], [140, 45], [130, 30], [105, 22], [95, 10], [70, 20], [50, 30], [30, 30]],
  [[15, 30], [35, 25], [45, 5], [40, -20], [30, -34], [20, -30], [12, 0], [5, 10]],
  [[98, 22], [108, 22], [110, 15], [106, 8], [103, 10], [100, 15]],
  [[112, -12], [135, -12], [150, -25], [140, -38], [118, -34], [113, -22]],
  [[200, 60], [250, 65], [290, 50], [280, 30], [255, 20], [245, 30], [225, 40], [205, 50]],
  [[280, 10], [300, 5], [318, -10], [310, -35], [295, -50], [288, -25], [280, -5]],
];
const SEA_LON = 104, SEA_LAT = 12;

export class Title extends UiScene {
  private bg = new Graphics();
  private stars = new Graphics();
  private globe = new Container();
  private globeG = new Graphics();
  private atmo = new Graphics();
  private streak = new Graphics();
  private box = new Container();
  private titleC = new Container();
  private t = 0;
  private stamped = false;
  private buttonsShown = false;
  private rot = 40;
  private R = 120;
  private cx = 0; private cy = 0;

  constructor(screen: Screen, private go: { start: () => void; resume: () => void }) {
    super(screen);
    this.globe.addChild(this.atmo, this.globeG);
    this.root.addChild(this.bg, this.stars, this.globe, this.streak, this.titleC, this.box);
    this.mountOverlay();
    audio.music('menu');
  }

  layout() {
    const s = this.screen, k = s.ui;
    this.bg.clear().rect(0, 0, s.LW, s.LH).fill(0x0c121b);
    this.bg.circle(s.LW * 0.5, s.LH * 0.5, Math.max(s.LW, s.LH) * 0.6).fill({ color: 0x15202e, alpha: 0.7 });
    this.stars.clear();
    for (let i = 0; i < 90; i++) {
      const x = (i * 137.5) % s.LW, y = (i * 71.3 + (i % 7) * 13) % s.LH;
      this.stars.circle(x, y, (i % 4 === 0 ? 1.4 : 0.8)).fill({ color: 0xffffff, alpha: 0.3 + (i % 5) * 0.12 });
    }
    this.R = Math.min(s.LH * 0.56, s.LW * 0.3);
    this.cx = s.LW - s.safe.r - this.R * 0.8; this.cy = s.LH * 0.6;
    this.globe.position.set(this.cx, this.cy);
    this.atmo.clear()
      .circle(0, 0, this.R * 1.09).fill({ color: P.brine, alpha: 0.12 })
      .circle(0, 0, this.R * 1.04).fill({ color: P.brine, alpha: 0.18 });
    this.titleC.removeChildren().forEach(c => c.destroy({ children: true }));
    const leftW = s.LW - s.safe.l - s.safe.r - this.R * 1.8;
    const tx = s.safe.l + Math.max(170 * k, leftW / 2);
    const title = txt(DATA.rules.title.toUpperCase(), 58, C.armor, { letterSpacing: 3, stroke: { color: C.ink, width: 8, join: 'round' }, dropShadow: { color: 0x000000, alpha: 0.5, distance: 4, blur: 0, angle: Math.PI / 2 } });
    const plate = new Graphics()
      .roundRect(-title.width / 2 - 18, -42, title.width + 36, 84, 10).fill({ color: 0x1b2430, alpha: 0.6 }).stroke({ width: 3, color: 0x3b4656 })
      .rect(-title.width / 2, 30, title.width, 6).fill(C.accent);
    for (const sx of [-1, 1]) plate.circle(sx * (title.width / 2 + 8), -32, 3).fill(0x6b7480).circle(sx * (title.width / 2 + 8), 32, 3).fill(0x6b7480);
    const tag = txt(story.intro.tagline, 13, 0x9fb0c3, { stroke: { width: 0, color: C.ink }, letterSpacing: 1 });
    tag.position.set(0, 56);
    this.titleC.addChild(plate, title, tag);
    this.titleC.position.set(tx, s.safe.t + 92 * k);
    this.titleC.scale.set(k);
    this.titleC.visible = this.stamped;
    this.box.position.set(tx, s.LH * 0.62);
    this.box.scale.set(k);
    this.buildButtons();
    this.overlay.layout();
  }

  private buildButtons() {
    this.box.removeChildren().forEach(c => c.destroy({ children: true }));
    this.btns = [];
    this.box.visible = this.buttonsShown;
    const battle = loadBattle();
    const meta = loadMeta();
    this.button(this.box, 'Đổ bộ', 0, 0, 230, 62, C.accent, 28, () => { audio.unlock(); audio.play('stamp'); this.go.start(); });
    let y = 62;
    if (battle) {
      const lvl = DATA.levels[battle.world.levelId]?.name ?? '';
      this.button(this.box, `Tiếp tục: ${lvl} · đợt ${Math.max(1, battle.world.wave.started)}`, 0, y, 260, 40, C.panelHi, 14, () => { audio.unlock(); this.go.resume(); });
      y += 50;
    }
    this.button(this.box, 'Mã lưu', -58, y, 104, 36, C.panelHi, 13, () =>
      showCodeModal('Mã lưu tiến trình', 'Chép đoạn này và cất đi. Khi mất dữ liệu, bấm "Dán mã".', exportCode(loadMeta()), null));
    this.button(this.box, 'Dán mã', 58, y, 104, 36, C.panelHi, 13, () =>
      showCodeModal('Dán mã lưu', 'Dán mã đã chép rồi bấm Nạp.', '', (s: string) => {
        const m = importCode(s);
        if (!m) return 'Mã không hợp lệ';
        saveMeta(m); this.layout(); return null;
      }));
    const ver = txt(`Phase 1 · bản ${__APP_VERSION__}${meta.wins ? ` · đã thắng ${meta.wins} trận` : ''}`, 10, 0x6b7a8c, { stroke: { width: 0, color: C.ink } });
    ver.position.set(0, y + 34);
    this.box.addChild(ver);
  }

  private drawGlobe() {
    const g = this.globeG, R = this.R;
    g.clear();
    g.circle(0, 0, R).fill(0x1f7d86).stroke({ width: 4, color: C.ink });
    // đất: chiếu trực giao, chỉ vẽ phía mặt trước
    const proj = (lon: number, lat: number) => {
      const l = ((lon - this.rot) * Math.PI) / 180, p = (lat * Math.PI) / 180;
      const z = Math.cos(p) * Math.cos(l);
      return { x: R * Math.cos(p) * Math.sin(l), y: -R * Math.sin(p), z };
    };
    for (const land of LANDS) {
      const pts: number[] = [];
      let front = 0;
      for (const [lon, lat] of land) { const q = proj(lon, lat); pts.push(q.x, q.y); if (q.z > 0) front++; }
      if (front < land.length) {
        if (front === 0) continue;
        // một phần ra sau mép: ép điểm phía sau lên vành
        for (let i = 0; i < land.length; i++) {
          const q = proj(land[i][0], land[i][1]);
          if (q.z <= 0) { const d = Math.hypot(q.x, q.y) || 1; pts[i * 2] = (q.x / d) * R; pts[i * 2 + 1] = (q.y / d) * R; }
        }
      }
      g.poly(pts).fill(0xd9b679).stroke({ width: 2.5, color: C.ink, join: 'round' });
    }
    // muối trắng vùng cực + mây
    g.ellipse(0, -R * 0.96, R * 0.22, R * 0.035).fill({ color: 0xf3f6f4, alpha: 0.9 });
    for (let i = 0; i < 5; i++) {
      const q = proj(i * 72 + this.t * 6, -10 + i * 9);
      if (q.z > 0.15) g.ellipse(q.x, q.y, R * 0.16 * q.z, R * 0.035).fill({ color: 0xffffff, alpha: 0.5 * q.z });
    }
    // bóng tối phía phải
    for (let i = 0; i < 8; i++) g.ellipse(R * (0.15 + i * 0.1), 0, R * (0.95 - i * 0.1), R * (0.99 - i * 0.02)).fill({ color: 0x0c121b, alpha: 0.05 });
    g.circle(-R * 0.35, -R * 0.4, R * 0.25).fill({ color: 0xffffff, alpha: 0.06 });
    return proj(SEA_LON, SEA_LAT);
  }

  update(dtMs: number) {
    const dt = Math.min(0.1, dtMs / 1000);
    this.t += dt;
    // quay chậm rồi dừng ở Đông Nam Á lúc vệt sáng rơi
    const target = SEA_LON - 20;
    if (this.t < 1.2) this.rot = 40 + (target - 40) * this.ease(this.t / 1.2);
    else this.rot = target + Math.sin((this.t - 1.2) * 0.1) * 6;
    const sea = this.drawGlobe();
    // vệt sáng rơi từ góc trên xuống Việt Nam
    const g = this.streak;
    g.clear();
    const k = (this.t - 0.6) / 0.6;
    const ex = this.cx + sea.x, ey = this.cy + sea.y;
    if (k > 0 && k < 1.6) {
      const sx = ex - 420, sy = ey - 380;
      const h = Math.min(1, k);
      const hx = sx + (ex - sx) * h, hy = sy + (ey - sy) * h;
      const tl = Math.max(0, h - 0.35);
      const tx = sx + (ex - sx) * tl, ty = sy + (ey - sy) * tl;
      const a = k > 1 ? 1 - (k - 1) / 0.6 : 1;
      g.moveTo(tx, ty).lineTo(hx, hy).stroke({ width: 7, color: C.accent, alpha: 0.35 * a, cap: 'round' });
      g.moveTo(tx, ty).lineTo(hx, hy).stroke({ width: 2.5, color: 0xfff1d0, alpha: a, cap: 'round' });
      g.circle(hx, hy, 5).fill({ color: 0xffffff, alpha: a });
    }
    if (k >= 1) {
      // đốm sáng ở bãi đáp, nhịp như đèn hiệu
      const p = 0.5 + 0.5 * Math.sin(this.t * 4);
      g.circle(ex, ey, 4 + p * 3).fill({ color: C.accent, alpha: 0.9 });
      g.circle(ex, ey, 10 + p * 8).stroke({ width: 2, color: C.accent, alpha: 0.5 * (1 - p) });
    }
    // tên game dập xuống
    if (!this.stamped && this.t > 1.25) {
      this.stamped = true;
      this.titleC.visible = true;
      audio.play('stamp');
    }
    if (this.stamped) {
      const st = Math.min(1, (this.t - 1.25) / 0.16);
      const sc = this.screen.ui * (1 + (1 - st) * 1.8);
      this.titleC.scale.set(sc);
      this.titleC.alpha = st;
      const shake = st >= 1 ? Math.max(0, 1 - (this.t - 1.41) * 5) * 6 : 0;
      this.root.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    if (!this.buttonsShown && this.t > 1.8) { this.buttonsShown = true; this.box.visible = true; }
    if (this.buttonsShown) {
      const b = Math.min(1, (this.t - 1.8) / 0.3);
      this.box.alpha = b;
      const pulse = 1 + Math.sin(this.t * 3) * 0.025;
      const first = this.box.children[0];
      if (first) first.scale.set(pulse);
    }
    this.overlay.update(dt);
  }

  private ease(x: number) { return 1 - Math.pow(1 - Math.min(1, x), 3); }

  protected tapEmpty() {
    // chạm sớm: bỏ qua hoạt cảnh
    if (this.t < 1.8) this.t = 1.8;
    return true;
  }
}
