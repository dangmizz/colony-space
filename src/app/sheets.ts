// Khung chung của các bảng lớn mở từ bản đồ vùng, và sổ tay. Chuẩn bị trận ở prep.ts, trang Hero ở hero-page.ts, cây nâng cấp ở upgrade-page.ts.
// Mỗi bảng chỉ là một hàm vẽ vào khung 600×332; bản đồ vùng lo nền tối, nút đóng và vẽ lại sau mỗi lần chạm.

import { Container, Graphics } from 'pixi.js';
import { Art } from '../art/registry';
import { cut, IconId } from '../art/icons';
import { audio } from '../audio/audio';
import { DATA } from '../core/data';
import { heroesOwned, Meta } from '../save/save';
import { ACHIEVEMENTS, progressOf } from '../save/progress';
import counter from '../data/counter.json';
import diary from '../data/diary.json';
import { C, fit, makeButton, plain, txt } from './draw';
import { foesIn } from './needs';

export const SHEET = { w: 604, h: 336 };
export interface SheetHost {
  meta: Meta; box: Container;
  /** Vùng chạm chữ nhật quanh (x, y) trong hệ toạ độ của bảng. */
  hit(v: Container, w: number, h: number, onTap: () => void): void;
  redraw(): void; close(): void;
  /** Khung đang vẽ: bảng thường là SHEET, bảng trọn màn hình thì rộng theo máy. */
  size: { w: number; h: number };
  /** Chạy mỗi khung hình khi bảng còn mở (hình cử động). */
  tick(f: (dt: number) => void): void;
  /** Ảnh cho hình trong bảng: đủ thì trả về true; chưa thì đi nạp rồi tự vẽ lại bảng. */
  art(ids: string[]): boolean;
}

export function button(h: SheetHost, label: string, x: number, y: number, w: number, hgt: number, color: number, size: number, onTap: () => void, on = true) {
  const b = makeButton(label, w, hgt, on ? color : 0x232225, size);
  b.view.position.set(x, y); b.view.alpha = on ? 1 : 0.55;
  h.box.addChild(b.view); h.hit(b.view, w, Math.max(38, hgt), onTap);
}
export function tile(h: SheetHost, x: number, y: number, w: number, hgt: number, line: number, fill: number, onTap?: () => void) {
  const c = new Container(); c.position.set(x, y);
  c.addChild(new Graphics().poly(cut(w, hgt, 8)).fill(fill).stroke({ width: 2, color: line }));
  h.box.addChild(c);
  if (onTap) h.hit(c, w, hgt, onTap);
  return c;
}
export const L = -SHEET.w / 2, T = -SHEET.h / 2;
export const left = (h: SheetHost, s: string, x: number, y: number, size: number, color: number = C.armor, wrap = 0, bold = false) => {
  const t = plain(s, size, color, { ...(wrap ? { wordWrap: true, wordWrapWidth: wrap, lineHeight: size * 1.4 } : {}), ...(bold ? { fontWeight: '700' as const } : {}) });
  t.anchor.set(0, wrap ? 0 : 0.5); t.position.set(x, y); h.box.addChild(t); return t;
};

// ---------------- sổ tay ----------------

type Tab = 'thap' | 'dich' | 'nhatky' | 'thanhtuu';
const TABS: [Tab, string][] = [['thap', 'Tháp'], ['dich', 'Địch'], ['nhatky', 'Nhật ký'], ['thanhtuu', 'Thành tựu']];
let leaf = -1, sheetNo = 0, foePage = 0;
let tab: Tab = 'thap', page: Record<string, string> = { thap: 'machinegun', dich: 'bogi' }, form = '';
const GROUP: Record<string, string> = { physical: 'Vật lý', laser: 'Laser', electric: 'Điện', control: 'Khống chế' };

