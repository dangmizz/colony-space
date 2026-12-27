// Cây nâng cấp: bốn cột thép, mỗi cột một nhánh, đi từ trên xuống; hai ô cạnh nhau là chọn một. Bên phải là món đang xem.

import { Container, Graphics } from 'pixi.js';
import { Art } from '../art/registry';
import { cut } from '../art/icons';
import { audio } from '../audio/audio';
import { DATA, UpgradeDef, upgradeOpen } from '../core/data';
import { Meta, saveMeta, starsTotal } from '../save/save';
import { C, fit, plain, txt } from './draw';
import { board, frame, glow, MENU, pic, plate, steelButton } from './kit';
import { L, left, SheetHost, T } from './sheets';
import { GROWTH } from '../core/growth';
import { DROP, ultLevel } from '../save/growth';
import { upButtons } from './hero-page';

export const freeStars = (m: Meta) => starsTotal(m) - m.upgrades.reduce((a, id) => a + (DATA.upgrades.find(u => u.id === id)?.cost ?? 0), 0);
const BRANCH: [string, string, number][] = [['Vũ Khí', 'canh.vk', 0xffb347], ['Hero', 'canh.hero', 0x7fe4ff], ['Đổ Bộ', 'canh.db', 0x2bf5a6], ['Phản Ứng', 'canh.pu', 0xb07aff]];
const COL = 113, ROW = 45, TILE = 38;
let picked = 'ongngam';

const rivalOf = (u: UpgradeDef) => DATA.upgrades.find(o => o.branch === u.branch && o.tier === u.tier && o.id !== u.id);
function blocked(owned: string[], u: UpgradeDef) { const r = rivalOf(u); return r && owned.includes(r.id) ? `Đã chọn ${r.name}. Muốn đổi thì chia lại sao.` : 'Mua ô phía trên trước.'; }

