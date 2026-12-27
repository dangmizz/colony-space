// Trang Hero: người đang xem đứng giữa khoang giáp, bốn ô đồ nối vào người, cả đội ở mép trái, kỹ năng và kho đồ bên phải.

import { Container, Graphics } from 'pixi.js';
import { gearIcon, RARITY } from '../art/gear';
import { cut } from '../art/icons';
import { Art } from '../art/registry';
import { audio } from '../audio/audio';
import { DATA } from '../core/data';
import { buildHero, fits, GearSlot, GROWTH, SLOTS } from '../core/growth';
import { buildsFor, heroLevel, inSlot, upCost, upgradeItem, wear } from '../save/growth';
import { heroesOwned, Meta, saveMeta, squad, swapHero } from '../save/save';
import { C, fit, plain, txt } from './draw';
import { board, frame, glow, HERO_MENU, pic, plate, steelButton } from './kit';
import { L, left, SHEET, SheetHost, T } from './sheets';
import { steelLess } from './upgrade-page';

let heroPicked = '';
/** Mở trang Hero ở đúng người này; để trống thì là người đầu đội. */
export function heroPage(id = '') { heroPicked = id; }
/** Có người mới nhập đội mà chưa mở trang Hero xem. */
export const newHeroes = (m: Meta) => heroesOwned(m).filter(id => !m.seen.includes('gap.' + id));
/** Màn mà thắng xong thì hero này vào đội. */
const joinAt = (id: string) => DATA.levelOrder.findIndex(l => DATA.levels[l].heroes.some(x => x.id === id) || (DATA.levels[l].joined ?? []).includes(id)) + 1;

let tab: 'nhanh' | 'do' = 'nhanh', pickSeen = '', slotSeen: GearSlot = 'vukhi', gearSeen = '';
/** Chỗ dây nối vào người, điểm ảnh trong hình hero cỡ lớn: tay, đầu, ngực, chân (ứng với vũ khí, nón, giáp, giày). */
const JOINT: Record<string, Record<GearSlot, [number, number]>> = {
  an: { vukhi: [62, 250], non: [215, 45], giap: [172, 157], giay: [235, 400] }, bao: { vukhi: [110, 215], non: [215, 60], giap: [190, 160], giay: [240, 405] },
  han: { vukhi: [50, 250], non: [165, 85], giap: [140, 172], giay: [170, 400] }, loi: { vukhi: [118, 190], non: [235, 35], giap: [200, 115], giay: [140, 335] },
  vy: { vukhi: [90, 180], non: [145, 45], giap: [125, 112], giay: [170, 370] }, quang: { vukhi: [75, 175], non: [210, 40], giap: [150, 122], giay: [235, 300] },
  chap: { vukhi: [50, 200], non: [165, 65], giap: [135, 130], giay: [160, 275] }, ven: { vukhi: [130, 140], non: [215, 45], giap: [185, 140], giay: [215, 240] },
};
const AT: Record<GearSlot, [number, number]> = { giap: [92, 104], non: [350, 104], vukhi: [92, 190], giay: [350, 190] };
const CX = 221, FLOOR = 287, BIG = 0.46;