export function drawCodex(h: SheetHost, stage: (id: string, scale: number) => Container) {
  const m = h.meta;
  TABS.forEach(([t, n], i) => button(h, n, L + 64 + i * 98, T + 26, 92, 32, tab === t ? C.accent : C.panelHi, 13, () => { tab = t; form = ''; h.redraw(); }));
  button(h, 'Xong', -L - 62, T + 26, 90, 32, C.panelHi, 13, () => h.close());
  if (tab === 'nhatky') { drawDiary(h); return; }
  if (tab === 'thanhtuu') { drawAchievements(h); return; }
  const open = DATA.levelOrder.filter((_, i) => i === 0 || m.levels[DATA.levelOrder[i - 1]]?.wins);
  const known = tab === 'thap' ? new Set(open.flatMap(l => DATA.levels[l].towers)) : new Set(m.seen.filter(s => s.startsWith('enemy.')).map(s => s.slice(6)));
  // địch nhiều hơn một trang thì lật
  const all = Object.keys(tab === 'thap' ? DATA.towers : DATA.enemies), PER = 18, pages = Math.ceil(all.length / PER); foePage = tab === 'dich' ? Math.min(foePage, pages - 1) : foePage;
  const ids = tab === 'dich' ? all.slice(foePage * PER, foePage * PER + PER) : all;
  if (tab === 'dich') {
    button(h, '«', L + 42, -T - 26, 52, 30, C.panelHi, 15, () => { foePage = Math.max(0, foePage - 1); h.redraw(); }, foePage > 0);
    const pg = plain(`${foePage + 1}/${pages}`, 12, C.muted); pg.position.set(L + 86, -T - 26); h.box.addChild(pg);
    button(h, '»', L + 130, -T - 26, 52, 30, C.panelHi, 15, () => { foePage = Math.min(pages - 1, foePage + 1); h.redraw(); }, foePage < pages - 1);
  }
  const pics = h.art([...ids, page[tab]].filter(id => known.has(id)).map(id => (tab === 'dich' ? 'enemy.' : 'tower.') + id));
  ids.forEach((id, i) => {
    const dich = tab === 'dich', on = page[tab] === id, c = tile(h, dich ? L + 38 + (i % 3) * 48 : L + 52 + (i % 2) * 70, dich ? T + 66 + Math.floor(i / 3) * 40 : T + 86 + Math.floor(i / 2) * 64, dich ? 45 : 64, dich ? 37 : 58, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528, () => { page[tab] = id; form = ''; h.redraw(); });
    if (!known.has(id)) { const q = txt('?', 26, C.muted); c.addChild(q); return; }
    if (!pics) return;
    if (tab === 'thap') { const a = Art.towerIcon(id, 48); c.addChild(a); }
    else { const u = Art.unit('enemy.' + id), z = Math.min(29 / Math.max(28, u.height), 40 / Art.body('enemy.' + id).w), a = stage('enemy.' + id, z), k = new Graphics().poly(cut(43, 35, 7)).fill(0xffffff); a.y = DATA.enemies[id].flying ? 2 + 30 * z : 14; a.mask = k; c.addChild(a, k); }
  });
  const id = page[tab], x = L + 172, w = -L - x - 22;
  h.box.addChild(new Graphics().poly(cut(w + 16, 268, 10, x + w / 2 - 2, T + 190)).fill({ color: 0x151417, alpha: 0.8 }).stroke({ width: 1.5, color: C.line }));
  if (!known.has(id)) { left(h, tab === 'thap' ? 'Chưa mở tháp này. Thắng thêm màn để nhận.' : 'Chưa gặp. Ra trận rồi quay lại đây.', x + 8, T + 90, 14, C.muted, w - 16); return; }
  if (tab === 'dich') { drawFoe(h, id, x, w, known.has(id) && pics, open); return; }
  const t = DATA.towers[id], f = form && t.forms?.[form];
  left(h, f ? f.name : t.name, x + 8, T + 78, 19, C.gold, 0, true);
  left(h, f ? f.blurb : t.blurb ?? '', x + 8, T + 96, 12.5, C.armor, w - 110);
  if (pics) { const pic = Art.towerIcon(id, 78, f ? 4 : 3, form); pic.position.set(x + w - 52, T + 112); h.box.addChild(pic); }
  if (f) f.skills.forEach((s, i) => {
    const y = T + 158 + i * 52, ic = Art.icon(s.icon as IconId, 26, form === 'a' ? 0xffb347 : 0x6fd8ff); ic.position.set(x + 24, y + 10); h.box.addChild(ic);
    left(h, s.name, x + 48, y, 13.5, C.gold, 0, true); left(h, s.blurb, x + 48, y + 9, 12, C.armor, w - 60);
  });
  else {
    const dm = DATA.rules.levelDamageMult, r = (n: number) => (n < 10 ? n.toFixed(1).replace('.', ',').replace(',0', '') : `${Math.round(n)}`);
    const cols = [1, 2, 3], cost = [t.cost, ...DATA.rules.upgradeCostMult.map((u: number) => Math.round(t.cost * u))];
    const rows: [string, string[]][] = [['Giá', cols.map(c => `${cost[c - 1]}`)]];
    if (t.soldiers) rows.push(['Máu lính', cols.map(c => r(t.soldierHp! * DATA.rules.levelSoldierHpMult[c - 1]))], ['Sát thương/giây', cols.map(c => r(t.soldiers! * t.soldierDps! * dm[c - 1]))]);
    else rows.push(['Sát thương/giây', cols.map(c => r(t.damage! * (t.drones ? t.drones[c - 1] * t.bombs![c - 1] * t.droneMult![c - 1] : dm[c - 1]) / t.interval!))], ['Tầm', cols.map(() => `${t.range}`)]);
    left(h, `Nhóm ${GROUP[t.group]}`, x + 8, T + 156, 12, C.muted);
    cols.forEach(c => left(h, `Cấp ${c}`, x + 130 + (c - 1) * 72, T + 156, 12, C.muted));
    rows.forEach(([a, v], i) => { left(h, a, x + 8, T + 180 + i * 23, 13); v.forEach((s, j) => left(h, s, x + 130 + j * 72, T + 180 + i * 23, 13, C.armor, 0, true)); });
  }
  if (t.forms) {
    left(h, 'Cấp 4:', x + 8, T + 294, 12, C.muted);
    Object.entries(t.forms).forEach(([k, o], i) => button(h, o.name, x + 138 + i * 174, T + 294, 166, 30, form === k ? C.accent : C.panelHi, 12, () => { form = form === k ? '' : k; h.redraw(); }));
  }
}

