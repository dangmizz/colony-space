// Bảng thông tin gọn của hero hoặc địch đang chọn: chân dung, tên, thanh máu, vài biểu tượng. Một khung cỡ cố định, chỉ dựng lại khi đổi người.

import { Container, Graphics, Text } from 'pixi.js';
import { cut, portraitFrame } from '../art/icons';
import { Art } from '../art/registry';
import { C, fit, plain, txt } from './draw';
import { HUD_Z, ROW_Y, rowLift, strips, type View } from './hud';

export const INFO_W = 256, INFO_H = 50;
type Glyph = 'dao' | 'tam' | 'hoi' | 'mang';
export interface Info {
  /** Loài hoặc hero: "enemy.soithep", "hero.an". */
  id: string; name: string; line: number;
  hp: number; maxHp: number; shield: number; maxShield: number;
  /** Bốn ô bên phải: [hàng trên, hàng dưới] của hai cột. */
  dps: number; armor?: number; lives?: number; reach?: string; respawn?: number;
  /** Tháp khắc chế có trong đội hình (id tháp). */
  weak?: string[];
}

/** Giáp ra số vạch: tới 25% một vạch, tới 50% hai, hơn nữa ba. */
export const armorPips = (a: number) => (a <= 0 ? 0 : a <= 0.25 ? 1 : a <= 0.5 ? 2 : 3);

function glyph(k: Glyph): Graphics {
  const g = new Graphics();
  if (k === 'dao') g.moveTo(-5, 5).lineTo(5, -5).stroke({ width: 2.4, color: C.armor, cap: 'round' }).moveTo(-5, 1).lineTo(-1, 5).stroke({ width: 1.8, color: C.accent, cap: 'round' });
  else if (k === 'tam') g.circle(0, 0, 4.6).stroke({ width: 1.6, color: C.armor }).moveTo(-7, 0).lineTo(-3, 0).moveTo(3, 0).lineTo(7, 0).moveTo(0, -7).lineTo(0, -3).moveTo(0, 3).lineTo(0, 7).stroke({ width: 1.6, color: C.accent });
  else if (k === 'hoi') g.arc(0, 0, 5, -1, 3.9).stroke({ width: 2.2, color: C.red, cap: 'round' }).poly([-1, -8, 5.5, -5, 0, -1]).fill(C.red);
  else g.moveTo(0, 6).bezierCurveTo(-12, -2, -5, -10, 0, -3.5).bezierCurveTo(5, -10, 12, -2, 0, 6).fill(C.red);
  return g;
}

/** Chân dung một loài địch trong khung vát góc, cỡ size điểm. */
export function foeFace(id: string, size: number, line: number): Container {
  const u = Art.unit(id), z = 38 / Math.max(26, u.height), a = Art.actor(id), inner = new Container();
  a.update(0); a.root.scale.set(z); a.root.y = -(u.center ?? -u.height / 2) * z; inner.addChild(a.root);
  const c = portraitFrame(inner, line); c.scale.set(size / 40); return c;
}

export class InfoPanel {
  readonly root = new Container();
  private body = new Container();
  private hpG = new Graphics(); private hpT: Text = txt('', 10);
  private key = ''; private num = '';
  private box = { x: 0, y: 0, w: 0, h: 0 };

  constructor() { this.root.visible = false; this.hpT.anchor.set(0.5); this.root.addChild(this.body, this.hpG, this.hpT); }

  /** Khung chạm, tính bằng điểm màn hình; đang ẩn thì không có. */
  get rect() { return this.root.visible ? this.box : undefined; }

