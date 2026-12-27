// Ca trực: mỗi ngày một ca theo lịch soạn sẵn (tools/soan-ca.ts). Bảng chọn trong bảy ngày gần nhất mở từ bản đồ, chấm điểm và thưởng Lõi, phần điểm trong bảng kết quả.

import { Container, Graphics } from 'pixi.js';
import { cut, IconId } from '../art/icons';
import { Art } from '../art/registry';
import { audio } from '../audio/audio';
import { DATA } from '../core/data';
import { type Build, fixedBuild, TOP } from '../core/growth';
import { CA, caDate, caLevel, caOf, caToday, type Mode } from '../core/modes';
import type { World } from '../core/sim';
import type { CaResult } from '../save/ca';
import type { Meta } from '../save/save';
import { C, fit, plain, txt } from './draw';
import { button, L, left, SheetHost, T, tile } from './sheets';

/** Ngày đang xem trên bảng; 0 là hôm nay. */
let picked = 0;
const MEDAL = ['', 'Đồng', 'Bạc', 'Vàng'], TINT: number[] = [C.muted, 0xd08a55, 0xd5dbe2, C.gold];
/** Hero trong ca giống hệt nhau ở mọi máy: cấp cao nhất, nhánh đầu, không đồ. */
export const caBuilds = (): Record<string, Build> => Object.fromEntries(Object.keys(DATA.heroes).map(id => [id, fixedBuild([0, 0, 0])]));
export const caOpen = (m: Meta) => !!m.levels[CA.opens]?.wins;
/** Ca hôm nay chưa đánh: chấm đỏ trên nút. */
export const caWaiting = (m: Meta) => !m.ca[caToday()];

export function drawCa(h: SheetHost, saved: World | null, start: (levelId: string, resume: boolean, mode?: Mode) => void) {
  const today = caToday(), span = CA.medal.days; if (picked > today || picked <= today - span) picked = today;
  const c = caOf(picked), id = caLevel(c.id), lv = DATA.levels[id], n = DATA.levelOrder.indexOf(c.level) + 1, best = h.meta.ca[picked] ?? 0, won = h.meta.caWon[picked] ?? 0;
  const X = L + 16, R = -L - 16, PW = 226, RX = X + PW + 16, RW = R - RX;
  left(h, 'Ca trực', X, T + 24, 20, C.gold, 0, true);
  // bảy ngày gần nhất, hôm nay ở cuối; ngày nào đã đạt mức thì có chấm màu của mức ấy
  const cx = X + 96, cw = (R - 84 - cx) / span;
  for (let i = 0; i < span; i++) {
    const day = today - span + 1 + i, D = caDate(day), on = day === picked, got = h.meta.caWon[day] ?? 0, t = tile(h, cx + cw * (i + 0.5), T + 24, cw - 5, 34, on ? 0xffdc9a : day === today ? C.accent : C.line, on ? 0xf09a1e : 0x262528);
    h.hit(t, cw, 42, () => { picked = day; audio.play('tap'); h.redraw(); });
    const a = fit(plain(day === today ? 'Hôm nay' : D.dow, 10, on ? 0x3a2408 : C.muted, { fontWeight: '700' }), cw - 9), b = plain(`${D.d}/${D.m}`, 12, on ? 0x1d140a : C.armor, { fontWeight: '700' }); a.y = -8; b.y = 7; t.addChild(a, b);
    if (got) t.addChild(new Graphics().circle(cw / 2 - 5, -16, 5).fill(TINT[got]).stroke({ width: 1.5, color: C.ink }));
  }
  button(h, 'Đóng', R - 38, T + 24, 76, 30, C.panelHi, 13, () => h.close());

  // cột trái: hình màn, tên, luật chung
  const ph = PW * 0.55, y0 = T + 48, frame = cut(PW, ph, 10, X + PW / 2, y0 + ph / 2), pics = h.art([`menu:nho_${n}.webp`, ...c.towers.map(t => 'tower.' + t)]);
  h.box.addChild(new Graphics().poly(frame).fill(0x151417));
  if (pics) { const p = Art.picture(`nho_${n}`), k = new Graphics().poly(frame).fill(0xffffff); p.position.set(X, y0); p.width = PW; p.height = ph; p.mask = k; h.box.addChild(p, k); }
  h.box.addChild(new Graphics().poly(frame).stroke({ width: 2, color: C.line }));
  const name = txt(lv.name, 19); name.anchor.set(0, 0.5); name.position.set(X, y0 + ph + 19); h.box.addChild(fit(name, PW));
  left(h, `${CA.waves} đợt · ${CA.lives} mạng · ai cũng cùng một đề`, X, y0 + ph + 39, 11.5, C.armor);
  const s = CA.score; fit(left(h, `Đợt ${s.wave} điểm · mạng còn ${s.life} điểm · gọi sớm thêm điểm`, X, y0 + ph + 55, 10.5, C.muted), PW);
  // ba mức và thưởng; mức đã nhận thì có dấu
  [`dọn ${CA.medal.bronze} đợt`, 'giữ được trạm', 'không mất mạng nào'].forEach((q, i) => {
    const y = y0 + ph + 75 + i * 17, got = won > i, k = got ? Art.icon('check', 13) : new Graphics().circle(0, 0, 4).fill(TINT[i + 1]);
    left(h, MEDAL[i + 1], X + 16, y, 11.5, TINT[i + 1], 0, true); k.position.set(X + 6, y); h.box.addChild(k); left(h, q, X + 50, y, 11, C.armor); const r = left(h, got ? 'đã nhận' : `${won ? 'thêm ' : ''}${CA.medal.cores[i + 1] - CA.medal.cores[won]} Lõi`, 0, y, 11, got ? C.muted : C.ice, 0, true); r.anchor.set(1, 0.5); r.x = X + PW;
  });
  left(h, best ? `Điểm cao nhất: ${best}` : 'Chưa trực ca này', X, -T - 24, 13, best ? C.gold : C.muted, 0, true);

  // cột phải: biến động, hero, tháp
  left(h, c.mods.length > 1 ? 'Biến động (cuối tuần có hai)' : 'Biến động', RX, y0 + 7, 12, C.gold, 0, true);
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

export function drawCaResult(box: Container, r: CaResult, name: string, w: number, top: number) {
  const put = (t: ReturnType<typeof plain>, y: number) => { fit(t, w - 24).position.set(0, top + y); box.addChild(t); }, D = caDate(r.day);
  put(txt(`Ca trực ${D.d}/${D.m} · ${name}`, 13, C.armor), 58);
  put(txt(`${r.total} điểm`, 30, C.gold), 88);
  put(plain([`${r.held} đợt`, r.lives ? `còn ${r.lives} mạng` : '', r.early ? `gọi sớm ${r.early} giây` : ''].filter(Boolean).join(' · '), 13, C.armor), 116);
  put(plain(r.medal ? `Mức ${MEDAL[r.medal]}` : `Dọn ${CA.medal.bronze} đợt để đạt mức Đồng`, 13, TINT[r.medal], { fontWeight: '700' }), 138);
  put(plain(r.cores ? `+${r.cores} Lõi Năng Lượng` : r.late ? 'Ca đã quá bảy ngày, chỉ tính điểm' : r.medal ? 'Mức này đã nhận thưởng' : 'Chưa có thưởng', 13, r.cores ? C.ice : C.muted), 158);
  put(plain(!r.best ? 'Lần đầu trực ca này' : r.fresh ? `Kỷ lục mới, trước là ${r.best}` : `Kỷ lục ${r.best} điểm`, 12, r.fresh && r.best ? C.gold : C.muted), 178);
}
