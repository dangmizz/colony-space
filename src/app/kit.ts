// Đồ nghề giao diện Orbital: khung thép, nút, bảng tên cắt từ ảnh (tấm "menu"), co giãn mà góc không méo.

import { Container, Graphics, NineSliceSprite, Sprite } from 'pixi.js';
import { Art } from '../art/registry';
import { cut } from '../art/icons';
import { C, plain } from './draw';
import type { SheetHost } from './sheets';

/** Ảnh hai trang Orbital cần; trang Hero thêm hero cỡ lớn và nền khoang giáp. */
export const MENU = ['menu:menu'], HERO_MENU = ['menu:menu', 'menu:do', 'menu:kynang', 'menu:heroto', 'menu:khoang.webp'];
/** Góc giữ nguyên khi kéo giãn, điểm ảnh. */
const EDGE = { bang: 74, cot: 74, o: 36, ten: 48, nut: 44, nut2: 44 } as const;

/** Một khung kéo giãn, tâm ở (0, 0). `k` = cỡ của góc so với ảnh gốc. */
export function frame(id: keyof typeof EDGE, w: number, h: number, k: number): NineSliceSprite {
  const t = Art.sheet('menu').tex('k.' + id), e = EDGE[id], v = Math.min(e, t.height / 2 - 1);
  const s = new NineSliceSprite({ texture: t, leftWidth: e, rightWidth: e, topHeight: v, bottomHeight: v, width: w / k, height: h / k });
  s.scale.set(k); s.position.set(-w / 2, -h / 2); return s;
}
/** Tấm nền tối có khung thép, tâm ở (x, y). */
export function board(h: SheetHost, id: 'bang' | 'cot', x: number, y: number, w: number, hgt: number, k = 0.24, alpha = 0.9) {
  const c = new Container(); c.position.set(x, y);
  c.addChild(new Graphics().poly(cut(w - 3, hgt - 3, 60 * k)).fill({ color: 0x17181d, alpha }), frame(id, w, hgt, k)); h.box.addChild(c); return c;
}
/** Bảng tên hai đầu nhọn. */
export function plate(h: SheetHost, x: number, y: number, w: number, hgt: number) { const c = new Container(); c.position.set(x, y); c.addChild(frame('ten', w, hgt, hgt / 73)); h.box.addChild(c); return c; }
/** Nút thép; `main` là nút hổ phách. */
export function steelButton(h: SheetHost, label: string, x: number, y: number, w: number, hgt: number, main: boolean, onTap: () => void, on = true, size = 13) {
  const v = new Container(); v.position.set(x, y);
  v.addChild(frame(main && on ? 'nut' : 'nut2', w, hgt, hgt / 80));
  const t = plain(label, size, main && on ? 0x1d140a : C.armor, { fontWeight: '700' }); t.scale.set(Math.min(1, (w - hgt * 0.75) / t.width)); v.addChild(t);
  if (!on) v.alpha = 0.6;
  h.box.addChild(v); h.hit(v, w, Math.max(38, hgt), onTap); return v;
}
/** Ảnh trong tấm "menu", vừa khít cỡ `size`. */
export function pic(name: string, size: number, sheet = 'menu'): Sprite { const s = Art.sheet(sheet).sprite(name); s.anchor.set(0.5); s.scale.set(size / Math.max(s.texture.width, s.texture.height)); return s; }
/** Đai ốc: ký hiệu linh kiện. */
export function nut(size: number) { const g = new Graphics(), a = Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * size / 2, Math.sin(i * Math.PI / 3) * size / 2]).flat(); return g.poly(a).fill(0xb9b2a4).stroke({ width: 1.6, color: 0x4a4640 }).circle(0, 0, size * 0.2).fill(0x1c1b1e).stroke({ width: 1.2, color: 0x4a4640 }); }
/** Quầng sáng màu, đặt sau vật. */
export function glow(size: number, color: number, alpha = 0.6): Sprite { const s = Art.sheet('fx').sprite('quang'); s.anchor.set(0.5); s.scale.set(size / s.texture.width); s.tint = color; s.alpha = alpha; s.blendMode = 'add'; return s; }