const levelsWith = new Map<string, number[]>();
/** Các màn có con địch này trong đợt (kể cả con do boss gọi ra). */
function metAt(id: string): number[] {
  if (!levelsWith.size) DATA.levelOrder.forEach((l, i) => { const s = new Set<string>(); foesIn([DATA.levels[l].waves, DATA.levels[l].elite?.add], s); for (const e of s) levelsWith.set(e, [...(levelsWith.get(e) ?? []), i + 1]); });
  return levelsWith.get(id) ?? [];
}
/** Trang của một con địch: chữ và số bên trái, con địch đang đi bên phải, hàng dưới là tháp khắc chế và màn sẽ gặp. */
function drawFoe(h: SheetHost, id: string, x: number, w: number, pics: boolean, open: string[]) {
  const e = DATA.enemies[id], tw = w - 172, col = new Container(), put = (s: string, cx: number, y: number, size: number, color: number, wrap = 0, bold = false) => {
    const t = plain(s, size, color, { ...(wrap ? { wordWrap: true, wordWrapWidth: wrap, lineHeight: size * 1.4 } : {}), ...(bold ? { fontWeight: '700' as const } : {}) }); t.anchor.set(0, 0); t.position.set(cx, y); col.addChild(t); return t;
  };
  fit(put(e.name, 0, 0, 19, C.gold, 0, true), tw);
  const about = put(e.blurb ?? '', 0, 25, 12.5, C.armor, tw), y0 = 25 + about.height + 9;
  const cells: [string, string][] = [['Máu', e.hp.toLocaleString('vi-VN')], ['Giáp', e.armor ? `${Math.round(e.armor * 100)}%` : 'không'], ['Tốc độ', e.speed > 60 ? 'rất nhanh' : e.speed >= 45 ? 'nhanh' : e.speed >= 35 ? 'vừa' : 'chậm'], ['Lọt mất', `${e.lives} mạng`], ['Vàng', `${e.gold}`], ...(e.shield ? [['Khiên', e.shield.toLocaleString('vi-VN')] as [string, string]] : [])];
  cells.forEach(([a, b], i) => { const cx = i % 2 * (tw / 2), y = y0 + Math.floor(i / 2) * 19; put(a, cx, y, 12, C.muted); fit(put(b, cx + 52, y, 12, C.armor, 0, true), tw / 2 - 56); });
  const kind = [e.flying ? 'bay' : 'đi bộ', e.insulated ? 'Dị Thể, cách điện' : 'robot', e.regen ? `hồi ${e.regen} máu/giây` : '', e.heal ? 'sửa đồng bọn' : '', e.leap ? 'nhảy qua người chặn' : '', e.burrow ? 'chui cát' : '', e.burst ? 'chết là nổ' : '', e.ward ? 'cấp khiên' : '', e.coldproof ? 'không sợ lạnh' : ''].filter(Boolean).join(', ');
  put(kind[0].toUpperCase() + kind.slice(1), 0, y0 + Math.ceil(cells.length / 2) * 19 + 1, 12, C.ice, tw);
  col.position.set(x + 8, T + 66); col.scale.set(Math.min(1, 186 / col.height)); h.box.addChild(col);
  // bệ đứng và con địch; con nhỏ vẫn vẽ nhỏ hơn con to, và không phóng quá độ nét của ảnh
  const cx = x + w - 78, gy = T + 214, base = new Graphics();
  base.ellipse(cx, gy, 74, 24).fill({ color: 0x000000, alpha: 0.45 }).ellipse(cx, gy, 70, 21).fill(0x29282c).stroke({ width: 1.5, color: C.line }).ellipse(cx, gy, 56, 16).stroke({ width: 1.5, color: e.boss ? C.red : C.accent, alpha: 0.7 });
  h.box.addChild(base);
  if (pics) {
    const a = Art.actor('enemy.' + id), B = Art.body('enemy.' + id); a.facing = -1; a.moving = true; a.update(0);
    const z = Math.min(2.2, 140 / B.h, 146 / B.w);
    a.root.scale.set(z); a.root.position.set(cx, gy + 6); h.box.addChild(a.root); h.tick(dt => a.update(dt));
  }
  // hàng dưới
  const y = T + 298, foes = (counter as Record<string, string[]>)[id] ?? [], has = new Set(open.flatMap(l => DATA.levels[l].towers)), ready = h.art(foes.filter(t => has.has(t)).map(t => 'tower.' + t));
  h.box.addChild(new Graphics().rect(x + 6, T + 258, w - 8, 1).fill({ color: C.line, alpha: 0.7 }));
  left(h, 'Khắc chế bằng', x + 8, T + 269, 11.5, C.muted);
  foes.forEach((t, i) => {
    const c = tile(h, x + 8 + 46 + i * 97, y, 92, 38, C.line, 0x262528);
    if (!has.has(t)) { c.addChild(plain('Tháp chưa mở', 10, C.muted)); return; }
    if (ready) { const a = Art.towerIcon(t, 32); a.x = -28; c.addChild(a); }
    const n = fit(plain(DATA.towers[t].name, 10.5, C.armor, { fontWeight: '700' }), 54); n.anchor.set(0, 0.5); n.x = -10; c.addChild(n);
  });
  const at = metAt(id), list = at.length > 6 ? `${at.slice(0, 5).join(', ')}… ${at[at.length - 1]}` : at.join(', '), mx = x + 8 + 3 * 97 + 6;
  left(h, 'Gặp ở màn', mx, T + 269, 11.5, C.muted); fit(left(h, list || 'Vô Tận', mx, y, 13, C.armor, 0, true), x + w - mx);
}

