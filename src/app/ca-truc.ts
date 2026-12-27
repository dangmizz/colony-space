// Ca trực: bảng chọn ca mở từ bản đồ, và phần điểm trong bảng kết quả. Bản mẫu có ba ca mở sẵn, chưa có thưởng và chưa gửi thách bạn bè.

import { Container, Graphics } from 'pixi.js';
import { cut, IconId } from '../art/icons';
import { Art } from '../art/registry';
import { audio } from '../audio/audio';
import { DATA } from '../core/data';
import { type Build, fixedBuild, TOP } from '../core/growth';
import { CA, caLevel, caScore, type Mode } from '../core/modes';
import type { World } from '../core/sim';
import type { Meta } from '../save/save';
import { C, fit, plain, txt } from './draw';
import { button, L, left, SheetHost, T, tile } from './sheets';

let picked = '';
const MEDAL = ['', 'Đồng', 'Bạc', 'Vàng'], TINT: number[] = [C.muted, 0xd08a55, 0xd5dbe2, C.gold];
/** Hero trong ca giống hệt nhau ở mọi máy: cấp cao nhất, nhánh đầu, không đồ. */
export const caBuilds = (): Record<string, Build> => Object.fromEntries(Object.keys(DATA.heroes).map(id => [id, fixedBuild([0, 0, 0])]));
export const caOpen = (m: Meta) => !!m.levels[CA.opens]?.wins;

export function drawCa(h: SheetHost, saved: World | null, start: (levelId: string, resume: boolean, mode?: Mode) => void) {
  const c = CA.list.find(q => q.id === picked) ?? CA.list[0], id = caLevel(c.id), lv = DATA.levels[id], n = DATA.levelOrder.indexOf(c.level) + 1, best = h.meta.ca[c.id] ?? 0;
  const X = L + 16, R = -L - 16, PW = 226, RX = X + PW + 16, RW = R - RX;
  left(h, 'Ca trực', X, T + 24, 20, C.gold, 0, true);
  CA.list.forEach((q, i) => button(h, `Ca ${i + 1}`, RX + 36 + i * 78, T + 24, 72, 30, q === c ? C.accent : C.panelHi, 13, () => { picked = q.id; audio.play('tap'); h.redraw(); }));
  button(h, 'Đóng', R - 38, T + 24, 76, 30, C.panelHi, 13, () => h.close());

  // cột trái: hình màn, tên, luật chung
  const ph = PW * 0.55, y0 = T + 48, frame = cut(PW, ph, 10, X + PW / 2, y0 + ph / 2), pics = h.art([`menu:nho_${n}.webp`, ...c.towers.map(t => 'tower.' + t)]);
  h.box.addChild(new Graphics().poly(frame).fill(0x151417));
  if (pics) { const p = Art.picture(`nho_${n}`), k = new Graphics().poly(frame).fill(0xffffff); p.position.set(X, y0); p.width = PW; p.height = ph; p.mask = k; h.box.addChild(p, k); }
  h.box.addChild(new Graphics().poly(frame).stroke({ width: 2, color: C.line }));
  const name = txt(lv.name, 19); name.anchor.set(0, 0.5); name.position.set(X, y0 + ph + 19); h.box.addChild(fit(name, PW));
  left(h, `${CA.waves} đợt · ${CA.lives} mạng · ai cũng cùng một đề`, X, y0 + ph + 41, 11.5, C.armor);
  const s = CA.score; left(h, `Mỗi đợt ${s.wave} điểm, mỗi mạng còn lại ${s.life} điểm. Gọi đợt sớm được thêm điểm.\nĐồng: dọn ${CA.medal.bronze} đợt · Bạc: giữ được trạm · Vàng: không mất mạng nào`, X, y0 + ph + 53, 11, C.muted, PW);
  left(h, best ? `Điểm cao nhất: ${best}` : 'Chưa trực ca này', X, -T - 34, 13, best ? C.gold : C.muted, 0, true);

  // cột phải: biến động, hero, tháp
  left(h, c.mods.length > 1 ? 'Biến động (ca cuối tuần có hai)' : 'Biến động', RX, y0 + 7, 12, C.gold, 0, true);
  const mw = (RW - (c.mods.length - 1) * 6) / c.mods.length;
  c.mods.forEach((k, i) => {
    const M = CA.mods[k], t = tile(h, RX + mw / 2 + i * (mw + 6), y0 + 45, mw, 58, C.accent, 0x33261a), a = fit(plain(M.name, 13.5, C.gold, { fontWeight: '700' }), mw - 18), b = plain(M.text, 11, C.armor, { wordWrap: true, wordWrapWidth: mw - 18, lineHeight: 14 });
    a.anchor.set(0, 0.5); a.position.set(-mw / 2 + 9, -18); b.anchor.set(0, 0); b.position.set(-mw / 2 + 9, -8); b.scale.set(Math.min(1, 34 / b.height)); t.addChild(a, b);
  });
  left(h, `Hero của ca, cấp ${TOP}, không đồ`, RX, y0 + 90, 12, C.gold, 0, true);
  const hw = (RW - 6) / 2;
  c.heroes.forEach((q, i) => {
    const H = DATA.heroes[q], t = tile(h, RX + hw / 2 + i * (hw + 6), y0 + 122, hw, 42, C.line, 0x262528), p = Art.portrait('hero.' + q, 34, C.accent), a = fit(plain(H.name, 12.5, C.armor, { fontWeight: '700' }), hw - 54);
    p.x = -hw / 2 + 23; a.anchor.set(0, 0.5); a.position.set(-hw / 2 + 46, H.ult ? -8 : 0); t.addChild(p, a);
    if (H.ult) { const ic = Art.icon(H.ult.kind as IconId, 15), u = fit(plain(H.ult.name, 10.5, C.ice), hw - 70); ic.position.set(-hw / 2 + 53, 9); u.anchor.set(0, 0.5); u.position.set(-hw / 2 + 64, 9); t.addChild(ic, u); }
  });
  left(h, 'Tháp của ca', RX, y0 + 157, 12, C.gold, 0, true);
  const tw = (RW - 24) / 5;
  c.towers.forEach((q, i) => {
    const t = tile(h, RX + tw / 2 + i * (tw + 6), y0 + 194, tw, 58, C.line, 0x1f1e21), a = fit(plain(DATA.towers[q].name, 10, C.armor, { fontWeight: '700' }), tw - 6);
    if (pics) { const k = Art.towerIcon(q, 34); k.y = -8; t.addChild(k); }
    a.y = 20; t.addChild(a);
  });
  const wave = saved?.levelId === id && saved.mode === 'ca' ? Math.max(1, saved.wave.started) : 0, by = -T - 28;
  if (wave) { button(h, `Tiếp tục · đợt ${wave}`, RX + hw / 2, by, hw, 38, C.panelHi, 14, () => start(id, true, 'ca')); button(h, 'Vào ca mới', RX + hw * 1.5 + 6, by, hw, 38, C.accent, 15, () => start(id, false, 'ca')); }
  else button(h, best ? 'Trực lại' : 'Vào ca', RX + RW / 2, by, RW, 38, C.accent, 17, () => start(id, false, 'ca'));
}