/** `swapped` chạy sau khi đổi người ra trận (mở từ bảng chuẩn bị trận). */
export function drawHeroes(h: SheetHost, swapped?: () => void) {
  const m = h.meta, own = heroesOwned(m), team = squad(m), all = Object.keys(DATA.heroes), id = DATA.heroes[heroPicked] ? heroPicked : team[0] ?? all[0], d = DATA.heroes[id], has = own.includes(id);
  if (!h.art(HERO_MENU)) { h.box.addChild(plain('Đang tải hình...', 14, C.muted)); steelLess(h); return; }
  // nền khoang giáp: bệ tròn trong ảnh nằm ở 39,5% bề ngang, dời cho trùng chỗ hero đứng
  const bg = Art.picture('khoang'), k = SHEET.w * 1.06 / bg.texture.width, mask = new Graphics().poly(cut(SHEET.w - 3, SHEET.h - 3, 15)).fill(0xffffff);
  bg.scale.set(k); bg.position.set(L + CX - 506 * k, T + SHEET.h - 720 * k + 2); bg.mask = mask; h.box.addChild(bg, mask, frame('bang', SHEET.w + 4, SHEET.h + 4, 0.27));

  // cả đội
  all.forEach((q, i) => {
    const got = own.includes(q), on = team.includes(q), c = new Container(); c.position.set(L + 31, T + 32 + i * 39);
    if (q === id) c.addChild(glow(66, C.accent, 0.7));
    if (got) c.addChild(Art.portrait('hero.' + q, 35, q === id ? 0xffffff : on ? C.accent : C.line)); else c.addChild(new Graphics().poly(cut(34, 34, 6)).fill(0x17181d).stroke({ width: 1.5, color: C.line }), plain('?', 17, C.muted));
    if (on) c.addChild(new Graphics().poly(cut(13, 13, 3, 14, -13)).fill(C.accent).moveTo(10.5, -13).lineTo(13, -10.5).lineTo(17.5, -16).stroke({ width: 2, color: 0x1d140a }));
    h.box.addChild(c); h.hit(c, 44, 39, () => { heroPicked = q; audio.play('tap'); h.redraw(); });
  });

  steelButton(h, swapped ? 'Quay lại' : 'Xong', L + 538, T + 24, 100, 30, false, () => h.close());
  const big = Art.sheet('heroto').sprite(id); big.scale.set(BIG); big.position.set(L + CX, T + FLOOR - (d.flies ? 22 : 0));
  h.box.addChild(new Graphics().ellipse(L + CX, T + FLOOR - 4, big.width * 0.36, 8).fill({ color: 0, alpha: 0.4 }), big);
  if (!has) {
    big.tint = 0x0d0d10; big.alpha = 0.92;
    plate(h, L + 142, T + 24, 170, 30).addChild(txt('Chưa gặp', 17, C.muted));
    board(h, 'cot', L + 492, T + 185, 206, 284); left(h, `Thắng màn ${joinAt(id)} thì người này vào đội.`, L + 408, T + 84, 13, C.armor, 170); return;
  }
  const lv = heroLevel(m, id), exp = m.exp[id] ?? 0, now = buildHero(id, d, buildsFor(m, false)[id]);
  const np = plate(h, L + 146, T + 24, 180, 30), nm = fit(txt(d.name, 18), 128); np.addChild(nm);
  h.box.addChild(new Graphics().poly(cut(166, 30, 7, L + 319, T + 24)).fill({ color: 0x17181d, alpha: 0.78 }));
  left(h, `Cấp ${lv}`, L + 242, T + 17, 13, C.gold, 0, true);
  const a0 = GROWTH.exp[lv - 1], a1 = GROWTH.exp[lv], part = a1 ? Math.min(1, Math.max(0, exp - a0) / (a1 - a0)) : 1, g = new Graphics();
  for (let i = 0; i < 10; i++) g.poly([L + 243 + i * 9, T + 26, L + 250 + i * 9, T + 26, L + 248 + i * 9, T + 32, L + 241 + i * 9, T + 32]).fill(part * 10 > i + 0.49 ? C.accent : 0x3a3833);
  h.box.addChild(g); left(h, a1 ? `còn ${a1 - Math.max(a0, exp)} EXP` : 'cao nhất', L + 336, T + 29, 10, C.muted);
  left(h, `${d.flies ? 'Bay' : d.attack === 'melee' ? 'Cận chiến' : 'Bắn xa'} · ${Math.round(now.hp)} máu`, L + 66, T + 48, 11.5, C.ice, 0, true);

  // bốn ô đồ, dây nối vào chỗ mặc
  const wire = new Graphics(), f = Art.sheet('heroto').meta.frames[id] as number[]; h.box.addChild(wire);
  for (const s of SLOTS) {
    const [ax, ay] = AT[s], q = inSlot(m, id, s), line = q ? RARITY[q.r] : C.line, j = JOINT[id]?.[s] ?? [f[2] / 2, f[3] / 2], side = ax < CX ? 1 : -1;
    const jx = big.x + (j[0] - f[4]) * BIG, jy = big.y + (j[1] - f[5]) * BIG, sx = L + ax + side * 28, sy = T + ay, bend = Math.min(Math.abs(jy - sy), Math.abs(jx - sx) - 6);
    wire.moveTo(sx, sy).lineTo(jx - side * Math.max(0, bend), sy).lineTo(jx, jy).stroke({ width: 1.6, color: q ? C.accent : C.line, alpha: 0.9 }).circle(sx, sy, 2.4).circle(jx, jy, 2.8).fill(q ? C.gold : C.line);
    const c = new Container(); c.position.set(L + ax, T + ay);
    if (q) c.addChild(gearIcon(q.m, q.r, 54)); else c.addChild(new Graphics().poly(cut(52, 52, 9)).fill({ color: 0x17181d, alpha: 0.85 }).stroke({ width: 2, color: line }), plain('trống', 10.5, C.muted));
    if (tab === 'do' && slotSeen === s) c.addChild(new Graphics().poly(cut(59, 59, 11)).stroke({ width: 2, color: 0xffffff }));
    const n = plain(GROWTH.slots[s], 11, C.armor, { fontWeight: '700' }); n.y = 36; c.addChild(n);
    h.box.addChild(c); h.hit(c, 62, 76, () => { tab = 'do'; slotSeen = s; gearSeen = q?.m ?? ''; audio.play('tap'); h.redraw(); });
  }
  // tuyệt chiêu
  if (d.ult) { const c = medal(id, 'ult', 46, true, pickSeen === id + '.ult' && tab === 'nhanh'); c.position.set(L + 92, T + 266); const n = fit(plain(d.ult.name, 11, C.gold, { fontWeight: '700' }), 84); n.y = 32; c.addChild(n); h.box.addChild(c); h.hit(c, 62, 66, () => { tab = 'nhanh'; pickSeen = id + '.ult'; audio.play('tap'); h.redraw(); }); }

  // ra trận hay thay ai
  if (team.includes(id)) { const t = txt('Đang ra trận', 13, C.gold); t.position.set(L + CX + 20, T + 314); h.box.addChild(t); }
  else if (own.length >= 3) team.forEach((q, i) => steelButton(h, `Thay ${DATA.heroes[q].name}`, L + 198 + i * 120, T + 314, 116, 28, true, () => { swapHero(m, q, id); saveMeta(m); audio.play('upgrade'); if (swapped) swapped(); else h.redraw(); }, true, 12));

  board(h, 'cot', L + 492, T + 185, 206, 284);
  ([['nhanh', 'Kỹ năng'], ['do', 'Đồ']] as const).forEach(([t, n], i) => steelButton(h, n, L + 446 + i * 92, T + 64, 88, 27, tab === t, () => { tab = t; audio.play('tap'); h.redraw(); }, true, 12));
  if (tab === 'nhanh') picks(h, id, lv); else gearBox(h, id);
}

