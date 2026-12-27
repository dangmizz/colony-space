// Biểu tượng 15 mẫu đồ (tấm ảnh "do"). Màu khung là bậc, số đèn dưới đáy cũng là bậc để khỏi phải phân biệt bằng màu.

import { Container, Graphics } from 'pixi.js';
import { cut } from './icons';
import { Art } from './registry';
import { atlas } from './sprite/atlas';

export const RARITY = [0x6fd36a, 0x5fb4ff, 0xb98bff, 0xffa63d];

/** Ô đồ vát góc, cỡ `size`; `r` là bậc, -1 là chưa có (vẽ mờ, trừ khi `clear`: để khoe món có thể nhận). */
export function gearIcon(m: string, r: number, size = 40, clear = false): Container {
  const c = new Container(), line = RARITY[r] ?? 0x5a554e;
  c.addChild(new Graphics().poly(cut(39, 39, 7)).fill(0x17181d).stroke({ width: 2, color: line }));
  if (r >= 0) { const g = atlas('fx').sprite('quang', false, c); g.anchor.set(0.5); g.scale.set(34 / g.texture.width); g.tint = line; g.alpha = 0.55; g.blendMode = 'add'; }
  // trong trận không giữ sẵn tấm này (chỉ bảng kết quả mới cần), nên chưa có thì nạp rồi gắn vào sau
  const hold = c.addChild(new Container()), put = () => {
    const s = atlas('do').sprite(m, false, hold); s.anchor.set(0.5); s.scale.set((r < 0 ? 28 : 31) / Math.max(s.texture.width, s.texture.height)); s.y = r < 0 ? 0 : -1.5;
    if (r < 0 && !clear) { s.tint = 0x55565c; s.alpha = 0.6; }
  };
  if (Art.ready(['do'])) put(); else Art.need(['do']).then(() => { if (!c.destroyed) put(); }, () => {});
  if (r >= 0) { const p = new Graphics(); for (let i = 0; i < 4; i++) p.circle((i - 1.5) * 5, 16.2, 1.6).fill(i <= r ? line : 0x3a3833); c.addChild(p); }
  c.scale.set(size / 40); return c;
}
