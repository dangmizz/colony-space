// Màn mở máy (0:00–0:20): tàu đổ bộ rơi về Trái Đất, tên game dập xuống như con dấu thép.
// Một nút lớn "Đổ bộ" (cũng là lần chạm mở khoá âm thanh trên iPhone). Không đăng nhập.

import { Container, Graphics } from 'pixi.js';
import { Art } from '../art/registry';
import { Bits } from '../art/sprite/fx';
import { audio } from '../audio/audio';
import { exportCode, importCode, loadBattle, loadMeta, saveMeta } from '../save/save';
import { C, plain, txt } from './draw';
import { showCodeModal } from './modal';
import type { Screen } from './screen';
import { UiScene } from './ui-scene';
import story from '../data/story.json';
import { DATA } from '../core/data';

declare const __APP_VERSION__: string;
/** Vị trí con tàu trong ảnh (0..1), để máy quay và tia lửa bám theo. */
const SHIP = { x: 0.62, y: 0.4 };

export class Title extends UiScene {
  private scene = new Container();
  private pic = Art.picture('momay');
  private bits = new Bits();
  private shade = new Graphics();
  private box = new Container();
  private titleC = new Container();
  private t = 0;
  private stamped = false;
  private buttonsShown = false;
  private cover = 1;

  constructor(screen: Screen, private go: { start: () => void; resume: () => void }) {
    super(screen);
    this.pic.anchor.set(SHIP.x, SHIP.y);
    this.scene.addChild(this.pic, this.bits.normal, this.bits.add);
    this.root.addChild(this.scene, this.shade, this.titleC, this.box);
    this.mountOverlay();
    audio.music('menu');
  }

  layout() {
    const s = this.screen, k = s.ui;
    const { width: w, height: h } = this.pic.texture;
    this.cover = Math.max(s.LW / w, s.LH / h) * 1.03;
    this.scene.position.set(s.LW / 2 + (SHIP.x - 0.5) * w * this.cover, s.LH / 2 + (SHIP.y - 0.5) * h * this.cover);
    this.shade.clear();
    for (let i = 0; i < 8; i++) this.shade.rect(0, 0, s.LW * (0.5 - i * 0.05), s.LH).fill({ color: 0x0b0a0c, alpha: 0.07 });
    this.titleC.removeChildren().forEach(c => c.destroy({ children: true }));
    const tx = s.safe.l + 168 * k;
    const title = txt(DATA.rules.title.toUpperCase(), 54, C.armor, { letterSpacing: 2, stroke: { color: C.ink, width: 6, join: 'round' }, dropShadow: { color: 0xff8a1a, alpha: 0.55, distance: 0, blur: 14, angle: 0 } });
    const w2 = title.width / 2;
    const line = new Graphics().poly([-w2, 34, w2 - 30, 34, w2 - 36, 39, -w2, 39]).fill(C.accent).poly([w2 - 24, 34, w2 - 12, 34, w2 - 18, 39, w2 - 30, 39]).fill(C.accent);
    const tag = txt(story.intro.tagline, 13, C.muted, { letterSpacing: 1 });
    tag.position.set(0, 56);
    this.titleC.addChild(title, line, tag);
    this.titleC.position.set(tx, s.safe.t + 92 * k);
    this.titleC.scale.set(k);
    this.titleC.visible = this.stamped;
    this.box.position.set(tx, s.LH * 0.61);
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
    this.button(this.box, 'Đổ bộ', 0, 0, 230, 60, C.accent, 28, () => { audio.unlock(); audio.play('stamp'); this.go.start(); });
    let y = 60;
    this.box.y = this.screen.LH * (battle ? 0.55 : 0.61); // thêm một hàng nút thì dời cả cụm lên
    if (battle) {
      const lvl = DATA.levels[battle.world.levelId]?.name ?? '';
      this.button(this.box, `Tiếp tục: ${lvl} · đợt ${Math.max(1, battle.world.wave.started)}`, 0, y, 270, 42, C.panelHi, 14, () => { audio.unlock(); this.go.resume(); });
      y += 50;
    }
    this.button(this.box, 'Mã lưu', -59, y, 110, 40, C.panelHi, 13, () =>
      showCodeModal('Mã lưu tiến trình', 'Chép đoạn này và cất đi. Khi mất dữ liệu, bấm "Dán mã".', exportCode(loadMeta()), null));
    this.button(this.box, 'Dán mã', 59, y, 110, 40, C.panelHi, 13, () =>
      showCodeModal('Dán mã lưu', 'Dán mã đã chép rồi bấm Nạp.', '', (s: string) => {
        const m = importCode(s);
        if (!m) return 'Mã không hợp lệ';
        saveMeta(m); this.layout(); return null;
      }));
    const ver = plain(`Phase 1B · bản ${__APP_VERSION__}${meta.wins ? ` · đã thắng ${meta.wins} trận` : ''}`, 10, C.muted);
    ver.position.set(0, y + 32);
    this.box.addChild(ver);
  }

  update(dtMs: number) {
    const dt = Math.min(0.1, dtMs / 1000);
    this.t += dt;
    const e = 1 - Math.pow(1 - Math.min(1, this.t / 1.6), 3), w = this.pic.texture.width * this.cover;
    // máy quay lùi ra rồi trôi rất chậm; con tàu rung vì cọ khí quyển
    this.pic.scale.set(this.cover * (1.16 - 0.14 * e + 0.012 * Math.sin(this.t * 0.35)));
    const j = 0.0006 * w;
    this.pic.position.set(Math.sin(this.t * 41) * j, Math.sin(this.t * 53) * j);
    for (let i = 0; i < 3; i++) if (Math.random() < dt * 26) {
      const a = Math.random();
      this.bits.put('fx', 'vet', (a - 0.5) * 0.06 * w, -0.03 * w - Math.random() * 0.03 * w, true, { life: 0.5 + Math.random() * 0.5, vx: -w * 0.16 * (0.6 + Math.random()), vy: -w * 0.24 * (0.6 + Math.random()), rot: 0.98 + Math.PI, from: 0.05 * w / 800, to: 0.02, tint: 0xffa040, alpha: 0.9, ky: 1.6 });
    }
    this.bits.update(dt);
    // tên game dập xuống
    if (!this.stamped && this.t > 0.9) { this.stamped = true; this.titleC.visible = true; audio.play('stamp'); }
    if (this.stamped) {
      const st = Math.min(1, (this.t - 0.9) / 0.16);
      this.titleC.scale.set(this.screen.ui * (1 + (1 - st) * 1.8));
      this.titleC.alpha = st;
      const shake = st >= 1 ? Math.max(0, 1 - (this.t - 1.06) * 5) * 3 : 0;
      this.root.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    if (!this.buttonsShown && this.t > 1.3) { this.buttonsShown = true; this.box.visible = true; }
    if (this.buttonsShown) {
      this.box.alpha = Math.min(1, (this.t - 1.3) / 0.3);
      this.box.children[0]?.scale.set(1 + Math.sin(this.t * 3) * 0.02);
    }
    this.overlay.update(dt);
  }

  protected tapEmpty() {
    if (this.t < 1.3) this.t = 1.3; // chạm sớm: bỏ qua hoạt cảnh
    return true;
  }
}