/** Huy hiệu tròn của một kỹ năng (tấm "kynang"). */
function medal(id: string, key: string, size: number, on: boolean, seen: boolean) {
  const c = new Container(), p = pic(`kn.${id}.${key}`, size - 4, 'kynang');
  if (on) c.addChild(glow(size * 1.9, seen ? 0xffffff : C.accent, seen ? 0.6 : 0.5));
  c.addChild(new Graphics().circle(0, 0, size / 2 - 2).fill(0x17181d));
  if (!on) p.tint = 0xbfc1c8;
  c.addChild(p, pic('k.vong', size)); if (seen || on) c.addChild(new Graphics().circle(0, 0, size / 2 + 0.5).stroke({ width: 2, color: seen ? 0xffffff : C.accent })); return c;
}

/** Ba bậc kỹ năng ở cấp 4, 7, 10; mỗi bậc chọn một trong hai, đổi lúc nào cũng được. */
function picks(h: SheetHost, id: string, lv: number) {
  const m = h.meta, mine = m.pick[id] ?? [0, 0, 0], d = DATA.heroes[id]; let head = '', note = '';
  if (pickSeen === id + '.ult' && d.ult) { head = d.ult.name; note = `${d.ult.blurb} Hồi ${d.ult.cooldown} giây.`; }
  GROWTH.pickAt.forEach((need, i) => {
    const y = T + 102 + i * 53, open = lv >= need, b = new Container(); b.position.set(L + 412, y);
    b.addChild(new Graphics().poly(cut(22, 22, 5)).fill(0x24242a).stroke({ width: 1.5, color: open ? C.accent : C.line }), plain(`${need}`, 12, open ? C.gold : C.muted, { fontWeight: '700' })); h.box.addChild(b);
    GROWTH.picks[id][i].forEach((p, n) => {
      const on = open && (mine[i] ?? 0) === n, key = `${id}.${i}.${n}`, c = medal(id, `${i}.${n}`, 38, on, pickSeen === key); c.position.set(L + 465 + n * 80, y);
      const t = fit(plain(p.name, 10.5, on ? C.gold : open ? C.armor : C.muted, { fontWeight: '700' }), 78); t.y = 25; c.addChild(t); h.box.addChild(c);
      h.hit(c, 78, 53, () => { pickSeen = key; if (open) { m.pick[id] = GROWTH.pickAt.map((_, q) => (q === i ? n : mine[q] ?? 0)); saveMeta(m); } audio.play(open && !on ? 'upgrade' : 'tap'); h.redraw(); });
      if (pickSeen === key) { head = p.name; note = p.desc + (open ? '' : ` Mở ở cấp ${need}.`); }
    });
  });
  h.box.addChild(new Graphics().rect(L + 404, T + 246, 176, 1.2).fill(C.line));
  if (head) left(h, head, L + 404, T + 257, 12, C.gold, 0, true);
  const y = head ? 265 : 252, t = left(h, head ? note : d.blurb ?? '', L + 404, T + y, 11, head ? C.armor : C.muted, 178);
  while (t.height > 320 - y && t.style.fontSize > 8.5) { t.style.fontSize -= 0.5; t.style.lineHeight = t.style.fontSize * 1.4; }  // đoạn dài thì chữ nhỏ lại cho nằm trong khung
}

