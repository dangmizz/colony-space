// Truyện tranh 4 khung (0:20–1:00). Chạm để sang khung, có nút bỏ qua.
// Hình mỗi khung vẽ bằng mã, cùng nét viền dày và bảng màu với trận đánh.

import { Container, Graphics, Text } from 'pixi.js';
import { P, rng } from '../art/palette';
import { Art } from '../art/registry';
import type { ActorArt } from '../art/types';
import { audio } from '../audio/audio';
import { C, txt } from './draw';
import type { Screen } from './screen';
import { UiScene } from './ui-scene';
import story from '../data/story.json';

const PW = 300, PH = 150; // kích thước một khung (đơn vị thiết kế)

interface Panel { c: Container; art: Graphics; extra?: ActorArt; t: number; shown: boolean }

export class Comic extends UiScene {
  private page = new Container();
  private panels: Panel[] = [];
  private idx = 0;
  private bg = new Graphics();
  private lineT: Text = txt('', 15, C.armor, { wordWrap: true, wordWrapWidth: 560, align: 'center', lineHeight: 21 });
  private lineBg = new Graphics();
  private skip = new Container();
  private hint = txt('chạm để tiếp ▸', 11, 0x7fd9cf, { stroke: { width: 0, color: C.ink } });
  private typeT = 0;
  private time = 0;

  constructor(screen: Screen, private done: () => void) {
    super(screen);
    this.root.addChild(this.bg, this.page, this.lineBg, this.lineT, this.hint, this.skip);
    story.comic.forEach((_, i) => {
      const c = new Container();
      const art = new Graphics();
      const mask = new Graphics().roundRect(0, 0, PW, PH, 6).fill(0xffffff);
      c.addChild(art, mask);
      art.mask = mask;
      this.page.addChild(c);
      const p: Panel = { c, art, t: 0, shown: false };
      if (i === 3) {
        // An đứng ở cửa khoang, nhìn ra cánh đồng muối
        const an = Art.actor('hero.an');
        an.root.scale.set(1.6);
        an.root.position.set(90, 132);
        an.facing = 1;
        c.addChildAt(an.root, 1);
        p.extra = an;
      }
      // khung viền và ô chú thích
      const frame = new Graphics().roundRect(0, 0, PW, PH, 6).stroke({ width: 4, color: C.ink });
      const cap = txt(story.comic[i].caption, 11, C.ink, { stroke: { width: 0, color: C.ink }, fontWeight: '800' });
      cap.anchor.set(0, 0);
      const capBg = new Graphics().rect(0, 0, cap.width + 14, 20).fill(0xf6e7c1).stroke({ width: 2.5, color: C.ink });
      capBg.position.set(-2, -2); cap.position.set(5, 2);
      c.addChild(frame, capBg, cap);
      c.visible = false;
      this.panels.push(p);
    });
    this.mountOverlay();
    this.show(0);
  }

  layout() {
    const s = this.screen, k = s.ui;
    this.bg.clear().rect(0, 0, s.LW, s.LH).fill(0x10161f);
    // nền giấy tối với chấm tram
    for (let y = 8; y < s.LH; y += 14) for (let x = (y / 14) % 2 ? 7 : 0; x < s.LW; x += 14) this.bg.circle(x, y, 1.2).fill({ color: 0xffffff, alpha: 0.04 });
    const avail = Math.min((s.LW - s.safe.l - s.safe.r - 20) / (PW * 2 + 16), (s.LH - s.safe.t - s.safe.b - 90 * k) / (PH * 2 + 16));
    this.page.scale.set(avail);
    const pw = (PW * 2 + 16) * avail;
    this.page.position.set(s.LW / 2 - pw / 2, s.safe.t + 10);
    this.panels.forEach((p, i) => p.c.position.set((i % 2) * (PW + 16), Math.floor(i / 2) * (PH + 16)));
    const by = s.safe.t + 10 + (PH * 2 + 16) * avail + 10;
    this.lineT.scale.set(k);
    this.lineT.anchor.set(0.5, 0);
    this.lineT.position.set(s.LW / 2, by + 6 * k);
    this.hint.scale.set(k);
    this.hint.position.set(s.LW - s.safe.r - 60 * k, s.LH - s.safe.b - 12 * k);
    this.btns = [];
    this.skip.removeChildren().forEach(c => c.destroy({ children: true }));
    this.skip.scale.set(k);
    this.skip.position.set(s.LW - s.safe.r - 52 * k, s.safe.t + 26 * k);
    this.button(this.skip, 'Bỏ qua', 0, 0, 84, 34, C.panelHi, 13, () => this.finish());
    this.redrawLineBg();
  }

