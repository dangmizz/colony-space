// Lớp phủ dùng chung: thẻ (giới thiệu địch, mở khoá, Phản Ứng), hội thoại bộ đàm, bảng chọn.
// Khi lớp phủ đang mở, mọi chạm đi vào đây trước.

import { Container, Graphics, Text } from 'pixi.js';
import { audio } from '../audio/audio';
import { cut } from '../art/icons';
import { Btn, C, fit, hitRect, inRect, makeButton, panel, plain, txt } from './draw';
import type { Screen } from './screen';
import { speakerColor, speakerFace, speakerName } from './radio';

export interface CardButton { label: string; color?: number; onTap: () => void }
export interface CardSpec {
  title: string; text: string; kicker?: string;
  art?: () => { view: Container; update?(dt: number): void };
  buttons: CardButton[];
  width?: number;
  /** Số cột nút; để trống thì tới 3 nút xếp một cột, nhiều hơn xếp hai. */
  cols?: number;
  /** Sân khấu rộng cho thẻ dạy cơ chế: gốc ở giữa, 364×146. */
  stage?: boolean;
  /** Chạm chỗ nào cũng là bấm nút đầu. */
  tapAnywhere?: boolean;
  dim?: number;
}
export interface Line { who: string; text: string; /** Tiếng kèm theo câu này, thay cho tiếng bộ đàm. */ sfx?: string }

type Spec = { k: 'card'; card: CardSpec } | { k: 'dialogue'; lines: Line[]; i: number; onDone: () => void };

export class Overlay {
  readonly root = new Container();
  private btns: Btn[] = [];
  private spec: Spec | null = null;
  private updaters: ((dt: number) => void)[] = [];
  private typeT = 0;
  private typeText: Text | null = null;
  private fullText = '';
  private appear = 0;
  private box: Container | null = null;
  /** Cỡ của khung đang mở: thẻ cao quá màn hình thì nhỏ hơn cỡ chung. */
  private boxK = 1;

  constructor(private screen: Screen) {}

  get active() { return this.spec !== null; }

  card(c: CardSpec) { this.spec = { k: 'card', card: c }; this.appear = 0; audio.play('card'); this.layout(); }
  dialogue(lines: Line[], onDone: () => void) {
    if (!lines.length) { onDone(); return; }
    this.spec = { k: 'dialogue', lines, i: 0, onDone };
    this.appear = 0;
    this.layout();
  }
  close() { this.spec = null; this.layout(); }