/** Ba mẫu của ô đang xem và chi tiết món đang chọn. */
function gearBox(h: SheetHost, id: string) {
  const m = h.meta, d = DATA.heroes[id], G = GROWTH.gear, x = L + 404, models = Object.keys(G).filter(k => G[k].slot === slotSeen && fits(G[k], d));
  if (!models.includes(gearSeen)) gearSeen = inSlot(m, id, slotSeen)?.m ?? models.find(k => m.gear.some(q => q.m === k)) ?? models[0];
  left(h, GROWTH.slots[slotSeen], x, T + 88, 12, C.gold, 0, true); const lk = plain(`${m.parts} linh kiện`, 11, C.ice, { fontWeight: '700' }); lk.anchor.set(1, 0.5); lk.position.set(L + 580, T + 88); h.box.addChild(lk);
  models.forEach((k, i) => {
    const q = m.gear.find(o => o.m === k), c = new Container(); c.position.set(L + 431 + i * 61, T + 126); c.addChild(gearIcon(k, q ? q.r : -1, 52));
    if (gearSeen === k) c.addChild(new Graphics().poly(cut(56, 56, 10)).stroke({ width: 2, color: 0xffffff }));
    if (q?.by && q.by !== id) { const p = Art.portrait('hero.' + q.by, 19, C.line); p.position.set(18, -18); c.addChild(p); }
    const n = fit(plain(q ? G[k].name : `Boss màn ${G[k].level}`, 10, q ? C.armor : C.muted, { fontWeight: '700' }), 58); n.y = 35; c.addChild(n);
    h.box.addChild(c); h.hit(c, 60, 76, () => { gearSeen = k; audio.play('tap'); h.redraw(); });
  });
  const g = G[gearSeen], q = m.gear.find(o => o.m === gearSeen), R = GROWTH.rarity;
  h.box.addChild(new Graphics().rect(x, T + 175, 176, 1.2).fill(C.line));
  fit(left(h, g.name, x, T + 186, 13, q ? RARITY[q.r] : C.muted, 0, true), 176);
  left(h, q ? `Bậc ${R[q.r].name.toLowerCase()} · +${Math.round(R[q.r].main * 100)}% ${GROWTH.stat[g.slot]}` : `Rơi khi hạ boss màn ${g.level}`, x, T + 202, 11, C.ice);
  left(h, q && q.r >= 2 ? g.desc[q.r - 2] : `Từ bậc tím: ${g.desc[0]}`, x, T + 210, 11, q && q.r >= 2 ? C.armor : C.muted, 178);
  const wait = (k: number, n: number) => Math.max(1, n - m.luck[k]);
  left(h, `Hạ boss: chắc có tím trong ${wait(0, GROWTH.drop.purpleIn)} lần, cam trong ${wait(1, GROWTH.drop.orangeIn)} lần.`, x, T + 257, 9.5, C.muted, 178);
  if (!q) return;
  const cost = upCost(q), mine = q.by === id;
  steelButton(h, mine ? 'Cởi ra' : q.by ? `Lấy từ ${DATA.heroes[q.by].name}` : 'Mặc', L + (cost ? 446 : 492), T + 303, cost ? 88 : 150, 30, !mine, () => { wear(m, id, q); saveMeta(m); audio.play(mine ? 'sell' : 'upgrade'); h.redraw(); }, true, 12);
  if (cost) steelButton(h, m.parts >= cost ? `Nâng · ${cost} LK` : `Thiếu ${cost - m.parts} LK`, L + 538, T + 303, 88, 30, true, () => { if (upgradeItem(m, q)) { saveMeta(m); audio.play('upgrade'); h.redraw(); } }, m.parts >= cost, 12);
}
