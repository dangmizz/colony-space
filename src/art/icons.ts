// Biểu tượng giao diện. Phần lớn cắt từ hình giao diện đã chốt (bảng ảnh "ui", nền trắng để nhuộm màu);
// vài cái đơn giản vẽ bằng mã cùng nét. Gốc ở giữa, khung vuông 40 điểm.

import { Container, Graphics } from 'pixi.js';
import { P } from './palette';
import { atlas } from './sprite/atlas';

export type IconId =
  | 'gold' | 'lives' | 'star' | 'star.empty' | 'drop' | 'wave' | 'lock' | 'upgrade' | 'sell' | 'rally' | 'pause' | 'check' | 'skip'
  | 'no' | 'ngam' | 'dan' | 'khien' | 'nhom' | 'set';

const TINT: Partial<Record<IconId, number>> = { gold: P.amberHi, lives: P.sand, star: P.amberHi, drop: 0xffffff, upgrade: P.amberHi };

export function drawIcon(id: IconId, tint?: number): Container {
  const c = new Container();
  const name = id === 'star.empty' ? 'star' : id;
  const col = tint ?? TINT[id] ?? P.sand;
  if (atlas('ui').meta.frames[name]) {
    const s = atlas('ui').sprite(name, false, c), k = 36 / Math.max(s.texture.width, s.texture.height);
    s.anchor.set(0.5); s.scale.set(k);
    s.tint = id === 'star.empty' ? 0x4a463f : col;
    return c;
  }
  const g = new Graphics();
  c.addChild(g);
  if (id === 'sell') { // hoàn vàng: mũi tên quay về
    g.arc(0, 1, 11, -2.4, 2.2).stroke({ width: 4, color: col, cap: 'round' });
    g.poly([-15, -5, -2, -13, -4, 1]).fill(col);
  } else if (id === 'rally') {
    g.moveTo(-7, 14).lineTo(-7, -13).stroke({ width: 3.4, color: col, cap: 'round' });
    g.poly([-5, -13, 13, -7, -5, 0]).fill(col);
  } else if (id === 'check') g.moveTo(-10, 0).lineTo(-3, 8).lineTo(11, -8).stroke({ width: 5, color: col, cap: 'round', join: 'round' });
  return c;
}

export function star(cx: number, cy: number, R: number, r: number) {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  return pts;
}

/** Hình vuông vát góc quanh gốc. */
export const cut = (w: number, h: number, c: number, x = 0, y = 0) => {
  const a = x - w / 2, b = y - h / 2, d = x + w / 2, e = y + h / 2;
  return [a + c, b, d - c, b, d, b + c, d, e - c, d - c, e, a + c, e, a, e - c, a, b + c];
};

/** Khung chân dung vát góc, cỡ 40 điểm. */
export function portraitFrame(inner: Container, line: number): Container {
  const c = new Container();
  const mask = new Graphics().poly(cut(38, 38, 7)).fill(0xffffff);
  inner.mask = mask;
  c.addChild(new Graphics().poly(cut(40, 40, 8)).fill(0x2b2824), inner, mask,
    new Graphics().poly(cut(40, 40, 8)).stroke({ width: 2, color: line }));
  return c;
}