  layout() {
    this.root.removeChildren().forEach(c => c.destroy({ children: true }));
    this.btns = []; this.updaters = []; this.typeText = null; this.box = null;
    const spec = this.spec;
    if (!spec) return;
    const s = this.screen, k = s.ui;
    if (spec.k === 'card') {
      const cd = spec.card;
      const dim = new Graphics().rect(0, 0, s.LW, s.LH).fill({ color: C.dim, alpha: cd.dim ?? 0.55 });
      this.root.addChild(dim);
      const nb = cd.buttons.length, cols = cd.cols ?? (nb > 3 ? 2 : 1), two = cols > 1, w = cd.width ?? (two ? 400 : 320), BH = 40, STEP = 47, rows = Math.ceil(nb / cols);
      const art = cd.art?.();
      const artH = art ? (cd.stage ? 156 : 124) : 0;
      const body = plain(cd.text, 14, C.armor, { wordWrap: true, wordWrapWidth: w - 40, align: 'center', lineHeight: 19 });
      const h = 74 + artH + rows * STEP + (cd.text ? body.height : -12) + (cd.kicker ? 16 : 0);
      const box = new Container();
      this.boxK = Math.min(k, (s.LH - 8) / (h + 8));
      box.scale.set(this.boxK);
      box.position.set(s.LW / 2, s.LH / 2);
      box.addChild(panel(w, h));
      let y = -h / 2 + 18;
      if (cd.kicker) { const kk = plain(cd.kicker, 12, C.accent, { letterSpacing: 1.5, fontWeight: '700' }); kk.position.set(0, y); box.addChild(kk); y += 16; }
      const t = txt(cd.title, 22); t.position.set(0, y + 6); box.addChild(t);
      y += 30;
      if (art) {
        const holder = new Container();
        const shape = cut(w - 32, artH - 10, 10, 0, (artH - 10) / 2);
        const bg = new Graphics().poly(shape).fill(cd.stage ? 0x4a4540 : 0x3a3734), rim = new Graphics().poly(shape).stroke({ width: 1.5, color: C.line });
        const inside = new Container(); if (!cd.stage) inside.addChild(new Graphics().ellipse(0, artH - 26, w * 0.4, 24).fill(0x8f8985));
        const mask = new Graphics().poly(shape).fill(0xffffff);
        art.view.position.set(0, cd.stage ? (artH - 10) / 2 : artH - 28);
        inside.addChild(art.view); inside.mask = mask; // bệ sáng cũng cắt theo khung
        holder.addChild(bg, inside, rim, mask);
        holder.y = y;
        box.addChild(holder);
        if (art.update) this.updaters.push(dt => art.update!(dt));
        y += artH;
      }
      body.anchor.set(0.5, 0);
      body.position.set(0, y);
      box.addChild(body);
      y = h / 2 - rows * STEP - 7;
      const fitK = this.boxK;
      cd.buttons.forEach((b, i) => {
        const wide = two && i === nb - 1 && nb % cols === 1, bw = wide ? w - 40 : two ? (w - 30 - cols * 10) / cols : Math.min(210, w - 40), mb = makeButton(b.label, bw, BH, b.color ?? C.accent, 15);
        mb.view.position.set(two && !wide ? (i % cols - (cols - 1) / 2) * (bw + 10) : 0, y + STEP / 2 + Math.floor(i / cols) * STEP);
        box.addChild(mb.view);
        this.btns.push({ view: mb.view, hit: () => hitRect(s, mb.view, bw, 46, fitK), onTap: b.onTap });
      });
      this.root.addChild(box);
      this.box = box;
    } else {
      // hội thoại bộ đàm: khung dưới màn hình, chân dung người nói, chữ chạy
      const line = spec.lines[spec.i];
      const dim = new Graphics().rect(0, 0, s.LW, s.LH).fill({ color: C.dim, alpha: 0.3 });
      this.root.addChild(dim);
      const box = new Container();
      this.boxK = k; box.scale.set(k);
      const w = Math.min(560, (s.LW - s.safe.l - s.safe.r) / k - 20);
      // khung cao theo lời: câu dài thì khung cao lên, mép dưới đứng yên
      const tt = plain(line.text, 16, C.armor, { wordWrap: true, wordWrapWidth: w - 130, lineHeight: 22 }), th = tt.height, h = Math.max(104, th + 30); tt.text = '';
      box.position.set(s.LW / 2, s.LH - s.safe.b - (h / 2 + 18) * k);
      box.addChild(panel(w, h));
      const left = line.who === 'an';
      const px = left ? -w / 2 + 52 : w / 2 - 52;
      const por = speakerFace(line.who, 74);
      por.position.set(px, -4);
      box.addChild(por);
      const nt = fit(txt(speakerName(line.who).toUpperCase(), 13, speakerColor(line.who)), 84);
      nt.position.set(px, 41);
      box.addChild(nt);
      const tx = left ? -w / 2 + 100 : -w / 2 + 22;
      tt.anchor.set(0, 0);
      tt.position.set(tx, -5 - th / 2);
      box.addChild(tt);
      this.typeText = tt; this.fullText = line.text; this.typeT = 0;
      const hint = plain('chạm để tiếp »', 11, C.gold);
      hint.position.set(left ? w / 2 - 60 : -w / 2 + 160, h / 2 - 13);
      box.addChild(hint);
      // nút bỏ qua
      const skip = makeButton('Bỏ qua', 88, 44, C.panelHi, 13);
      skip.view.scale.set(k);
      skip.view.position.set(s.LW - s.safe.r - 52 * k, s.safe.t + 30 * k);
      this.root.addChild(box, skip.view);
      this.btns.push({ view: skip.view, hit: () => hitRect(s, skip.view, 100, 56), onTap: () => { const d = spec.onDone; this.close(); d(); } });
      this.box = box;
      // tiếng bộ đàm
      if (line.sfx) audio.play(line.sfx as Parameters<typeof audio.play>[0]); else audio.play('tap', 0.6);
    }
  }

  update(dt: number) {
    for (const u of this.updaters) u(dt);
    if (this.box && this.appear < 1) {
      this.appear = Math.min(1, this.appear + dt * 6);
      const e = 1 - Math.pow(1 - this.appear, 3);
      this.box.alpha = e;
      this.box.scale.set(this.boxK * (0.92 + 0.08 * e));
    }
    if (this.typeText) {
      this.typeT += dt;
      const n = Math.min(this.fullText.length, Math.floor(this.typeT * 55));
      if (this.typeText.text.length !== n) this.typeText.text = this.fullText.slice(0, n);
    }
  }

  /** Trả về true nếu lớp phủ đã nhận chạm. */
  tap(x: number, y: number): boolean {
    const spec = this.spec;
    if (!spec) return false;
    const b = this.btns.find(b => inRect(x, y, b.hit()));
    if (b) { audio.play('tap'); b.onTap(); return true; }
    if (spec.k === 'card') {
      if (spec.card.tapAnywhere && spec.card.buttons[0]) { audio.play('tap'); spec.card.buttons[0].onTap(); }
      return true;
    }
    // hội thoại: chạm lần đầu hiện hết chữ, lần sau sang câu
    if (this.typeText && this.typeText.text.length < this.fullText.length) { this.typeT = 99; return true; }
    spec.i++;
    if (spec.i >= spec.lines.length) { const d = spec.onDone; this.close(); d(); }
    else this.layout();
    return true;
  }
}
