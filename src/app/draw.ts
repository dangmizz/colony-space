// Hình khối màu tạm cho Phase 0 (Phase 1 thay bằng hình thật). Bảng màu theo Master Plan.

import { Container, Graphics, Text, TextStyleOptions } from 'pixi.js';

export const C = {
  sand: 0xe9c083, sandDark: 0xd4a764, road: 0xc99a5b, roadEdge: 0xb5844a,
  teal: 0x2fa7a0, armor: 0xf3f6f4, accent: 0xf0562b, robot: 0x7d3a63, bio: 0x9ccc2e,
  ink: 0x1b2430, gold: 0xffc93c, red: 0xe23b3b, ice: 0x8fe3ff, hp: 0x5bd16a, dim: 0x000000,
};

export function txt(s: string, size: number, color = C.armor, opts: TextStyleOptions = {}): Text {
  const t = new Text({
    text: s,
    style: {
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', fontSize: size, fill: color,
      fontWeight: '700', stroke: { color: C.ink, width: Math.max(2, size / 6), join: 'round' }, ...opts,
    },
  });
  t.anchor.set(0.5);
  return t;
}

/** Vẽ tháp tại gốc toạ độ; s = tỷ lệ (1 = kích thước trên bản đồ). */
export function drawTower(g: Graphics, type: string, level: number, s = 1) {
  g.clear();
  const ink = { width: 2.5 * s, color: C.ink };
  // bệ
  g.roundRect(-18 * s, -6 * s, 36 * s, 20 * s, 5 * s).fill(0x8a8f98).stroke(ink);
  switch (type) {
    case 'machinegun':
      g.roundRect(-13 * s, -20 * s, 26 * s, 20 * s, 6 * s).fill(C.armor).stroke(ink);
      g.rect(-4 * s, -17 * s, 8 * s, 8 * s).fill(C.accent);
      break;
    case 'cannon':
      g.circle(0, -12 * s, 14 * s).fill(0x4a5260).stroke(ink);
      g.circle(0, -12 * s, 6 * s).fill(C.accent).stroke({ width: 2 * s, color: C.ink });
      break;
    case 'frozen':
      g.poly([0, -34 * s, 12 * s, -12 * s, 0, 2 * s, -12 * s, -12 * s]).fill(C.ice).stroke(ink);
      g.poly([0, -26 * s, 5 * s, -12 * s, 0, -4 * s, -5 * s, -12 * s]).fill(0xffffff);
      break;
    case 'barrack':
      g.poly([-16 * s, 0, 0, -24 * s, 16 * s, 0]).fill(C.armor).stroke(ink);
      g.rect(-5 * s, -9 * s, 10 * s, 9 * s).fill(C.accent).stroke({ width: 2 * s, color: C.ink });
      break;
  }
  for (let i = 0; i < level; i++) g.circle((-6 + i * 12) * s - (level - 1) * 0 * s, 9 * s, 3 * s).fill(C.gold).stroke({ width: 1.5 * s, color: C.ink });
}

/** Nòng súng xoay theo mục tiêu. */
export function drawBarrel(g: Graphics, type: string) {
  g.clear();
  if (type === 'machinegun') g.roundRect(0, -3, 20, 6, 2).fill(0x30363f).stroke({ width: 2, color: C.ink });
  else if (type === 'cannon') g.roundRect(0, -5, 20, 10, 3).fill(0x30363f).stroke({ width: 2, color: C.ink });
}

export function drawEnemy(g: Graphics, type: string, size: number) {
  g.clear();
  const ink = { width: 2.5, color: C.ink };
  if (type === 'chuotmay') {
    g.roundRect(-size, -size * 0.7, size * 2, size * 1.4, 4).fill(C.robot).stroke(ink);
    g.rect(size * 0.3, -size * 0.35, size * 0.5, size * 0.4).fill(C.red);
    g.rect(-size * 1.5, -2, size * 0.6, 4).fill(C.ink);
  } else if (type === 'xeui') {
    g.roundRect(-size, -size * 0.8, size * 2, size * 1.6, 3).fill(0x5e2b4b).stroke(ink);
    g.rect(size * 0.9, -size * 0.9, size * 0.35, size * 1.8).fill(0x9aa1ab).stroke({ width: 2, color: C.ink });
    g.rect(-size * 0.5, -size * 0.45, size * 0.9, size * 0.5).fill(C.robot);
    g.rect(size * 0.2, -size * 0.3, size * 0.35, size * 0.3).fill(C.red);
  } else {
    g.roundRect(-size, -size, size * 2, size * 2, 3).fill(C.robot).stroke(ink);
    g.rect(size * 0.1, -size * 0.5, size * 0.6, size * 0.5).fill(C.red);
  }
}

export function drawHero(g: Graphics, type: string) {
  g.clear();
  const ink = { width: 2.5, color: C.ink };
  g.ellipse(0, 10, 13, 5).fill({ color: C.ink, alpha: 0.25 });
  g.roundRect(-10, -14, 20, 24, 8).fill(C.armor).stroke(ink);
  g.roundRect(-7, -10, 14, 7, 3).fill(type === 'vy' ? C.red : C.accent);
  if (type === 'an') g.roundRect(8, -8, 7, 18, 3).fill(C.teal).stroke({ width: 2, color: C.ink });
  else g.roundRect(6, -2, 16, 4, 2).fill(0x30363f).stroke({ width: 1.5, color: C.ink });
}

export function drawSoldier(g: Graphics) {
  g.clear();
  g.ellipse(0, 6, 7, 3).fill({ color: C.ink, alpha: 0.25 });
  g.roundRect(-6, -9, 12, 15, 5).fill(C.armor).stroke({ width: 2, color: C.ink });
  g.rect(-4, -6, 8, 4).fill(C.accent);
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
export function makeButton(label: string, w: number, h: number, fill = C.accent, size = 18): { view: Container; bg: Graphics; label: Text } {
  const view = new Container();
  const bg = new Graphics();
  bg.roundRect(-w / 2, -h / 2, w, h, Math.min(14, h / 3)).fill(fill).stroke({ width: 3, color: C.ink });
  const t = txt(label, size);
  view.addChild(bg, t);
  return { view, bg, label: t };
}