/** Nhật ký năm 2084: hai mươi trang, trang nào nhặt được thì đọc lại ở đây. */
function drawDiary(h: SheetHost) {
  const m = h.meta, P = diary.pages, has = (i: number) => m.logs.includes(P[i].level);
  if (leaf < 0) leaf = Math.max(0, P.findIndex((_, i) => has(i)));
  P.forEach((p, i) => {
    const on = leaf === i, c = tile(h, L + 48 + (i % 4) * 56, T + 78 + Math.floor(i / 4) * 50, 51, 45, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528, () => { leaf = i; audio.play('tap'); h.redraw(); });
    if (has(i)) { const ic = Art.icon('page', 24); ic.y = -5; c.addChild(ic); }
    const t = plain(has(i) ? p.date.slice(0, -5) : '?', has(i) ? 10 : 18, has(i) ? C.gold : C.muted); t.y = has(i) ? 14 : 0; c.addChild(t);
  });
  const x = L + 256, w = -L - x - 22, p = P[leaf], lv = DATA.levels[p.level], n = leaf + 1, open = leaf === 0 || !!m.levels[P[leaf - 1].level]?.wins;
  h.box.addChild(new Graphics().poly(cut(w + 16, 246, 10, x + w / 2, T + 177)).fill({ color: has(leaf) ? 0x2a251c : 0x151417, alpha: 0.9 }).stroke({ width: 1.5, color: C.line }));
  if (has(leaf)) {
    left(h, p.date, x + 10, T + 78, 19, C.gold, 0, true); left(h, `Nhặt ở màn ${n} · ${lv.name}`, x + 10, T + 98, 12, C.muted);
    left(h, p.text, x + 10, T + 116, 15, 0xf0e4c8, w - 24);
  } else { left(h, `Trang ${n}`, x + 10, T + 78, 19, C.muted, 0, true); left(h, open ? `Còn giấu ở màn ${n}, ${lv.name}. Để ý chỗ thỉnh thoảng loé sáng trên bản đồ, chạm vào để nhặt.` : 'Thắng thêm màn để biết nó giấu ở đâu.', x + 10, T + 98, 14, C.armor, w - 24); }
  left(h, `${m.logs.length}/${P.length} trang`, L + 24, -T - 18, 12, C.muted);
}