  show(d: Info | undefined) {
    this.root.visible = !!d;
    if (!d) return;
    const key = [d.id, d.name, d.dps, d.armor === undefined ? '' : armorPips(d.armor), d.lives, d.reach, d.respawn, d.weak?.join()].join('|');
    if (key !== this.key) { this.key = key; this.build(d); }
    const hp = Math.max(0, Math.ceil(d.hp)), sh = Math.max(0, Math.ceil(d.shield)), num = `${hp}/${Math.ceil(d.maxHp)}/${sh}`;
    if (num === this.num) return;
    this.num = num;
    const x = -INFO_W / 2 + 54, w = 102, all = d.maxHp + Math.max(d.maxShield, d.shield), a = w * Math.min(1, d.hp / all), b = w * Math.min(1, d.shield / all), g = this.hpG.clear();
    g.rect(x - 1, 3, w + 2, 15).fill(0x0f0e10);
    if (a > 0) g.rect(x, 4, a, 13).fill(d.hp / d.maxHp > 0.3 ? 0x3f9d4c : 0xb8402a).rect(x, 4, a, 4).fill({ color: 0xffffff, alpha: 0.18 });
    if (b > 0) g.rect(x + a, 4, b, 13).fill(0x2f86b8).rect(x + a, 4, b, 4).fill({ color: 0xffffff, alpha: 0.18 });
    this.hpT.text = sh ? `${hp} + ${sh}` : `${hp}/${Math.ceil(d.maxHp)}`; this.hpT.scale.set(1); fit(this.hpT, w - 4); this.hpT.position.set(x + w / 2, 10.5);
  }

  private build(d: Info) {
    const c = this.body, L = -INFO_W / 2;
    c.removeChildren().forEach(o => o.destroy({ children: true }));
    c.addChild(new Graphics().poly(cut(INFO_W, INFO_H, 9, 0, 3)).fill({ color: 0x000000, alpha: 0.4 }).poly(cut(INFO_W, INFO_H, 9)).fill({ color: 0x1c1b1e, alpha: 0.94 }).stroke({ width: 1.6, color: C.line }));
    const por = d.id.startsWith('hero.') ? Art.portrait(d.id, 42, d.line) : foeFace(d.id, 42, d.line);
    por.position.set(L + 26, 0); c.addChild(por);
    const name = fit(plain(d.name, 13.5, C.gold, { fontWeight: '700' }), 104); name.anchor.set(0, 0.5); name.position.set(L + 54, -11); c.addChild(name);
    const cell = (k: Glyph, s: string, x: number, y: number) => { const g = glyph(k), t = fit(plain(s, 12, C.armor, { fontWeight: '700' }), 30); g.position.set(x, y); t.anchor.set(0, 0.5); t.position.set(x + 11, y); c.addChild(g, t); };
    const A = L + 168, B = L + 216;
    if (d.armor !== undefined) {
      const n = armorPips(d.armor), g = new Graphics().poly([A - 5, -16, A, -18, A + 5, -16, A + 4.4, -9, A, -5, A - 4.4, -9]).fill(n ? C.armor : 0x6b6259);
      for (let i = 0; i < 3; i++) g.rect(A + 10 + i * 8, -16, 6.6, 9).fill(i < n ? C.gold : 0x3a3733);
      c.addChild(g);
    } else if (d.reach) cell('tam', d.reach, A, -11);
    cell('dao', d.dps > 0 ? `${d.dps}` : '–', A, 11);
    if (d.lives !== undefined) cell('mang', `−${d.lives}`, B, -11);
    if (d.respawn !== undefined) cell('hoi', `${d.respawn}s`, B, -11);
    if (d.weak?.length) {
      const t = plain('Sợ', 10, 0x7dffd2, { fontWeight: '700' }); t.position.set(B, 11); c.addChild(t);
      const one = d.weak.length === 1; d.weak.slice(0, 2).forEach((w, i) => { const q = Art.towerIcon(w, one ? 20 : 15); q.position.set(B + (one ? 20 : 15 + i * 13), 11); c.addChild(q); });
    }
  }

  /** Nằm ngay bên phải hàng nút; vật phẩm chiếm hết chỗ thì nằm trên hàng nút. */
  place(v: View, heroes: number, ults: boolean, items: number) {
    const st = strips(v, heroes, ults, items), right = Math.min(st.right, v.LW - v.safe.r), k = Math.min(v.ui * 0.9, (v.LW - v.safe.l - v.safe.r - 16) / INFO_W), w = INFO_W * k, h = INFO_H * k;
    const inside = w + 18 <= right - st.left;
    const x = Math.max(v.safe.l + 8 + w / 2, Math.min(v.LW - v.safe.r - 8 - w / 2, st.left + 10 + w / 2)), y = inside ? v.LH - rowLift(v.safe.b) + ROW_Y * v.ui * HUD_Z : st.top - 4 - h / 2;
    this.root.scale.set(k); this.root.position.set(x, y); this.box = { x: x - w / 2, y: y - h / 2, w, h };
  }
}
