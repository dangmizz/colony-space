// Mảnh giao diện dùng chung: màu, chữ, nút, thanh máu. Hình nhân vật, tháp, bản đồ nằm ở src/art (qua Art).
// Kiểu: tấm thép tối vát góc, viền đèn hổ phách, chữ màu cát.

import { Container, Graphics, Text, TextStyleOptions } from 'pixi.js';
import { cut } from '../art/icons';
import { P } from '../art/palette';
import { settings } from './screen';

export const C = {
  armor: P.sand, accent: P.amber, ink: P.ink, gold: P.amberHi, red: P.red, ice: P.ice, hp: P.ice, dim: 0x000000,
  panel: P.steel, panelHi: P.steelHi, line: P.line, muted: P.sandLo, laser: 0x6dffcf, bio: P.moss,
};
export const HEAD = '"Chakra Petch", "Be Vietnam Pro", system-ui, sans-serif';
export const BODY = '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", sans-serif';

/** Thang chữ: chữ nhỏ giữ nguyên, càng to càng thu lại để không lấn phần hình (54 → 36, 28 → 21, 22 → 18, 17 → 14,9). */
export const sized = (n: number) => (n <= 12 ? n : 12 + (n - 12) * 0.58) * (settings.big ? (n <= 13 ? 1.2 : 1.13) : 1);

/** Chữ. Từ cỡ 17 trở lên dùng phông tiêu đề. */
export function txt(s: string, size: number, color: number = C.armor, opts: TextStyleOptions = {}): Text {
  const t = new Text({
    text: s,
    style: {
      fontFamily: size >= 17 ? HEAD : BODY, fontSize: sized(size), fill: color,
      fontWeight: size >= 17 ? '700' : '600', stroke: { color: C.ink, width: Math.max(2, sized(size) / 7), join: 'round' }, ...opts,
    },
  });
  t.anchor.set(0.5);
  t.resolution = Math.min(3, (window.devicePixelRatio || 1) + 0.5);
  return t;
}
/** Chữ thường trên nền tấm: không viền. */
export const plain = (s: string, size: number, color: number = C.armor, opts: TextStyleOptions = {}) => txt(s, size, color, { stroke: { width: 0, color: C.ink }, ...opts });

/** Thu chữ lại cho vừa bề ngang. */
export function fit<T extends Text>(t: T, w: number): T { t.scale.set(Math.min(1, w / t.width)); return t; }

/** Thanh máu nhỏ trên đầu. */
export function bar(g: Graphics, x: number, y: number, w: number, frac: number, color: number = C.hp) {
  g.rect(x - w / 2 - 1, y - 0.5, w + 2, 4.5).fill({ color: C.ink, alpha: 0.85 });
  g.rect(x - w / 2, y + 0.5, Math.max(0, w * frac), 2.5).fill(color);
}

export interface Btn {
  view: Container;
  hit: () => { x: number; y: number; w: number; h: number };
  onTap: () => void;
  enabled?: () => boolean;
}

/** Nút: màu hổ phách là nút chính (chữ tối), màu khác là nút phụ (chữ cát, viền mảnh). */
export function makeButton(label: string, w: number, h: number, fill: number = C.accent, size = 18): { view: Container; bg: Graphics; label: Text } {
  const view = new Container();
  const main = fill === C.accent, c = Math.min(12, h * 0.24);
  const bg = new Graphics();
  bg.poly(cut(w, h, c, 0, 3)).fill({ color: 0x000000, alpha: 0.45 });
  bg.poly(cut(w, h, c)).fill(main ? 0xf09a1e : fill === C.panelHi ? 0x2a2926 : fill);
  bg.poly(cut(w - 6, h * 0.5, c * 0.7, 0, -h * 0.25 + 2)).fill({ color: main ? 0xffd27a : 0xffffff, alpha: main ? 0.35 : 0.05 });
  bg.poly(cut(w, h, c)).stroke({ width: 2, color: main ? 0xffdc9a : C.line });
  if (!main) for (const s of [-1, 1]) bg.rect(s * (w / 2 - 2) - 1, -h * 0.16, 2, h * 0.32).fill(C.accent);
  const t = plain(label, size, main ? 0x1d140a : C.armor, { fontWeight: '700' });
  t.scale.set(Math.min(1, (w - 12) / t.width));
  view.addChild(bg, t);
  return { view, bg, label: t };
}

/** Tấm thép tối vát góc, viền mảnh, bốn vạch đèn ở góc. */
export function panel(w: number, h: number, fill: number = 0x1c1b1e, line: number = C.accent, alpha = 0.96): Graphics {
  const c = Math.min(16, h * 0.2), g = new Graphics();
  g.poly(cut(w, h, c, 0, 4)).fill({ color: 0x000000, alpha: 0.4 });
  g.poly(cut(w, h, c)).fill({ color: fill, alpha }).stroke({ width: 2, color: C.line });
  for (const s of [-1, 1]) {
    g.moveTo(s * (w / 2 - c - 30), -h / 2).lineTo(s * (w / 2 - c), -h / 2).lineTo(s * w / 2, -h / 2 + c).stroke({ width: 2.5, color: line, join: 'round' });
    g.moveTo(s * (w / 2 - c - 14), h / 2).lineTo(s * (w / 2 - c), h / 2).lineTo(s * w / 2, h / 2 - c).stroke({ width: 2.5, color: line, join: 'round' });
  }
  return g;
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
