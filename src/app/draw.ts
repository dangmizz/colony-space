// Mảnh giao diện dùng chung: màu, chữ, nút, thanh máu. Hình nhân vật, tháp, bản đồ nằm ở src/art (qua Art).

import { Container, Graphics, Text, TextStyleOptions } from 'pixi.js';
import { P } from '../art/palette';

export const C = {
  sand: P.sand, teal: P.brine, armor: P.armor, accent: P.accent, robot: P.robot, bio: P.bio,
  ink: P.ink, gold: 0xffc93c, red: 0xe23b3b, ice: 0x8fe3ff, hp: 0x5bd16a, dim: 0x000000,
  panel: 0x232e3d, panelHi: 0x3b4656, muted: 0xb6c2d1, laser: 0xff3b3b,
};

export function txt(s: string, size: number, color: number = C.armor, opts: TextStyleOptions = {}): Text {
  const t = new Text({
    text: s,
    style: {
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', fontSize: size, fill: color,
      fontWeight: '700', stroke: { color: C.ink, width: Math.max(2, size / 6), join: 'round' }, ...opts,
    },
  });
  t.anchor.set(0.5);
  t.resolution = 2;
  return t;
}

/** Thanh máu nhỏ trên đầu. */
export function bar(g: Graphics, x: number, y: number, w: number, frac: number, color = C.hp) {
  g.rect(x - w / 2, y, w, 4).fill(C.ink);
  g.rect(x - w / 2 + 1, y + 1, Math.max(0, (w - 2) * frac), 2).fill(color);
}

export interface Btn {
  view: Container;
  hit: () => { x: number; y: number; w: number; h: number };
  onTap: () => void;
  enabled?: () => boolean;
}

/** Nút giao diện: nền bo góc + chữ. */
export function makeButton(label: string, w: number, h: number, fill: number = C.accent, size = 18): { view: Container; bg: Graphics; label: Text } {
  const view = new Container();
  const bg = new Graphics();
  bg.roundRect(-w / 2, -h / 2 + 3, w, h, Math.min(14, h / 3)).fill(C.ink);
  bg.roundRect(-w / 2, -h / 2, w, h, Math.min(14, h / 3)).fill(fill).stroke({ width: 3, color: C.ink });
  bg.roundRect(-w / 2 + 5, -h / 2 + 4, w - 10, Math.max(3, h * 0.18), 3).fill({ color: 0xffffff, alpha: 0.18 });
  const t = txt(label, size);
  view.addChild(bg, t);
  return { view, bg, label: t };
}

/** Khung bảng tối có viền sáng. */
export function panel(w: number, h: number, fill: number = C.ink, stroke: number = C.armor): Graphics {
  return new Graphics()
    .roundRect(-w / 2, -h / 2 + 4, w, h, 18).fill({ color: 0x000000, alpha: 0.35 })
    .roundRect(-w / 2, -h / 2, w, h, 18).fill(fill).stroke({ width: 3, color: stroke });
}

/** Đổi toạ độ toàn cục của một khung (đã qua phép xoay của Screen) về khung ngang để so với điểm chạm. */
export function hitRect(screen: { rotated: boolean; ui: number }, v: Container, w: number, h: number, scale = screen.ui) {
  const p = v.getGlobalPosition();
  const lp = screen.rotated ? { x: p.y, y: window.innerWidth - p.x } : p;
  return { x: lp.x - (w * scale) / 2, y: lp.y - (h * scale) / 2, w: w * scale, h: h * scale };
}

export function inRect(x: number, y: number, r: { x: number; y: number; w: number; h: number }) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