/** Thành tựu, mười hai món một trang. */
function drawAchievements(h: SheetHost) {
  const m = h.meta, per = 12, pages = Math.ceil(ACHIEVEMENTS.length / per); sheetNo = Math.min(sheetNo, pages - 1);
  ACHIEVEMENTS.slice(sheetNo * per, sheetNo * per + per).forEach((a, i) => {
    const got = m.done.includes(a.id), now = Math.min(a.n, progressOf(m, a)), x = (i % 2 ? 1 : -1) * 144, y = T + 68 + Math.floor(i / 2) * 39, c = tile(h, x, y, 282, 36, got ? C.gold : C.line, got ? 0x3a2b14 : 0x232225);
    const nm = plain(a.name, 13, got ? C.gold : C.armor, { fontWeight: '700' }); nm.anchor.set(0, 0.5); nm.position.set(-132, -7); c.addChild(nm);
    const ds = plain(a.hero && !heroesOwned(m).includes(a.hero) ? 'Gặp thêm người mới rồi sẽ rõ' : a.desc, 10.5, C.muted); ds.anchor.set(0, 0.5); ds.scale.set(Math.min(1, 208 / ds.width)); ds.position.set(-132, 9); c.addChild(ds);
    if (got) { const ck = Art.icon('check', 20); ck.x = 118; c.addChild(ck); }
    else { const q = plain(a.n > 1 && a.k !== 'few' ? `${now.toLocaleString('vi-VN')}/${a.n.toLocaleString('vi-VN')}` : `+${a.cores} Lõi`, 11, C.armor, { fontWeight: '700' }); q.anchor.set(1, 0.5); q.x = 132; c.addChild(q); }
  });
  left(h, `Đã nhận ${m.done.length}/${ACHIEVEMENTS.length}`, L + 24, -T - 24, 13, C.gold, 0, true);
  button(h, '«', 180, -T - 24, 60, 32, C.panelHi, 16, () => { sheetNo = Math.max(0, sheetNo - 1); h.redraw(); }, sheetNo > 0);
  const pg = plain(`${sheetNo + 1}/${pages}`, 12, C.muted); pg.position.set(224, -T - 24); h.box.addChild(pg);
  button(h, '»', 266, -T - 24, 60, 32, C.panelHi, 16, () => { sheetNo = Math.min(pages - 1, sheetNo + 1); h.redraw(); }, sheetNo < pages - 1);
}
