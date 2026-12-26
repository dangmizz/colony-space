// Biểu tượng giao diện. Phần lớn cắt từ hình giao diện đã chốt (bảng ảnh "ui", nền trắng để nhuộm màu);
// vài cái đơn giản vẽ bằng mã cùng nét. Gốc ở giữa, khung vuông 40 điểm.

import { Container, Graphics } from 'pixi.js';
import { P } from './palette';
import { atlas } from './sprite/atlas';

export type IconId =
  | 'gold' | 'lives' | 'star' | 'star.empty' | 'drop' | 'wave' | 'lock' | 'upgrade' | 'sell' | 'rally' | 'pause' | 'check' | 'skip'
  | 'no' | 'ngam' | 'dan' | 'khien' | 'nhom' | 'set'
  | 'bomlanh' | 'cuuthuong' | 'phao' | 'emp' | 'tiepte' | 'khientram' | 'loi' | 'wall' | 'strike' | 'rain' | 'zero' | 'storm' | 'pack' | 'line' | 'over' | 'red' | 'ration' | 'page' | 'endless' | 'radio' | 'loa';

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
  } else if (id === 'bomlanh') { // bông tuyết
    for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + Math.PI / 6, x = Math.cos(a), y = Math.sin(a); g.moveTo(-x * 15, -y * 15).lineTo(x * 15, y * 15); for (const s of [-1, 1]) g.moveTo(x * s * 9 - y * 5, y * s * 9 + x * 5).lineTo(x * s * 6, y * s * 6).lineTo(x * s * 9 + y * 5, y * s * 9 - x * 5); }
    g.stroke({ width: 3, color: tint ?? P.ice, cap: 'round', join: 'round' });
  } else if (id === 'cuuthuong') g.poly(cut(28, 24, 5)).fill(col).rect(-2.5, -8, 5, 16).rect(-8, -2.5, 16, 5).fill(0xb3301c);
  else if (id === 'phao') g.circle(0, 5, 11).stroke({ width: 3, color: col }).moveTo(0, -17).lineTo(0, 4).stroke({ width: 5, color: P.amber, cap: 'round' }).circle(0, 5, 3.5).fill(P.amberHi);
  else if (id === 'emp') g.circle(0, 0, 14).stroke({ width: 2.6, color: tint ?? P.ice }).poly([3, -11, -7, 2, -1, 2, -3, 11, 7, -2, 1, -2]).fill(P.amberHi);
  else if (id === 'tiepte') g.poly(cut(28, 22, 4, 0, 2)).fill(col).rect(-14, -2, 28, 3).fill(P.ink).rect(-4, -4, 8, 8).fill(P.amberHi);
  else if (id === 'khientram') g.poly([0, -16, 13, -10, 11, 5, 0, 15, -11, 5, -13, -10]).fill(col).rect(-2, -8, 4, 14).rect(-7, -3, 14, 4).fill(P.ink);
  else if (id === 'red') g.poly([0, -15, 16, 12, -16, 12]).fill(tint ?? P.red).stroke({ width: 2, color: 0xffb0a0, join: 'round' }).rect(-1.8, -6, 3.6, 10).rect(-1.8, 6, 3.6, 3.4).fill(0xfff2e0);
  else if (id === 'ration') g.poly(cut(30, 20, 5, 0, 2)).fill(tint ?? P.moss).stroke({ width: 2, color: 0xe6f0b8 }).rect(-15, -1, 30, 2.4).fill(P.ink).rect(-2.2, -4, 4.4, 9).fill(0xf6f2d8);
  else if (id === 'page') { g.poly([-10, -14, 6, -14, 11, -9, 11, 14, -10, 14]).fill(tint ?? 0xe9dcbc); for (const y of [-6, 0, 6]) g.rect(-6, y, 12, 1.8); g.fill(0x6f604a); }
  else if (id === 'endless') g.moveTo(0, 0).bezierCurveTo(5, -10, 15, -9, 15, 0).bezierCurveTo(15, 9, 5, 10, 0, 0).bezierCurveTo(-5, -10, -15, -9, -15, 0).bezierCurveTo(-15, 9, -5, 10, 0, 0).stroke({ width: 4, color: tint ?? P.amberHi, join: 'round' });
  else if (id === 'radio') g.poly(cut(18, 24, 4, 0, 4)).fill(col).moveTo(5, -8).lineTo(5, -18).stroke({ width: 3, color: col, cap: 'round' }).rect(-5, -3, 10, 5).fill(P.ink).rect(-5, 6, 10, 1.8).rect(-5, 10, 10, 1.8).fill(P.ink);
  else if (id === 'loa') g.poly([-13, -5, -6, -5, 7, -13, 7, 13, -6, 5, -13, 5]).fill(col).arc(7, 0, 8, -0.8, 0.8).stroke({ width: 2.6, color: col, cap: 'round' });
  else if (id === 'loi') g.poly([0, -15, 11, -5, 7, 13, -7, 13, -11, -5]).fill(0x1f6f7d).stroke({ width: 2.4, color: P.ice }).poly([0, -8, 5, -2, 0, 8, -5, -2]).fill(0xe6fbff);
  else if (id === 'wall') g.poly([-15, 10, -15, -8, -5, -13, 5, -13, 15, -8, 15, 10]).fill({ color: tint ?? P.ice, alpha: 0.35 }).stroke({ width: 3, color: tint ?? P.ice }).moveTo(-5, -12).lineTo(-5, 10).moveTo(5, -12).lineTo(5, 10).stroke({ width: 2, color: tint ?? P.ice });
  else if (id === 'strike') g.moveTo(9, -16).lineTo(-5, 9).stroke({ width: 5, color: tint ?? 0x6dffcf, cap: 'round' }).ellipse(-5, 10, 11, 5).stroke({ width: 2.5, color: tint ?? 0x6dffcf });
  else if (id === 'rain') { for (const [x, y] of [[-10, -8], [0, -13], [10, -6], [-5, 2], [6, 5]]) g.moveTo(x + 3, y - 4).lineTo(x - 2, y + 6); g.stroke({ width: 3.6, color: tint ?? P.amberHi, cap: 'round' }).ellipse(0, 13, 14, 3.5).stroke({ width: 2, color: P.amber }); }
  else if (id === 'zero') { for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, x = Math.cos(a), y = Math.sin(a); g.moveTo(-x * 9, -y * 9).lineTo(x * 9, y * 9); } g.stroke({ width: 3, color: tint ?? 0xffffff, cap: 'round' }); g.circle(0, 0, 15).stroke({ width: 3, color: tint ?? P.ice }); }
  else if (id === 'line') g.moveTo(-14, 13).lineTo(14, -13).stroke({ width: 5, color: tint ?? 0x6dffcf, cap: 'round' }).moveTo(-15, 1).lineTo(-3, -11).moveTo(3, 13).lineTo(15, 1).stroke({ width: 2.4, color: tint ?? 0x6dffcf, alpha: 0.6, cap: 'round' });
  else if (id === 'over') { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.moveTo(Math.cos(a) * 9, Math.sin(a) * 9).lineTo(Math.cos(a) * 14, Math.sin(a) * 14); } g.stroke({ width: 5, color: tint ?? 0xc79bff }).circle(0, 0, 9).stroke({ width: 3, color: tint ?? 0xc79bff }).poly([2, -6, -4, 1, 0, 1, -2, 6, 4, -1, 0, -1]).fill(P.amberHi); }
  else if (id === 'storm') g.poly([5, -17, -11, 3, -2, 3, -6, 17, 12, -5, 2, -5]).fill(tint ?? 0xc79bff).stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
  else if (id === 'pack') { for (const [x, y, r] of [[-11, -3, 4], [-4, -11, 4.2], [5, -11, 4.2], [12, -3, 4]]) g.circle(x, y, r); g.ellipse(0.5, 6, 9, 7.5); g.fill(tint ?? P.amberHi); }
  else if (id === 'check') g.moveTo(-10, 0).lineTo(-3, 8).lineTo(11, -8).stroke({ width: 5, color: col, cap: 'round', join: 'round' });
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
