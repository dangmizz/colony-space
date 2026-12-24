// Màn hình mở đầu tạm cho Phase 0 (Phase 1 làm cảnh mở máy thật).

import { Container, Graphics } from 'pixi.js';
import { DATA } from '../core/data';
import { exportCode, importCode, loadBattle, loadMeta, saveMeta } from '../save/save';
import { Btn, C, makeButton, txt } from './draw';
import type { Scene, Screen } from './screen';
import { showCodeModal } from './modal';

declare const __APP_VERSION__: string;

export class Menu implements Scene {
  readonly root = new Container();
  private btns: Btn[] = [];
  private bg = new Graphics();
  private box = new Container();
  private ptr: { x: number; y: number; moved: boolean } | null = null;
  private t = 0;
  private pod = new Container();
  private flame = new Graphics();

  constructor(private screen: Screen, private start: (resume: boolean) => void) {
    const body = new Graphics();
    body.roundRect(-16, -26, 32, 56, 14).fill(C.armor).stroke({ width: 3, color: C.ink });
    body.roundRect(-9, -14, 18, 10, 4).fill(C.teal).stroke({ width: 2, color: C.ink });
    const n = txt('84', 11, C.ink, { stroke: { color: C.ink, width: 0 } });
    n.position.set(0, 12);
    this.pod.addChild(this.flame, body, n);
    this.root.addChild(this.bg, this.pod, this.box);
  }

  layout() {
    const s = this.screen, k = s.ui;
    this.bg.clear();
    this.bg.rect(0, 0, s.LW, s.LH).fill(C.ink);
    this.bg.circle(s.LW * 0.78, s.LH * 1.25, s.LH * 0.9).fill(C.teal).stroke({ width: 4, color: 0x14776f });
    this.bg.ellipse(s.LW * 0.7, s.LH * 1.02, s.LH * 0.5, s.LH * 0.16).fill(C.sand);
    for (let i = 0; i < 40; i++) {
      const x = (i * 97.13) % s.LW, y = (i * 53.7) % (s.LH * 0.7);
      this.bg.circle(x, y, (i % 3) * 0.6 + 0.8).fill({ color: C.armor, alpha: 0.6 });
    }
    this.box.removeChildren().forEach(c => c.destroy({ children: true }));
    this.btns = [];
    this.box.scale.set(k);
    this.box.position.set(s.safe.l + (s.LW - s.safe.l - s.safe.r) * 0.36, s.LH / 2);

    const title = txt(DATA.rules.title.toUpperCase(), 54, C.armor, { letterSpacing: 2 });
    title.position.set(0, -105);
    const stripe = new Graphics(); stripe.rect(-120, -70, 240, 6).fill(C.accent);
    this.box.addChild(title, stripe);

    const battle = loadBattle();
    const meta = loadMeta();
    const play = makeButton('Đổ bộ', 220, 58, C.accent, 26);
    play.view.position.set(0, -10);
    this.box.addChild(play.view);
    this.btns.push({ view: play.view, hit: () => this.rect(play.view, 220, 58), onTap: () => this.start(false) });

    let y = 56;
    if (battle) {
      const res = makeButton(`Tiếp tục trận · đợt ${Math.max(1, battle.world.wave.started)}`, 220, 44, 0x3b4656, 16);
      res.view.position.set(0, y);
      this.box.addChild(res.view);
      this.btns.push({ view: res.view, hit: () => this.rect(res.view, 220, 44), onTap: () => this.start(true) });
      y += 54;
    }
    const code = makeButton('Mã lưu', 104, 38, 0x3b4656, 14);
    code.view.position.set(-58, y);
    const imp = makeButton('Dán mã', 104, 38, 0x3b4656, 14);
    imp.view.position.set(58, y);
    this.box.addChild(code.view, imp.view);
    this.btns.push(
      { view: code.view, hit: () => this.rect(code.view, 104, 38), onTap: () => showCodeModal('Mã lưu tiến trình', 'Chép đoạn này và cất đi. Khi mất dữ liệu, bấm "Dán mã".', exportCode(loadMeta()), null) },
      { view: imp.view, hit: () => this.rect(imp.view, 104, 38), onTap: () => showCodeModal('Dán mã lưu', 'Dán mã đã chép rồi bấm Nạp.', '', (s: string) => {
        const m = importCode(s);
        if (!m) return 'Mã không hợp lệ';
        saveMeta(m); this.layout(); return null;
      }) },
    );
    const stats = txt(`Đã chơi ${meta.plays} · thắng ${meta.wins}${meta.wins ? ` · kỷ lục ${meta.bestLives} mạng` : ''}`, 12, 0xcbd5e1);
    stats.position.set(0, y + 38);
    const ver = txt(`Phase 0 · bản ${__APP_VERSION__} · khối màu thay hình`, 10, 0x94a3b8);
    ver.position.set(0, y + 58);
    this.box.addChild(stats, ver);
  }

  private rect(v: Container, w: number, h: number) {
    const p = v.getGlobalPosition();
    const lp = this.screen.rotated ? { x: p.y, y: window.innerWidth - p.x } : p;
    const k = this.screen.ui;
    return { x: lp.x - (w * k) / 2, y: lp.y - (h * k) / 2, w: w * k, h: h * k };
  }

  update(dtMs: number) {
    this.t += dtMs / 1000;
    const s = this.screen, k = s.ui;
    // tàu đổ bộ rơi chậm về phía Trái Đất
    this.pod.position.set(s.LW * 0.74, s.LH * (0.25 + 0.04 * Math.sin(this.t * 1.3)));
    this.pod.scale.set(k);
    this.flame.clear().poly([-10, 30, 0, 70 + Math.sin(this.t * 20) * 6, 10, 30]).fill(C.accent);
  }

  down(_id: number, x: number, y: number) { this.ptr = { x, y, moved: false }; }
  move(_id: number, x: number, y: number) { if (this.ptr && Math.hypot(x - this.ptr.x, y - this.ptr.y) > 12) this.ptr.moved = true; }
  up(_id: number, x: number, y: number) {
    if (!this.ptr || this.ptr.moved) { this.ptr = null; return; }
    this.ptr = null;
    const b = this.btns.find(b => { const r = b.hit(); return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; });
    b?.onTap();
  }
  cancel() { this.ptr = null; }
  destroy() { this.root.destroy({ children: true }); }
}
