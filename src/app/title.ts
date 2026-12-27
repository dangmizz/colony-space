// Màn mở máy (0:00–0:20): tàu đổ bộ rơi về Trái Đất, tên game dập xuống như con dấu thép.
// Một nút lớn "Đổ bộ" (cũng là lần chạm mở khoá âm thanh trên iPhone). Không đăng nhập.

import { Container, Graphics } from 'pixi.js';
import { Art } from '../art/registry';
import { Bits } from '../art/sprite/fx';
import { audio } from '../audio/audio';
import { autoCopy, invite, jumpTo, topLevel } from '../save/backup';
import { loadBattle, loadMeta } from '../save/save';
import { C, plain, txt } from './draw';
import { showBackup } from './modal';
import type { Screen } from './screen';
import { settingsCard, useSettings } from './settings';
import { updates } from './updates';
import { MODES } from '../core/modes';
import { UiScene } from './ui-scene';
import story from '../data/story.json';
import { DATA } from '../core/data';

/** Chế độ kiểm tra: hiện nút Nhảy màn. Ghi riêng ngoài bản lưu để gửi bản lưu cho người khác không kèm theo. */
const TEST = 'db84.kiemtra';
const testing = () => { try { return localStorage.getItem(TEST) === '1'; } catch { return false; } };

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
  private taps = 0;
  private tapAt = 0;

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
    const tx = s.safe.l + 140 * k;
    // tên dài thì mỗi chữ một dòng, cho vừa khoảng trống bên trái con tàu
    const name = DATA.rules.title.toUpperCase(), rows = name.length > 9 ? name.split(' ') : [name], half = (rows.length - 1) * 24;
    const title = txt(rows.join('\n'), rows.length > 1 ? 50 : 54, C.armor, { letterSpacing: 2, align: 'center', lineHeight: 48, padding: 40, stroke: { color: C.ink, width: 6, join: 'round' }, dropShadow: { color: 0xff8a1a, alpha: 0.55, distance: 0, blur: 14, angle: 0 } });
    const w2 = title.width / 2;
    const line = new Graphics().poly([-w2, 25, w2 - 24, 25, w2 - 28, 28, -w2, 28]).fill(C.accent).poly([w2 - 18, 25, w2 - 8, 25, w2 - 12, 28, w2 - 22, 28]).fill(C.accent);
    const tag = txt(story.intro.tagline, 13, C.muted, { letterSpacing: 1 });
    line.y = half; tag.position.set(0, half + 42);
    this.titleC.addChild(title, line, tag);
    this.titleC.position.set(tx, s.safe.t + (104 - half * 0.7) * k);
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
    this.button(this.box, 'Đổ bộ', 0, 0, 188, 48, C.accent, 24, () => { audio.unlock(); audio.play('stamp'); this.go.start(); });
    let y = 52;
    this.box.y = this.screen.LH * (battle ? 0.55 : 0.61); // thêm một hàng nút thì dời cả cụm lên
    if (battle) {
      const lvl = battle.world.mode ? MODES[battle.world.mode].name : DATA.levels[battle.world.levelId]?.name ?? '';
      this.button(this.box, `Tiếp tục: ${lvl} · đợt ${Math.max(1, battle.world.wave.started)}`, 0, y, 236, 40, C.panelHi, 13, () => { audio.unlock(); this.go.resume(); });
      y += 47;
    }
    this.button(this.box, 'Cài đặt', 0, y, 120, 40, C.panelHi, 13, () => this.openSettings());
    const top = topLevel(meta), ver = plain(`${top ? `Tới màn ${top}` : 'Chưa thắng màn nào'} · bản ${__APP_VERSION__}`, 10, C.muted);
    ver.position.set(0, y + 31);
    this.box.addChild(ver);
  }

  private openSettings() {
    const shut = () => { this.overlay.close(); this.layout(); };
    const say = (title: string, text: string, then: () => void) => this.overlay.card({ title, text, buttons: [{ label: 'Rõ', onTap: then }], tapAnywhere: true });
    settingsCard(this.overlay, loadMeta(), shut, [
      { label: 'Bản lưu', color: C.panelHi, onTap: () => { shut(); showBackup(() => { useSettings(loadMeta()); this.layout(); say('Đã nạp bản lưu', this.where(), shut); }, testing() ? () => this.askJump() : undefined); } },
      { label: 'Mời bạn chơi', color: C.panelHi, onTap: () => { void invite().then(t => { if (t) say('Mời bạn chơi', t, () => this.openSettings()); }); } },
    ]);
  }

  private where() { const n = topLevel(loadMeta()); return n ? `Đã thắng tới màn ${n}.` : 'Chưa thắng màn nào.'; }

  /** Nhảy màn: mở mọi màn tới màn đã chọn. Màn đã chơi giữ nguyên sao; chép một bản trước khi nhảy. */
  private askJump() {
    const now = topLevel(loadMeta()), all = DATA.levelOrder.length, ends = [...new Set(DATA.levelOrder.map(id => DATA.levels[id].chapter ?? 1))].map(c => DATA.levelOrder.findIndex(id => (DATA.levels[id].chapter ?? 1) === c) + 1);
    const to = [...ends.filter(n => n > now + 1).slice(-2), all].filter((n, i, a) => n > now + 1 && a.indexOf(n) === i);
    const go = async (n: number) => { await autoCopy(); jumpTo(n); this.overlay.close(); this.layout(); this.go.start(); };
    this.overlay.card(to.length ? {
      title: 'Nhảy màn', text: 'Mở ngay các màn phía trước. Màn bỏ qua tính là thắng 2 sao, có hero và tháp đi kèm. Tiến trình cũ được chép lại trước khi nhảy.',
      buttons: [...to.reverse().map((n, i) => ({ label: `${n} · ${DATA.levels[DATA.levelOrder[n - 1]].name}`, color: i ? C.panelHi : C.accent, onTap: () => { go(n); } })), { label: 'Thôi', color: C.panelHi, onTap: () => this.overlay.close() }],
    } : { title: 'Nhảy màn', text: 'Bạn đã mở tới màn cuối.', buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true });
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
    if (this.t > 2) updates.offer(this.overlay);
  }

  protected tapEmpty(x: number, y: number) {
    if (this.t < 1.3) this.t = 1.3; // chạm sớm: bỏ qua hoạt cảnh
    // chạm liền 7 lần vào tên game: bật hoặc tắt chế độ kiểm tra
    const k = this.screen.ui, on = this.stamped && Math.abs(x - this.titleC.x) < 135 * k && Math.abs(y - this.titleC.y) < 55 * k;
    this.taps = on ? (this.t - this.tapAt < 1.5 ? this.taps + 1 : 1) : 0; this.tapAt = this.t;
    if (this.taps >= 7) {
      this.taps = 0; const now = !testing(); try { if (now) localStorage.setItem(TEST, '1'); else localStorage.removeItem(TEST); } catch { /* máy chặn lưu thì thôi */ }
      const ok = testing() === now; audio.play('stamp');
      this.overlay.card({ title: 'Chế độ kiểm tra', text: !ok ? 'Máy này không cho lưu cài đặt.' : now ? 'Đã bật. Nút Nhảy màn nằm trong Cài đặt, mục Bản lưu.' : 'Đã tắt. Nút Nhảy màn được giấu đi.', buttons: [{ label: 'Rõ', onTap: () => this.overlay.close() }], tapAnywhere: true });
    }
    return true;
  }
}
