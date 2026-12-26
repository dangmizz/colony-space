// Biểu tượng 15 mẫu đồ, vẽ bằng mã. Màu khung là bậc, số chấm dưới đáy cũng là bậc để khỏi phải phân biệt bằng màu.

import { Container, Graphics } from 'pixi.js';
import { cut } from './icons';

export const RARITY = [0x6fd36a, 0x5fb4ff, 0xb98bff, 0xffa63d];
const S = 0xe9dcbc, D = 0x7c7264, K = 0x1a181b, ICE = 0x9fe6ff, LAS = 0x6dffcf, VOLT = 0xc79bff, MOSS = 0x9fc45a, HOT = 0xff8a2c;
const gun = (g: Graphics) => g.poly([-15, -4, 8, -4, 8, 3, -3, 3, -5, 11, -11, 11, -9, 3, -15, 3]).fill(S).rect(8, -2.5, 8, 4).fill(D);
const vest = (g: Graphics, c = S) => g.poly([-13, -12, -6, -14, -4, -9, 4, -9, 6, -14, 13, -12, 11, 13, -11, 13]).fill(c);
const cap = (g: Graphics, c = S) => g.moveTo(-14, 5).bezierCurveTo(-14, -17, 14, -17, 14, 5).closePath().fill(c).rect(-16, 4, 32, 4).fill(D);
const boot = (g: Graphics, c = S) => g.poly([-8, -13, 3, -13, 3, 2, 14, 5, 14, 11, -8, 11]).fill(c).rect(-9, 10, 24, 3.6).fill(D);
const DRAW: Record<string, (g: Graphics) => void> = {
  luoigat: g => { g.moveTo(-9, 14).lineTo(5, -12).stroke({ width: 3.6, color: D, cap: 'round' }).moveTo(6, -13).bezierCurveTo(-4, -17, -14, -11, -15, -1).bezierCurveTo(-9, -8, -3, -9, 4, -8).closePath().fill(S); },
  buabang: g => { g.moveTo(0, 15).lineTo(0, -4).stroke({ width: 4, color: D, cap: 'round' }).poly(cut(27, 14, 4, 0, -7)).fill(ICE).rect(-2, -14, 4, 14).fill(0xffffff); },
  kiemplasma: g => { g.moveTo(-5, 6).lineTo(12, -13).stroke({ width: 5.5, color: LAS, cap: 'round' }).moveTo(-5, 6).lineTo(12, -13).stroke({ width: 2, color: 0xffffff, cap: 'round' }).moveTo(-13, 14).lineTo(-6, 7).stroke({ width: 5, color: S, cap: 'round' }).moveTo(-10, 2).lineTo(-1, 11).stroke({ width: 3, color: D, cap: 'round' }); },
  sungbaotu: g => { gun(g); g.circle(-2, -9, 4).circle(6, -10, 2.8).circle(-9, -8, 2.6).fill(MOSS); },
  sungphakieu: g => { gun(g); g.poly([16, -7, 16, 6, 9, 0]).fill(HOT); },
  sungxungdien: g => { gun(g); g.poly([2, -16, -6, -7, -1, -7, -3, -1, 6, -10, 1, -10]).fill(VOLT); },
  giapphanluc: g => { vest(g); g.poly([0, -4, 7, 0, 5, 8, 0, 11, -5, 8, -7, 0]).fill(ICE); },
  giapkhangdoc: g => { vest(g, MOSS); g.circle(0, 3, 5).fill(K).circle(0, 3, 2).fill(S); },
  giaptoatau: g => { vest(g, D); for (const y of [-4, 2, 8]) g.rect(-10, y, 20, 3); g.fill(S); },
  nonlockhi: g => { cap(g, MOSS); g.circle(-6, 11, 4.4).circle(6, 11, 4.4).fill(S).circle(-6, 11, 1.8).circle(6, 11, 1.8).fill(K); },
  nonchihuy: g => { cap(g); g.poly([0, -10, 2, -5, 7, -5, 3, -2, 5, 3, 0, 0, -5, 3, -3, -2, -7, -5, -2, -5]).fill(0xe04f35); },
  nontongquan: g => { cap(g, 0x5b4a72); g.poly([-9, -8, -5, -16, 0, -10, 5, -16, 9, -8]).fill(0xffd166); },
  ungmuoi: g => { boot(g); g.rect(-8, -13, 11, 5).fill(0xffffff); },
  giayrutco: g => { boot(g, MOSS); g.arc(-1, -3, 5, -2.6, 1.6).stroke({ width: 2.6, color: 0xffffff, cap: 'round' }); },
  giaydongluc: g => { boot(g, D); g.poly([-9, 0, -16, 3, -9, 6]).poly([-9, 6, -17, 10, -9, 11]).fill(HOT); },
};

/** Ô đồ vát góc, cỡ `size`; `r` là bậc, -1 là chưa có (vẽ mờ). */
export function gearIcon(m: string, r: number, size = 40): Container {
  const c = new Container(), line = RARITY[r] ?? 0x5a554e, g = new Graphics();
  c.addChild(new Graphics().poly(cut(39, 39, 7)).fill(r < 0 ? 0x1f1e21 : 0x2b282e).stroke({ width: 2.4, color: line }), g);
  DRAW[m]?.(g); g.scale.set(0.86); g.y = -1.5; if (r < 0) g.alpha = 0.25;
  if (r >= 0) { const p = new Graphics(); for (let i = 0; i <= r; i++) p.circle((i - r / 2) * 5.4, 16, 1.7); p.fill(line); c.addChild(p); }
  c.scale.set(size / 40); return c;
}