  private redrawLineBg() {
    const s = this.screen, k = s.ui;
    this.lineBg.clear();
    const h = Math.max(this.lineT.height, 22 * k) + 12 * k;
    this.lineBg.roundRect(s.LW / 2 - 300 * k, this.lineT.y - 6 * k, 600 * k, h, 10 * k).fill({ color: 0x000000, alpha: 0.35 });
  }

  private show(i: number) {
    this.idx = i;
    const p = this.panels[i];
    p.c.visible = true; p.shown = true; p.t = 0;
    this.lineT.text = '';
    this.typeT = 0;
    audio.play(i === 1 ? 'leak' : i === 2 ? 'land' : 'card', 0.7);
  }

  private finish() { this.done(); }

  protected tapEmpty() {
    const full = story.comic[this.idx].line;
    if (this.lineT.text.length < full.length) { this.typeT = 99; return true; }
    if (this.idx < this.panels.length - 1) this.show(this.idx + 1);
    else this.finish();
    return true;
  }

  update(dtMs: number) {
    const dt = Math.min(0.1, dtMs / 1000);
    this.time += dt;
    this.typeT += dt;
    const full = story.comic[this.idx].line;
    const n = Math.min(full.length, Math.floor(Math.max(0, this.typeT - 0.4) * 45));
    if (this.lineT.text.length !== n) { this.lineT.text = full.slice(0, n); this.redrawLineBg(); }
    this.hint.alpha = n >= full.length ? 0.6 + Math.sin(this.time * 4) * 0.4 : 0;
    this.panels.forEach((p, i) => {
      if (!p.shown) return;
      p.t += dt;
      // khung trượt nhẹ vào
      const e = Math.min(1, p.t / 0.35);
      p.c.alpha = e;
      p.c.pivot.y = (1 - e) * -12;
      this.drawPanel(i, p);
      p.extra?.update(dt);
    });
    this.overlay.update(dt);
  }

