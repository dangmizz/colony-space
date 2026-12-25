// Biểu tượng giao diện và chân dung, vẽ trong khung vuông 40 điểm, gốc ở giữa.
// Chân dung hero và địch dựng lại từ chính hình nhân vật, nên đổi hình nhân vật là chân dung đổi theo.

import { Container, Graphics } from 'pixi.js';
import { ink, P } from './palette';

export type IconId =
  | 'gold' | 'lives' | 'star' | 'star.empty' | 'drop' | 'wave' | 'lock' | 'upgrade' | 'sell' | 'rally' | 'pause' | 'check' | 'skip';

export function drawIcon(id: IconId): Container {
  const c = new Container();
  const g = new Graphics();
  c.addChild(g);
  switch (id) {
    case 'gold':
      g.poly(hex(0, 1, 15)).fill(0xc98a1c).stroke(ink(2.5));
      g.poly(hex(0, -1, 15)).fill(0xffc93c).stroke(ink(2.5));
      g.poly(hex(0, -1, 9)).fill(0xffe08a);
      g.poly([-4, -1, 0, -6, 4, -1, 0, 4]).fill(0xc98a1c);
      break;
    case 'lives':
      g.moveTo(0, 14).bezierCurveTo(-22, 0, -12, -18, 0, -7).bezierCurveTo(12, -18, 22, 0, 0, 14).fill(P.accent).stroke(ink(2.5));
      g.ellipse(-7, -6, 4, 2.5).fill(P.accentHi);
      break;
    case 'star':
    case 'star.empty':
      g.poly(star(0, 2, 17, 7.5)).fill(id === 'star' ? 0xc98a1c : 0x2b3442).stroke(ink(2.5));
      g.poly(star(0, 0, 17, 7.5)).fill(id === 'star' ? 0xffc93c : 0x3b4656).stroke(ink(2.5));
      if (id === 'star') g.poly(star(-2, -2, 7, 3)).fill(0xfff0b0);
      break;
    case 'drop':
      g.moveTo(-15, -2).quadraticCurveTo(0, -22, 15, -2).lineTo(-15, -2).fill(P.accent).stroke(ink(2.5));
      g.moveTo(-5, -2).quadraticCurveTo(0, -14, 5, -2).fill(P.armor);
      g.moveTo(-14, -2).lineTo(-2, 9).moveTo(14, -2).lineTo(2, 9).moveTo(0, -2).lineTo(0, 8).stroke(ink(1.6));
      g.roundRect(-4, 7, 8, 9, 3).fill(P.armor).stroke(ink(2));
      break;
    case 'wave':
      for (const x of [-8, 2]) g.poly([x - 4, -12, x + 8, 0, x - 4, 12, x, 0]).fill(0xd8463a).stroke(ink(2.2));
      break;
    case 'lock':
      g.roundRect(-8, -12, 16, 16, 7).stroke({ width: 5, color: P.ink }).stroke({ width: 2.5, color: P.steelHi });
      g.roundRect(-11, -3, 22, 16, 4).fill(0xffc93c).stroke(ink(2.5));
      g.circle(0, 4, 2.5).fill(P.ink);
      break;
    case 'upgrade':
      g.poly([0, -14, 12, 0, 5, 0, 5, 12, -5, 12, -5, 0, -12, 0]).fill(0xffc93c).stroke(ink(2.5));
      break;
    case 'sell':
      g.poly(hex(0, 2, 12)).fill(0xffc93c).stroke(ink(2.2));
      g.moveTo(-14, -10).lineTo(14, 12).stroke({ width: 4, color: P.ink, cap: 'round' });
      break;
    case 'rally':
      g.moveTo(-5, 13).lineTo(-5, -13).stroke({ width: 4, color: P.ink, cap: 'round' });
      g.moveTo(-5, 13).lineTo(-5, -13).stroke({ width: 2, color: P.armor, cap: 'round' });
      g.poly([-4, -13, 12, -7, -4, -1]).fill(P.accent).stroke(ink(2));
      break;
    case 'pause':
      g.roundRect(-9, -11, 6, 22, 2).fill(P.armor).stroke(ink(2));
      g.roundRect(3, -11, 6, 22, 2).fill(P.armor).stroke(ink(2));
      break;
    case 'check':
      g.moveTo(-9, 0).lineTo(-3, 7).lineTo(10, -8).stroke({ width: 7, color: P.ink, cap: 'round', join: 'round' });
      g.moveTo(-9, 0).lineTo(-3, 7).lineTo(10, -8).stroke({ width: 4, color: P.armor, cap: 'round', join: 'round' });
      break;
    case 'skip':
      for (const x of [-8, 3]) g.poly([x - 3, -10, x + 7, 0, x - 3, 10]).fill(P.armor).stroke(ink(2));
      break;
  }
  return c;
}

function hex(cx: number, cy: number, r: number) {
  const pts: number[] = [];
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9); }
  return pts;
}
export function star(cx: number, cy: number, R: number, r: number) {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R;
    pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  return pts;
}

/** Khung tròn chân dung: nền, viền, mặt nạ cắt tròn, nhân vật bên trong phóng to. */
export function portraitFrame(inner: Container, opts: { bg: number; ring: number; scale: number; offsetY: number }): Container {
  const c = new Container();
  const bg = new Graphics().circle(0, 0, 19).fill(opts.bg);
  const mask = new Graphics().circle(0, 0, 18).fill(0xffffff);
  inner.scale.set(opts.scale);
  inner.position.set(0, opts.offsetY);
  inner.mask = mask;
  const ring = new Graphics().circle(0, 0, 19).stroke({ width: 3, color: opts.ring }).circle(0, 0, 20.5).stroke(ink(1.5));
  c.addChild(bg, inner, mask, ring);
  return c;
}
