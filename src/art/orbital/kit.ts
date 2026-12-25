// Bộ hình "Orbital Industrial": giáp gốm màu cát, khung thép súng tối, dải đèn hổ phách.
// Mỗi tháp có một màu năng lượng riêng. Hình dựng bằng mã, đổ khối 3/4 bằng ba sắc mỗi màu
// (mặt trên sáng, mặt trước, mặt khuất) và một lớp phát sáng cộng màu thay cho bloom.

import { Graphics } from 'pixi.js';

export const O = {
  tan: 0xd6c3a0, tanHi: 0xf1e3c6, tanLo: 0xa8936f, tanDeep: 0x7a6650,
  gun: 0x343944, gunHi: 0x515966, gunLo: 0x22262e, gunDeep: 0x14171c,
  line: 0x0d0f13,
  amber: 0xffa53a, amberHi: 0xffe2a6,
  copper: 0xc7713a, copperHi: 0xf4ab6c, copperLo: 0x7b3f1e,
  pulse: 0xffb347, pulseHi: 0xfff0c2,
  mortar: 0xff7a24, mortarHi: 0xffd38a,
  arc: 0xb07aff, arcHi: 0xf1e4ff,
  cryo: 0x5ff0cc, cryoHi: 0xd9fff5, cryoTank: 0x8fd9c0,
  rail: 0xff4f72, railHi: 0xffd2dc,
};

export const edge = (w = 1.3, a = 0.9) => ({ width: w, color: O.line, alpha: a, join: 'round' as const, cap: 'round' as const });

/** Hình chữ nhật vát góc. */
export function cham(x: number, y: number, w: number, h: number, c = 2): number[] {
  c = Math.min(c, w / 2, h / 2);
  return [x + c, y, x + w - c, y, x + w, y + c, x + w, y + h - c, x + w - c, y + h, x + c, y + h, x, y + h - c, x, y + c];
}

export type Shade = { top: number; front: number; low?: number };
export const TAN: Shade = { top: O.tanHi, front: O.tan, low: O.tanLo };
export const GUN: Shade = { top: O.gunHi, front: O.gun, low: O.gunLo };

/**
 * Khối hộp 3/4: (x, y) là góc trên-trái của mặt trước, d là độ dày mặt trên nhìn thấy.
 * Nửa dưới mặt trước tối dần để có cảm giác ánh sáng từ trên.
 */
export function block(g: Graphics, x: number, y: number, w: number, h: number, d: number, s: Shade, c = 2.5) {
  g.poly(cham(x, y - d, w, h + d, c)).fill(s.front);
  if (s.low !== undefined) g.poly(cham(x, y + h * 0.55, w, h * 0.45, c)).fill({ color: s.low, alpha: 0.75 });
  if (d > 0) g.poly(cham(x, y - d, w, d + 0.5, c)).fill(s.top);
  g.moveTo(x + c, y).lineTo(x + w - c, y).stroke({ width: 0.9, color: 0xffffff, alpha: 0.35 });
  g.poly(cham(x, y - d, w, h + d, c)).stroke(edge());
}

/** Đa giác giáp tự do, có viền mảnh và một đường sáng ở cạnh trên (hai điểm đầu). */
export function plate(g: Graphics, pts: number[], color: number, hi = true) {
  g.poly(pts).fill(color).stroke(edge());
  if (hi && pts.length >= 4) g.moveTo(pts[0], pts[1]).lineTo(pts[2], pts[3]).stroke({ width: 1, color: 0xffffff, alpha: 0.4 });
}

/** Quầng sáng mềm: nhiều vòng đồng tâm mờ dần. Vẽ vào lớp có blendMode 'add'. */
export function glow(g: Graphics, x: number, y: number, r: number, color: number, a = 0.5, rings = 5) {
  for (let i = rings; i >= 1; i--) g.circle(x, y, (r * i) / rings).fill({ color, alpha: (a / rings) * 1.2 });
}
export function glowEllipse(g: Graphics, x: number, y: number, rx: number, ry: number, color: number, a = 0.5, rings = 4) {
  for (let i = rings; i >= 1; i--) g.ellipse(x, y, (rx * i) / rings, (ry * i) / rings).fill({ color, alpha: (a / rings) * 1.2 });
}

/** Dải đèn: lõi sáng + viền màu; thêm quầng vào lớp phát sáng nếu có. */
export function strip(g: Graphics, x: number, y: number, w: number, h: number, color: number, core: number, glowG?: Graphics) {
  g.roundRect(x, y, w, h, Math.min(w, h) / 2).fill(color);
  g.roundRect(x + w * 0.18, y + h * 0.25, w * 0.64, h * 0.5, Math.min(w, h) / 4).fill(core);
  if (glowG) for (let i = 3; i >= 1; i--) glowG.roundRect(x - i * 1.6, y - i * 1.6, w + i * 3.2, h + i * 3.2, 3 + i).fill({ color, alpha: 0.055 });
}

/** Ống trụ nằm ngang nhìn nghiêng (nòng, bình). Bóng trên/dưới tạo khối tròn. */
export function tube(g: Graphics, x: number, y: number, len: number, r: number, base: number, hiC: number, lowC: number) {
  g.roundRect(x, y - r, len, r * 2, Math.min(r * 0.5, 3)).fill(base);
  g.rect(x + 1, y - r + r * 0.25, len - 2, r * 0.45).fill({ color: hiC, alpha: 0.85 });
  g.rect(x + 1, y + r * 0.35, len - 2, r * 0.55).fill({ color: lowC, alpha: 0.8 });
  g.roundRect(x, y - r, len, r * 2, Math.min(r * 0.5, 3)).stroke(edge(1.2));
}