export function drawUpgrades(h: SheetHost) {
  const m = h.meta, free = freeStars(m), own = m.upgrades;
  if (!h.art(MENU)) { h.box.addChild(plain('Đang tải hình...', 14, C.muted)); steelLess(h); return; }
  plate(h, L + 82, T + 20, 148, 30).addChild(txt('Nâng cấp', 18));
  const st = Art.icon('star', 22); st.position.set(L + 182, T + 20); h.box.addChild(st); left(h, `còn ${free} sao`, L + 197, T + 20, 14, C.gold, 0, true);
  steelButton(h, 'Chia lại', L + 408, T + 20, 96, 30, false, () => { m.upgrades = []; saveMeta(m); audio.play('sell'); h.redraw(); }, own.length > 0);
  steelButton(h, 'Xong', L + 530, T + 20, 122, 30, false, () => h.close());

  BRANCH.forEach(([name, scene, color], b) => {
    const cx = L + 64 + b * COL, list = DATA.upgrades.filter(u => u.branch === name), top = T + 40;
    board(h, 'cot', cx, top + 145, COL - 4, 290, 0.17);
    // cảnh của nhánh, cắt theo góc khung
    const sc = pic(scene, COL - 12), mask = new Graphics().poly(cut(COL - 12, 44, 7)).fill(0xffffff); sc.position.set(cx, top + 27); mask.position.set(cx, top + 27); sc.mask = mask; h.box.addChild(sc, mask);
    // Thả Dù có cấp riêng, nâng bằng Lõi: chạm vào cảnh của nhánh Đổ Bộ
    if (name === 'Đổ Bộ') {
      const c = new Container(), on = picked === DROP; c.position.set(cx, top + 22); c.addChild(new Graphics().poly(cut(92, 24, 6)).fill({ color: 0x17181d, alpha: 0.88 }).stroke({ width: 1.8, color: on ? 0xffffff : C.accent }));
      const ic = Art.icon('drop', 18), t = fit(plain(`Thả Dù · cấp ${ultLevel(m, DROP)}`, 10.5, C.gold, { fontWeight: '700' }), 66); ic.x = -35; t.x = 10; c.addChild(ic, t); h.box.addChild(c); h.hit(c, COL - 8, 46, () => { picked = DROP; audio.play('tap'); h.redraw(); });
    }
    const np = plate(h, cx, top + 50, 92, 17); np.addChild(fit(plain(name, 11.5, C.armor, { fontWeight: '700' }), 66));
    const y0 = top + 81, wire = new Graphics(); h.box.addChild(wire);
    const place = (u: UpgradeDef) => { const pair = list.filter(o => o.tier === u.tier); return { x: cx + (pair.length > 1 ? (pair.indexOf(u) - 0.5) * 50 : 0), y: y0 + u.tier * ROW }; };
    for (const u of list) if (u.tier) {
      const p = place(u), on = own.includes(u.id), y = p.y - ROW / 2;
      wire.moveTo(cx, y - 3).lineTo(cx, y).lineTo(p.x, y).lineTo(p.x, y + 3).stroke({ width: 3, color: on ? color : C.line });
    }
    for (const u of list) if (u.tier && own.includes(u.id)) { const p = place(u), y = p.y - ROW / 2; wire.moveTo(cx, y - 3).lineTo(cx, y).lineTo(p.x, y).lineTo(p.x, y + 3).stroke({ width: 3, color }); }
    for (const u of list) {
      const { x, y } = place(u), has = own.includes(u.id), can = !has && upgradeOpen(own, u), rich = can && free >= u.cost, c = new Container(); c.position.set(x, y);
      if (picked === u.id) c.addChild(glow(TILE * 1.9, 0xffffff, 0.45));
      c.addChild(new Graphics().poly(cut(TILE - 2, TILE - 2, 5)).fill(0x17181d));
      if (has) c.addChild(glow(TILE * 0.95, color, 0.5));
      const p = pic('nc.' + u.id, TILE - 9); c.addChild(p); if (!has && !can) { p.tint = 0x9a9ba2; p.alpha = 0.85; } else if (!has) p.tint = 0xd0d0d0;
      const f = frame('o', TILE, TILE, 0.2); if (!has && !can) f.tint = 0x8d8880; c.addChild(f);
      const line = picked === u.id ? 0xffffff : has ? color : rich ? C.armor : 0; if (line) c.addChild(new Graphics().poly(cut(TILE + 1, TILE + 1, 5)).stroke({ width: 2, color: line }));
      if (has) { c.addChild(new Graphics().circle(TILE / 2 - 3, TILE / 2 - 3, 6).fill(0x17181d).stroke({ width: 1.5, color }).moveTo(TILE / 2 - 6, TILE / 2 - 3).lineTo(TILE / 2 - 3.8, TILE / 2 - 0.8).lineTo(TILE / 2 + 0.2, TILE / 2 - 5.4).stroke({ width: 1.8, color: 0xffffff })); }
      else { c.addChild(new Graphics().circle(TILE / 2 - 3, TILE / 2 - 3, 6.5).fill(0x17181d).stroke({ width: 1.2, color: rich ? C.armor : C.line })); const n = plain(`${u.cost}`, 9.5, rich ? C.gold : C.muted, { fontWeight: '700' }); n.position.set(TILE / 2 - 3, TILE / 2 - 3); c.addChild(n); }
      h.box.addChild(c); h.hit(c, 48, 45, () => { picked = u.id; audio.play('tap'); h.redraw(); });
    }
  });

  if (picked === DROP) { dropBox(h); return; }
  // món đang xem
  const u = DATA.upgrades.find(q => q.id === picked)!, color = BRANCH.find(q => q[0] === u.branch)![2], has = own.includes(u.id), open = upgradeOpen(own, u), can = !has && open && free >= u.cost, x = L + 530, w = 134, r = rivalOf(u);
  board(h, 'cot', x, T + 185, w, 290, 0.24);
  const g = glow(130, color, 0.6), p = pic('nc.' + u.id, 88); g.position.set(x, T + 98); p.position.set(x, T + 98); h.box.addChild(g, p);
  plate(h, x, T + 157, w - 6, 24).addChild(fit(plain(u.name, 14, C.gold, { fontWeight: '700' }), w - 44));
  const mid = (s: string, y: number, size: number, col: number) => { const t = plain(s, size, col, { wordWrap: true, wordWrapWidth: w - 22, lineHeight: size * 1.35, align: 'center' }); t.anchor.set(0.5, 0); t.position.set(x, y); h.box.addChild(t); return t; };
  const d = mid(u.desc, T + 176, 12.5, C.armor);
  if (!has && !open) mid(blocked(own, u), d.y + d.height + 6, 11, C.muted);
  else if (r && !has) mid(`Chọn một: ô này hoặc ${r.name}.`, d.y + d.height + 6, 11, C.muted);
  if (has) { const t = plain('Đã có', 14, color, { fontWeight: '700' }); t.position.set(x, T + 303); h.box.addChild(t); }
  else steelButton(h, can || !open ? `Mua · ${u.cost} sao` : `Thiếu ${u.cost - free} sao`, x, T + 302, w - 16, 34, true, () => { if (!can) return; own.push(u.id); saveMeta(m); audio.play('upgrade'); h.redraw(); }, can);
}
/** Thả Dù: cấp, sức lính bây giờ và ở cấp sau (chưa tính các ô trong nhánh Đổ Bộ). */
function dropBox(h: SheetHost) {
  const m = h.meta, D = GROWTH.ult.drop, lv = ultLevel(m, DROP), more = lv < D.hp.length, x = L + 530, w = 134, n = (v: number) => `${v}`.replace('.', ',');
  board(h, 'cot', x, T + 185, w, 290, 0.24);
  const g = glow(120, C.accent, 0.5), p = Art.icon('drop', 62); g.position.set(x, T + 90); p.position.set(x, T + 90); h.box.addChild(g, p);
  plate(h, x, T + 140, w - 6, 24).addChild(fit(plain(`Thả Dù · cấp ${lv}/${D.hp.length}`, 13, C.gold, { fontWeight: '700' }), w - 40));
  const row = (a: string, v: number[], y: number) => { const s = plain(a, 11, C.muted), t = fit(plain(more ? `${n(v[lv - 1])} → ${n(v[lv])}` : `${n(v[lv - 1])}`, 15, C.armor, { fontWeight: '700' }), w - 20); s.position.set(x, y); t.position.set(x, y + 17); h.box.addChild(s, t); };
  row('Máu mỗi lính', D.hp, T + 166); row('Sát thương mỗi giây', D.dps, T + 203);
  const c = plain(`Đang có ${m.cores} Lõi`, 11, C.ice, { fontWeight: '700' }); c.position.set(x, T + 240); h.box.addChild(c);
  upButtons(h, DROP, x, T + 304, w - 16, true);
}
/** Ảnh chưa về thì vẫn phải đóng được bảng. */
export function steelLess(h: SheetHost) { const t = plain('Đóng', 14, C.gold, { fontWeight: '700' }); t.position.set(-L - 50, T + 24); h.box.addChild(t); h.hit(t, 90, 40, () => h.close()); }
