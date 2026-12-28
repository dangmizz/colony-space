// Truyện tranh 4 khung (0:20–1:00). Chạm để sang khung, có nút bỏ qua. Hình ở public/art/truyen0..3.webp.

import { Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { cut } from '../art/icons';
import { Art } from '../art/registry';
import { Bits, smoke } from '../art/sprite/fx';
import { audio } from '../audio/audio';
import { C, plain, txt } from './draw';
import type { Screen } from './screen';
import { UiScene } from './ui-scene';
import story from '../data/story.json';

export interface Page {
  art: string; caption: string; line: string;
  /** Lấy một góc của ảnh lớn (nền màn): tâm ngang, tâm dọc, bề rộng, theo phần của ảnh. */
  crop?: number[];
  /** Hình rời đặt thêm trong khung, tên trong tấm "vatthe4". */
  over?: string;
}
const INTRO: Page[] = story.comic;
/** Ảnh một đoạn truyện cần. */
export const comicFiles = (pages: Page[]) => [...new Set(pages.flatMap(p => [`${p.art}.webp`, ...(p.over ? ['vatthe4'] : [])]))];
function pictureOf(p: Page): Sprite {
  const s = Art.picture(p.art); if (!p.crop) return s;
  const [u, v, w] = p.crop, W = s.texture.width, H = s.texture.height, cw = W * w, ch = cw * PH / PW;
  const frame = new Rectangle(Math.max(0, Math.min(W - cw, W * u - cw / 2)), Math.max(0, Math.min(H - ch, H * v - ch / 2)), cw, ch);
  return new Sprite(new Texture({ source: s.texture.source, frame }));
}

const PW = 300, PH = 164, GAP = 12;

interface Panel { c: Container; art: Sprite; k: number; bits: Bits; t: number; shown: boolean; id: string }

export class Comic extends UiScene {
  private page = new Container();
  private panels: Panel[] = [];
  private idx = 0;
  private bg = new Graphics();
  private lineT: Text = plain('', 15, C.armor, { align: 'center', lineHeight: 21 });
  private lineBg = new Graphics();
  private skip = new Container();
  private hint = txt('tiếp »', 14, C.gold);
  private typeT = 0;
  private time = 0;

  constructor(screen: Screen, private done: () => void, private pages = INTRO) {
    super(screen);
    this.root.addChild(this.bg, this.page, this.lineBg, this.lineT, this.hint, this.skip);
    pages.forEach((p, i) => {
      const c = new Container(), art = pictureOf(p), bits = new Bits();
      const mask = new Graphics().poly(cut(PW, PH, 10, PW / 2, PH / 2)).fill(0xffffff);
      const k = Math.max(PW / art.texture.width, PH / art.texture.height);
      art.anchor.set(0.5); art.position.set(PW / 2, PH / 2); art.scale.set(k);
      const inside = new Container(); inside.addChild(art);
      if (p.over) { const o = Art.sheet('vatthe4').sprite(p.over, false, inside); o.scale.set(118 / o.texture.height); o.anchor.set(0.5, 1); o.position.set(PW * 0.56, PH - 10); }
      inside.addChild(bits.normal, bits.add); inside.mask = mask;
      const frame = new Graphics().poly(cut(PW, PH, 10, PW / 2, PH / 2)).stroke({ width: 2.5, color: C.line });
      const cap = plain(p.caption, 11, 0x1d140a, { fontWeight: '700' });
      cap.anchor.set(0, 0.5); cap.position.set(12, 13);
      const cw = cap.width + 22;
      const capBg = new Graphics().poly([0, 2, cw, 2, cw - 8, 24, 0, 24]).fill(0xf0a02a);
      c.addChild(inside, mask, frame, capBg, cap);
      c.visible = false;
      this.page.addChild(c);
      this.panels.push({ c, art, k, bits, t: 0, shown: false, id: p.art });
    });
    this.mountOverlay();
    this.show(0);
  }

  layout() {
    const s = this.screen, k = s.ui;
    this.bg.clear().rect(0, 0, s.LW, s.LH).fill(0x0d0c0e);
    const avail = Math.min((s.LW - s.safe.l - s.safe.r - 20) / (PW * 2 + GAP), (s.LH - s.safe.t - s.safe.b - (this.boxH + 16) * k) / (PH * 2 + GAP));
    this.page.scale.set(avail);
    this.page.position.set(Math.min(s.LW / 2, s.LW - s.safe.r - 100 * k - (PW * 2 + GAP) * avail / 2) - (PW * 2 + GAP) * avail / 2, s.safe.t + 8);
    this.panels.forEach((p, i) => p.c.position.set((i % 2) * (PW + GAP), Math.floor(i / 2) * (PH + GAP)));
    this.fitLine();
    this.lineT.position.set(s.LW / 2, s.LH - s.safe.b - (this.boxH / 2 + 4) * k);
    this.hint.scale.set(k); this.hint.anchor.set(1, 0.5);
    this.hint.position.set(s.LW / 2 + (this.boxW / 2 - 12) * k, s.LH - s.safe.b - 13 * k); // trong góc khung lời
    this.btns = [];
    this.skip.removeChildren().forEach(c => c.destroy({ children: true }));
    this.skip.scale.set(k);
    this.skip.position.set(s.LW - s.safe.r - 52 * k, s.safe.t + 30 * k);
    this.button(this.skip, 'Bỏ qua', 0, 0, 88, 44, C.panelHi, 13, () => this.finish());
    this.lineBg.clear().poly(cut(this.boxW * k, this.boxH * k, 10 * k, s.LW / 2, s.LH - s.safe.b - (this.boxH / 2 + 4) * k)).fill({ color: 0x1c1b1e, alpha: 0.95 }).stroke({ width: 1.5, color: C.line });
    this.overlay.layout();
  }

  /** Chiều cao khung lời, theo khung có nhiều dòng nhất. */
  private get boxH() { return 8 + 21 * Math.max(2, ...this.pages.map(p => p.line.split('\n').length)); }
  /** Bề rộng khung lời, đơn vị thiết kế. */
  private get boxW() { const s = this.screen; return Math.min(660, (s.LW - s.safe.l - s.safe.r) / s.ui - 16); }
  /** Lời đã ngắt dòng sẵn trong dữ liệu; máy hẹp hoặc chữ lớn thì thu nhỏ cho vừa khung. */
  private fitLine() {
    const now = this.lineT.text; this.lineT.text = this.pages[this.idx].line; this.lineT.scale.set(1);
    const f = Math.min(1, (this.boxW - 30) / this.lineT.width, (this.boxH - 4) / this.lineT.height);
    this.lineT.text = now; this.lineT.scale.set(this.screen.ui * f);
  }

  private show(i: number) {
    this.idx = i;
    const p = this.panels[i];
    p.c.visible = true; p.shown = true; p.t = 0;
    this.lineT.text = ''; this.fitLine();
    this.typeT = 0;
    audio.play(this.panels[i].id === 'truyen1' ? 'leak' : /truyen2|ket2/.test(this.panels[i].id) ? 'land' : this.panels[i].id === 'ket1' ? 'lamp' : 'card', 0.7);
  }

  private finish() { this.done(); }

  protected tapEmpty() {
    const full = this.pages[this.idx].line;
    if (this.lineT.text.length < full.length) { this.typeT = 99; return true; }
    if (this.idx < this.panels.length - 1) this.show(this.idx + 1);
    else this.finish();
    return true;
  }

  update(dtMs: number) {
    const dt = Math.min(0.1, dtMs / 1000);
    this.time += dt; this.typeT += dt;
    const full = this.pages[this.idx].line;
    const n = Math.min(full.length, Math.floor(Math.max(0, this.typeT - 0.4) * 45));
    if (this.lineT.text.length !== n) this.lineT.text = full.slice(0, n);
    this.hint.alpha = n >= full.length ? 0.65 + Math.sin(this.time * 4) * 0.35 : 0;
    this.panels.forEach((p, i) => {
      if (!p.shown) return;
      p.t += dt;
      const e = Math.min(1, p.t / 0.35);
      p.c.alpha = e * (i === this.idx ? 1 : 0.72);
      p.c.pivot.y = (1 - e) * -12;
      // máy quay tiến chậm vào khung, mỗi khung có một chuyển động nhỏ
      p.art.scale.set(p.k * (1.02 + 0.07 * Math.min(1, p.t / 9)));
      if (p.id === 'truyen1') { const a = 0.4 + 0.4 * Math.sin(p.t * 5); if (Math.random() < dt * 3) p.bits.put('fx', 'quang', PW * 0.64, PH * 0.42, true, { life: 0.8, from: 0.15, to: 0.6, tint: 0xffb347, alpha: a }); }
      if (p.id === 'truyen2' && Math.random() < dt * 9) smoke(p.bits, 60 + Math.random() * 190, 122 + Math.random() * 16, { size: 12, light: true, up: 8 });
      if (p.id === 'truyen3' && Math.random() < dt * 4) p.bits.put('fx', 'quang', 150 + Math.random() * 120, 110 + Math.random() * 20, true, { life: 2, vy: -8, vx: 5, from: 0.06, to: 0.03, tint: 0xffd890, fadeIn: 0.5 });
      p.bits.update(dt);
    });
    this.overlay.update(dt);
  }
}