/**
 * Bệ tròn nhiều tấm: khung thép tối, các tấm giáp cát xếp vòng ở nửa trước,
 * mỗi tấm có khe đèn hổ phách. Gốc toạ độ = tâm ô tháp (mặt đất).
 */
export function plinth(g: Graphics, gl: Graphics, o: { rx: number; ry: number; h: number; panels?: number; lights?: boolean; deck?: number }) {
  const { rx, ry, h } = o;
  const n = o.panels ?? 7;
  const top = -h;
  // bóng đổ
  g.ellipse(2, 3, rx + 6, ry + 4).fill({ color: 0x000000, alpha: 0.35 });
  // thân thép
  g.ellipse(0, 0, rx, ry).fill(O.gunDeep);
  g.rect(-rx, top, rx * 2, h).fill(O.gunLo);
  g.ellipse(0, top, rx, ry).fill(O.gun);
  // tấm giáp nửa trước
  for (let i = 0; i < n; i++) {
    const a1 = Math.PI * (i / n) + 0.06, a2 = Math.PI * ((i + 1) / n) - 0.06;
    const c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
    const mid = (c1 + c2) / 2;
    // sáng bên trái, tối bên phải (nguồn sáng trên-trái)
    const col = mid > 0.45 ? O.tanLo : mid > -0.2 ? O.tan : O.tanHi;
    const inset = 0.92;
    const pts = [rx * c1, top + 2 + ry * s1 * inset, rx * c2, top + 2 + ry * s2 * inset, rx * c2, ry * s2 - 1, rx * c1, ry * s1 - 1];
    g.poly(pts).fill(col).stroke(edge(1.1));
    if (o.lights !== false && i % 2 === 1) {
      const lx = (rx * (c1 + c2)) / 2, ly = (top + ry * (s1 + s2) / 2 + ry * (s1 + s2) / 2) / 2 + 1;
      const lw = Math.max(3, Math.abs(rx * (c2 - c1)) * 0.5);
      strip(g, lx - lw / 2, ly - 1.2, lw, 2.4, O.amber, O.amberHi, gl);
    }
  }
  // mặt sàn trên
  g.ellipse(0, top, rx, ry).stroke(edge(1.3));
  g.ellipse(0, top, rx - 3, ry - 1.5).fill(O.gunHi);
  g.ellipse(0, top + 0.6, rx - 5, ry - 2.6).fill(O.gun);
  const d = o.deck ?? 0;
  if (d > 0) { g.ellipse(0, top, d, d * 0.42).fill(O.gunLo).stroke(edge(1)); }
}

/** Trụ tròn đứng (cổ tháp, cột). */
export function column(g: Graphics, y0: number, y1: number, rx: number, ry: number, s: Shade) {
  g.rect(-rx, y1, rx * 2, y0 - y1).fill(s.front);
  g.rect(-rx, y1, rx * 0.55, y0 - y1).fill({ color: 0xffffff, alpha: 0.12 });
  g.rect(rx * 0.35, y1, rx * 0.65, y0 - y1).fill({ color: 0x000000, alpha: 0.22 });
  g.ellipse(0, y0, rx, ry).fill(s.front);
  g.moveTo(-rx, y1).lineTo(-rx, y0).moveTo(rx, y1).lineTo(rx, y0).stroke(edge(1.2));
  g.ellipse(0, y0, rx, ry).stroke({ ...edge(1.2), alpha: 0.5 });
  g.ellipse(0, y1, rx, ry).fill(s.top).stroke(edge(1.2));
}

/** Ăng-ten nhỏ có đèn đỏ ở đầu, như trên bản tham khảo. */
export function antenna(g: Graphics, gl: Graphics, x: number, y: number, h: number, color = O.amber) {
  g.moveTo(x, y).lineTo(x, y - h).stroke({ width: 1.4, color: O.gunDeep, cap: 'round' });
  g.circle(x, y - h, 1.3).fill(color);
  glow(gl, x, y - h, 4, color, 0.5, 3);
}

/** Tia sét gấp khúc từ A tới B. */
export function bolt(ax: number, ay: number, bx: number, by: number, jag = 6, seg = 7): number[] {
  const pts = [ax, ay];
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  for (let i = 1; i < seg; i++) {
    const t = i / seg, o = (Math.random() - 0.5) * 2 * jag * Math.sin(t * Math.PI);
    pts.push(ax + dx * t + nx * o, ay + dy * t + ny * o);
  }
  pts.push(bx, by);
  return pts;
}
export function strokePath(g: Graphics, pts: number[], style: { width: number; color: number; alpha?: number }) {
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke({ ...style, join: 'round', cap: 'round' });
}

/**
 * Đầu tháp nhìn nghiêng, quay mặt sang phải trong hệ toạ độ riêng.
 * Trên bản đồ 3/4, đầu chỉ lật trái/phải và ngóc lên/chúc xuống vừa phải; nòng co ngắn khi chĩa về phía người xem.
 */
export function headPose(aim: number, maxTilt = 0.5) {
  const c = Math.cos(aim), s = Math.sin(aim);
  const flip = c >= 0 ? 1 : -1;
  const tilt = Math.atan2(s * maxTilt, Math.abs(c) + 0.15);
  const reach = 0.72 + 0.28 * Math.abs(c);
  return { flip, rot: flip * tilt, reach };
}
/** Điểm (lx, ly) trong hệ đầu tháp -> toạ độ của root. */
export function headPoint(px: number, py: number, pose: { flip: number; rot: number }, lx: number, ly: number) {
  const x = lx * pose.flip, cr = Math.cos(pose.rot), sr = Math.sin(pose.rot);
  return { x: px + x * cr - ly * sr, y: py + x * sr + ly * cr };
}