export interface CaResult { id: string; held: number; total: number; medal: number; lives: number; early: number; best: number; fresh: boolean }
/** Chấm ca vừa xong và giữ điểm cao nhất. */
export function scoreCa(m: Meta, w: World): CaResult {
  const id = DATA.levels[w.levelId].ca!.id, won = w.result === 'win', early = Math.floor(w.stats.early ?? 0), r = caScore(won, w.wave.started, w.lives, early), old = m.ca[id] ?? 0;
  if (r.total > old) m.ca[id] = r.total;
  return { id, ...r, lives: won ? w.lives : 0, early, best: old, fresh: r.total > old };
}
export function drawCaResult(box: Container, r: CaResult, name: string, w: number, top: number) {
  const put = (t: ReturnType<typeof plain>, y: number) => { fit(t, w - 24).position.set(0, top + y); box.addChild(t); };
  put(txt(`Ca trực · ${name}`, 13, C.armor), 58);
  put(txt(`${r.total} điểm`, 30, C.gold), 88);
  put(plain([`${r.held} đợt`, r.lives ? `còn ${r.lives} mạng` : '', r.early ? `gọi sớm ${r.early} giây` : ''].filter(Boolean).join(' · '), 13, C.armor), 116);
  put(plain(r.medal ? `Mức ${MEDAL[r.medal]}` : `Dọn ${CA.medal.bronze} đợt để đạt mức Đồng`, 13, TINT[r.medal], { fontWeight: '700' }), 138);
  put(plain(!r.best ? 'Lần đầu trực ca này' : r.fresh ? `Kỷ lục mới, trước là ${r.best}` : `Kỷ lục ${r.best} điểm`, 12, r.fresh && r.best ? C.gold : C.muted), 158);
}