  private drawPanel(i: number, p: Panel) {
    const g = p.art, t = p.t;
    g.clear();
    if (i === 0) {
      // 12 tàu rời quỹ đạo
      g.rect(0, 0, PW, PH).fill(0x0c121b);
      const r = rng(7);
      for (let k = 0; k < 40; k++) g.circle(r() * PW, r() * PH, r() * 1.2 + 0.4).fill({ color: 0xffffff, alpha: 0.6 });
      g.circle(PW * 0.15, PH * 1.9, PH * 1.2).fill(0x1f7d86).stroke({ width: 3, color: C.ink });
      g.circle(PW * 0.15, PH * 1.9, PH * 1.2).fill({ color: P.sand, alpha: 0.2 });
      for (let k = 0; k < 12; k++) {
        const prog = Math.max(0, Math.min(1, t * 0.5 - k * 0.04));
        const sx = PW * 0.95 - (k % 4) * 22, sy = 18 + Math.floor(k / 4) * 22 + (k % 2) * 6;
        const x = sx - prog * 170 - k * 5, y = sy + prog * prog * 70;
        this.ship(g, x, y, 0.85, k === 7);
        if (prog > 0) g.moveTo(x + 9, y - 3).lineTo(x + 9 + 26 * prog, y - 3 - 10 * prog).stroke({ width: 2, color: C.accent, alpha: 0.6 });
      }
    } else if (i === 1) {
      // màn radar: 11 chấm tắt lần lượt
      g.rect(0, 0, PW, PH).fill(0x0d1f1c);
      const cx = PW / 2, cy = PH / 2 + 6, R = 60;
      for (const rr of [20, 40, 60]) g.circle(cx, cy, rr).stroke({ width: 1.5, color: 0x2fa7a0, alpha: 0.5 });
      g.moveTo(cx - R, cy).lineTo(cx + R, cy).moveTo(cx, cy - R).lineTo(cx, cy + R).stroke({ width: 1, color: 0x2fa7a0, alpha: 0.4 });
      const a = t * 2.4;
      g.moveTo(cx, cy).lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R).stroke({ width: 2, color: 0x7fffe8 });
      for (let k = 0; k < 12; k++) {
        const an = k / 12 * Math.PI * 2 + 0.3, rr = 22 + (k * 13) % 34;
        const x = cx + Math.cos(an) * rr, y = cy + Math.sin(an) * rr;
        const lost = k !== 7 && t > 0.6 + k * 0.15;
        if (lost) g.moveTo(x - 4, y - 4).lineTo(x + 4, y + 4).moveTo(x + 4, y - 4).lineTo(x - 4, y + 4).stroke({ width: 2, color: 0xe23b3b });
        else g.circle(x, y, 3.5).fill(k === 7 ? C.accent : 0x7fffe8);
      }
      if (t > 2.6) {
        g.circle(cx + Math.cos(7 / 12 * Math.PI * 2 + 0.3) * (22 + 91 % 34), cy + Math.sin(7 / 12 * Math.PI * 2 + 0.3) * (22 + 91 % 34), 8 + Math.sin(t * 6) * 2).stroke({ width: 2, color: C.accent });
      }
      for (let y = 0; y < PH; y += 4) g.rect(0, y, PW, 1).fill({ color: 0x000000, alpha: 0.15 });
    } else if (i === 2) {
      // tàu 84 hạ xuống cánh đồng muối
      g.rect(0, 0, PW, PH).fill(0xf0c98d);
      g.rect(0, 0, PW, PH * 0.45).fill(0xe8b77a);
      g.rect(0, PH * 0.45, PW, PH * 0.55).fill(P.sand);
      for (let k = 0; k < 6; k++) g.rect(20 + k * 48, PH * 0.6 + (k % 2) * 16, 40, 12).fill(0xf6efe0).stroke({ width: 2, color: 0xd3a466 });
      const land = Math.min(1, t / 1.4);
      const y = 10 + land * (PH * 0.62 - 10);
      g.ellipse(PW / 2, PH * 0.78, 40 * land, 8 * land).fill({ color: C.ink, alpha: 0.25 });
      if (land < 1) {
        g.poly([PW / 2 - 10, y + 30, PW / 2, y + 60 + Math.sin(t * 40) * 5, PW / 2 + 10, y + 30]).fill(C.accent).stroke({ width: 2, color: C.ink });
      } else {
        const d = Math.min(1, (t - 1.4) / 0.5);
        for (let k = 0; k < 8; k++) g.circle(PW / 2 + (k - 3.5) * 14 * (1 + d), PH * 0.78 - d * 6, 8 * (1 - d * 0.5)).fill({ color: 0xf3e2b8, alpha: 1 - d });
      }
      this.ship(g, PW / 2 - 18, y, 1.8, true);
    } else {
      // cửa khoang mở: cánh đồng muối trắng, một cây mạ xanh
      g.rect(0, 0, PW, PH).fill(0xf6efe0);
      g.rect(0, 0, PW, PH * 0.38).fill(0xbfe3ea);
      g.circle(PW * 0.82, PH * 0.16, 14).fill(0xfff4c9);
      for (let k = 0; k < 7; k++) g.rect(130 + (k % 3) * 56 - Math.floor(k / 3) * 20, PH * 0.48 + Math.floor(k / 3) * 30, 48, 16).fill(0xffffff).stroke({ width: 2, color: 0xd9cbb0 });
      // cây mạ
      const gx = PW * 0.62, gy = PH * 0.86, gr = Math.min(1, t / 1.2);
      g.ellipse(gx, gy, 12, 4).fill(0x8b6a43);
      g.moveTo(gx, gy).quadraticCurveTo(gx - 2, gy - 12 * gr, gx - 10, gy - 22 * gr).stroke({ width: 3, color: P.bio, cap: 'round' });
      g.moveTo(gx, gy).quadraticCurveTo(gx + 2, gy - 14 * gr, gx + 9, gy - 26 * gr).stroke({ width: 3, color: 0x7fb32a, cap: 'round' });
      g.moveTo(gx, gy).lineTo(gx, gy - 18 * gr).stroke({ width: 3, color: P.bio, cap: 'round' });
      g.circle(gx, gy - 14, 16 + Math.sin(t * 3) * 3).stroke({ width: 2, color: P.bio, alpha: 0.4 * gr });
      // mép cửa khoang (khung tối hai bên)
      g.rect(0, 0, 40, PH).fill(0x2b3646).stroke({ width: 3, color: C.ink });
      g.rect(40, 0, 10, PH).fill(0x485566);
      g.rect(0, 0, PW, 14).fill(0x2b3646);
      for (let y = 20; y < PH; y += 26) g.rect(10, y, 18, 6).fill(C.accent);
    }
  }

  private ship(g: Graphics, x: number, y: number, s: number, ours: boolean) {
    g.poly([x, y, x + 20 * s, y - 6 * s, x + 26 * s, y, x + 20 * s, y + 8 * s, x + 4 * s, y + 8 * s])
      .fill(ours ? C.armor : 0xc7d0da).stroke({ width: Math.max(1.5, 2 * s), color: C.ink, join: 'round' });
    g.rect(x + 8 * s, y - 1 * s, 8 * s, 4 * s).fill(ours ? C.accent : 0x6b7480);
  }
}
