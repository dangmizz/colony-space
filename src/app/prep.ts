// Chuẩn bị trận, trọn màn hình: bên trái là hình màn cùng tên, đợt, phần thưởng; bên phải là độ khó, người ra trận, tháp và hỗ trợ.
// Vật phẩm chưa có vẫn chạm chọn được: tạm tính Lõi trên bảng, chỉ trừ thật khi bấm vào trận.

import { Container, Graphics } from 'pixi.js';
import { gearIcon, RARITY } from '../art/gear';
import { cut, IconId } from '../art/icons';
import { Art } from '../art/registry';
import { audio } from '../audio/audio';
import { DATA } from '../core/data';
import { GROWTH, TOP } from '../core/growth';
import { Mode, MODES, TRIALS, tuneOf } from '../core/modes';
import type { World } from '../core/sim';
import { gearOf, heroLevel, pieceOf, stepBonus, ultLevel } from '../save/growth';
import { chapterOf, kitFor, Meta, saveMeta, teamFor } from '../save/save';
import { C, fit, plain, txt } from './draw';
import { foesIn } from './needs';
import { button, left, SheetHost, tile } from './sheets';

/** Kiểu trận đang chọn: thường, hai thử thách, hoặc Vô Tận (kèm bản đồ đang chọn). */
let mode: Mode | undefined, arena = '';
let gear: 'thap' | 'vat' = 'thap', kitPicked = '', itemPicked = '', spoilSeen = '';
/** Dòng giải thích đang nói về thứ vừa chạm. */
let about: 'kho' | 'thap' | 'vat' | '' = '', kitNote = '';
/** Vật phẩm chọn mang mà chưa có: trừ Lõi lúc vào trận. Mở bảng mới thì bỏ chọn, để không lần nào tự trừ. */
let buy: string[] = [];
export function prepMode(m?: Mode) { mode = m; arena = ''; buy = []; about = ''; kitNote = ''; itemPicked = ''; spoilSeen = ''; }

const LEVELS = ['Địch yếu hơn, thêm vàng. Hợp để làm quen.', 'Mức chuẩn của màn.', 'Địch khoẻ hơn, ít vàng hơn, có lính mạnh trà trộn.', 'Khó nhất: ít vàng, nhiều lính mạnh, càng về cuối càng nặng.'], BRIEF = ['dễ', 'chuẩn', 'khó', 'rất khó'];
const costOf = (id: string) => DATA.items.find(i => i.id === id)!.cost, sum = (ids: string[]) => ids.reduce((a, id) => a + costOf(id), 0);

const R = 372, PAD = 12;

export function drawPrep(h: SheetHost, first: string, saved: World | null, start: (levelId: string, resume: boolean, mode?: Mode) => void, pickHero: (id: string) => void) {
  const { w: W, h: H } = h.size, m = h.meta, deep = mode === 'endless', levelId = deep && arena ? arena : first, lv = DATA.levels[levelId], prog = m.levels[levelId], n = DATA.levelOrder.indexOf(levelId) + 1;
  const T = -H / 2 + PAD, X = -W / 2 + PAD, LW = W - R - PAD * 3, RX = X + LW + PAD, MID = RX + R / 2;
  const resumeWave = saved?.levelId === levelId && saved.mode === mode ? Math.max(1, saved.wave.started) : null;
  const team = teamFor(m, levelId), kit = kitFor(m, levelId), ch = chapterOf(m), firstRun = !mode && levelId === 'level1' && !Object.values(m.levels).some(l => l.wins);
  const ready = h.art([`menu:nho_${n}.webp`]);

  // nền: chính hình màn, phóng to và phủ tối
  if (ready) { const b = Art.picture(`nho_${n}`); b.anchor.set(0.5); b.scale.set(Math.max((W + 240) / b.texture.width, (H + 60) / b.texture.height)); h.box.addChild(b); }
  h.box.addChild(new Graphics().rect(-W, -H, W * 2, H * 2).fill({ color: 0x0b0b0d, alpha: ready ? 0.74 : 0.96 }));
  const plate = (x: number, w: number) => h.box.addChild(new Graphics().poly(cut(w + 11, H - 10, 12, x + w / 2, 0)).fill({ color: 0x1c1b1e, alpha: 0.88 }).stroke({ width: 1.5, color: C.line }));
  plate(X, LW); plate(RX, R);

  drawSide(h, levelId, n, ready, X, T, LW, H - PAD * 2, !firstRun && !mode, !!team, deep);

  // ---------- cột phải ----------
  const by = T + H - PAD * 2 - 19, go = !mode && prog?.wins ? 'Chơi lại' : 'Vào trận';
  if (firstRun) {
    // lần đầu vào game: chỉ nói phải làm gì, độ khó và vật phẩm để sau khi thắng màn 1
    const steps: [string, string][] = [['Giữ trạm phát sóng', `Đừng để địch chạy tới trạm. Mất hết ${lv.lives} mạng là thua.`], ['Dựng tháp trên bãi đáp', 'Chạm bãi trống rồi chọn tháp. Hạ địch thì có thêm vàng.'], ['Đưa Rây Mông ra chặn đường', 'Kéo Rây Mông tới chỗ địch đi qua. Anh gục thì nửa phút sau quay lại.']];
    const pics = h.art(lv.towers.map(t => 'tower.' + t));
    steps.forEach(([a, b], i) => {
      const c = tile(h, MID, T + 38 + i * 78, R, 70, C.line, 0x262528), p = i === 0 ? Art.icon('lives', 28) : i === 2 ? Art.portrait('hero.an', 40, C.accent) : pics ? Art.towerIcon(lv.towers[0], 46) : null;
      if (p) { p.x = -R / 2 + 34; c.addChild(p); }
      const t = plain(a, 14, C.gold, { fontWeight: '700' }), d = plain(b, 12, C.armor, { wordWrap: true, wordWrapWidth: R - 84, lineHeight: 16 });
      t.anchor.set(0, 0.5); t.position.set(-R / 2 + 66, -20); d.anchor.set(0, 0); d.position.set(-R / 2 + 66, -9); c.addChild(t, d);
    });
    left(h, 'Thắng màn này thì được chọn độ khó và mang hỗ trợ.', RX, T + 244, 12, C.muted);
    button(h, 'Đóng', RX + 48, by, 96, 38, C.panelHi, 14, () => h.close());
    button(h, resumeWave !== null ? `Tiếp tục · đợt ${resumeWave}` : 'Vào trận', RX + 104 + (R - 104) / 2, by, R - 104, 38, C.accent, resumeWave !== null ? 15 : 17, () => start(levelId, resumeWave !== null, mode));
    return;
  }

  // hàng 1: kiểu trận
  if (deep) left(h, 'Chọn bản đồ', RX, T + 12, 13, C.gold, 0, true);
  else if ((prog?.stars ?? 0) >= 3) [undefined, ...TRIALS].forEach((md, i) => {
    const w = (R - 12) / 3, on = mode === md, c = tile(h, RX + w / 2 + i * (w + 6), T + 12, w, 24, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528), won = md && m.trials.includes(`${levelId}.${md}`);
    h.hit(c, w, 32, () => { mode = md; about = ''; audio.play('tap'); h.redraw(); });
    if (md) { const ic = Art.icon(md, 15); ic.x = -w / 2 + 13; ic.alpha = won ? 1 : 0.55; c.addChild(ic); }
    const t = fit(plain(md ? MODES[md].name : 'Trận thường', 11.5, on ? C.gold : C.armor, { fontWeight: '700' }), md ? w - 46 : w - 12); t.x = md ? 1 : 0; c.addChild(t);
    if (won) { const ck = Art.icon('check', 12); ck.x = w / 2 - 12; c.addChild(ck); }
  });
  else { left(h, 'Độ khó', RX, T + 12, 13, C.gold, 0, true); if (prog) { const t = left(h, 'Đạt 3 sao để mở hai thử thách', 0, T + 12, 11, C.muted); t.anchor.set(1, 0.5); t.x = RX + R; } }

  // hàng 2: độ khó, luật thử thách, hoặc bản đồ Vô Tận
  const row = <Q>(list: Q[], y: number, hgt: number, f: (c: Q, i: number, x: number, w: number) => void) => { const w = (R - (list.length - 1) * 6) / list.length; list.forEach((q, i) => f(q, i, RX + w / 2 + i * (w + 6), w)); };
  const choice = (x: number, w: number, a: string, b: string, on: boolean, tap: () => void) => {
    const c = tile(h, x, T + 49, w, 38, on ? 0xffdc9a : C.line, on ? 0xf09a1e : 0x262528, () => { audio.play('tap'); tap(); h.redraw(); });
    const p = fit(plain(a, 12.5, on ? 0x1d140a : C.armor, { fontWeight: '700' }), w - 8), q = fit(plain(b, 10.5, on ? 0x3a2408 : C.muted), w - 8); p.y = -7; q.y = 9; c.addChild(p, q);
  };
  if (deep) row(MODES.endless.maps as string[], 0, 0, (id, _, x, w) => choice(x, w, DATA.levels[id].name, m.endless[id] ? `kỷ lục ${m.endless[id]} đợt` : 'chưa thử', id === levelId, () => { arena = id; }));
  else if (mode) {
    const md = mode as 'red' | 'ration', won = m.trials.includes(`${levelId}.${md}`), M = MODES[md], tw = tuneOf(levelId, md).towers, c = tile(h, MID, T + 49, R, 40, C.line, 0x262528), ic = Art.icon(md, 28); ic.x = -R / 2 + 22; c.addChild(ic);
    const t = plain(`${M.rule}${tw ? ` Tối đa ${tw} tháp.` : ''} ${won ? `Đã xong, chơi lại được ${M.again} Lõi.` : `Thưởng ${M.cores} Lõi và huy hiệu.`}`, 11, C.armor, { wordWrap: true, wordWrapWidth: R - 54, lineHeight: 14 }); t.anchor.set(0, 0.5); t.x = -R / 2 + 44; t.scale.set(Math.min(1, 38 / t.height)); c.addChild(t);
  } else row(DATA.rules.difficulty as { name: string }[], 0, 0, (d, i, x, w) => {
    const won = (prog?.diff ?? -1) >= i, plus = stepBonus(i, prog?.diff ?? -1).cores;
    choice(x, w, d.name, won ? 'đã thắng' : plus ? `thưởng ${plus} Lõi` : BRIEF[i], m.difficulty === i, () => { m.difficulty = i; about = 'kho'; saveMeta(m); });
  });

  // hàng 3: người ra trận, chạm để đổi
  if (team) row(team, 0, 0, (id, _, x, w) => {
    const c = tile(h, x, T + 95, w, 40, C.accent, 0x33261a, () => { audio.play('tap'); pickHero(id); }), p = Art.portrait('hero.' + id, 34, C.accent); p.x = -w / 2 + 22; c.addChild(p);
    const nm = fit(plain(DATA.heroes[id].name, 12, C.armor, { fontWeight: '700' }), w - 78), lvT = fit(plain(mode ? `cấp ${TOP}, không đồ` : `cấp ${heroLevel(m, id)}`, 10.5, C.ice), w - 104);
    nm.anchor.set(0, 0.5); nm.position.set(-w / 2 + 44, -8); lvT.anchor.set(0, 0.5); lvT.position.set(-w / 2 + 44, 9); c.addChild(nm, lvT);
    const U = DATA.heroes[id].ult; if (U && lv.ults) { const ic = Art.icon(U.kind, 19); ic.position.set(w / 2 - 42, 8); c.addChild(ic); if (!mode) { const q = plain(`${ultLevel(m, id)}`, 9.5, C.gold, { fontWeight: '700' }); q.position.set(w / 2 - 55, 10); c.addChild(q); } }
    const d = plain('Đổi', 10.5, C.gold, { fontWeight: '700' }); d.position.set(w / 2 - 17, 0); c.addChild(d);
  });
  else { const c = tile(h, MID, T + 95, R, 40, C.line, 0x262528), t = fit(plain('Ra trận: ' + lv.heroes.map(x => DATA.heroes[x.id].name + (x.joinWave ? ` (đợt ${x.joinWave})` : '')).join(', '), 12, C.armor, { fontWeight: '700' }), R - 24); c.addChild(t); }

  // hàng 4: tháp mang theo và hỗ trợ
  const slots = DATA.rules.towerSlots, picked = m.kit.filter(id => lv.towers.includes(id)).slice(0, slots), none = !!kit && !picked.length;
  buy = mode ? [] : buy.filter(id => !(m.items[id] > 0)); while (sum(buy) > m.cores) buy.pop(); // Lõi vừa tiêu ở trang Hero thì bỏ bớt
  const max = DATA.rules.itemSlots, own = m.loadout.filter(id => (m.items[id] ?? 0) > 0), bag = [...own, ...buy], spent = sum(buy), showItems = !mode && (!kit || gear === 'vat'), hy = T + 135;
  if (kit && !mode) (['thap', 'vat'] as const).forEach((q, i) => button(h, q === 'thap' ? `Tháp ${picked.length}/${slots}` : `Hỗ trợ ${bag.length}/${max}`, RX + 50 + i * 106, hy, 100, 24, gear === q ? C.accent : C.panelHi, 12, () => { gear = q; about = ''; audio.play('tap'); h.redraw(); }));
  else left(h, mode ? (kit ? `Tháp ${picked.length}/${slots}` : 'Tháp dùng được') : `Hỗ trợ mang theo ${bag.length}/${max}`, RX, hy, 13, C.gold, 0, true);
  let line = '', tint: number = C.muted;
  if (showItems) {
    const t = left(h, spent ? `Có ${m.cores} Lõi, còn ${m.cores - spent}` : `Có ${m.cores} Lõi`, 0, hy, 12, C.ice, 0, true); t.anchor.set(1, 0.5); t.x = RX + R; const lo = Art.icon('loi', 17); lo.position.set(RX + R - t.width - 12, hy); h.box.addChild(lo);
    const w = (R - 12) / 3;
    DATA.items.forEach((it, i) => {
      const have = m.items[it.id] ?? 0, on = bag.includes(it.id), locked = (it.fromChapter ?? 1) > ch, lack = it.cost - (m.cores - spent), full = !on && bag.length >= max, can = on || have > 0 || lack <= 0;
      const c = tile(h, RX + w / 2 + (i % 3) * (w + 6), T + 173 + Math.floor(i / 3) * 48, w, 44, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528, () => {
        itemPicked = it.id; about = 'vat'; kitNote = '';
        if (locked) kitNote = 'Mở ở chương 2.';
        else if (on) { m.loadout = m.loadout.filter(q => q !== it.id); buy = buy.filter(q => q !== it.id); saveMeta(m); }
        else if (full) kitNote = `Chỉ mang được ${max} món, chạm món đang mang để bỏ.`;
        else if (have) { m.loadout = [...own, it.id]; saveMeta(m); }
        else if (lack <= 0) buy = [...buy, it.id];
        else kitNote = `Thiếu ${lack} Lõi. Lõi có từ sao mới, thử thách và thành tựu.`;
        audio.play('tap', kitNote ? 0.5 : 1); h.redraw();
      });
      const ic = Art.icon(it.id as IconId, 28); ic.x = -w / 2 + 22; ic.alpha = locked ? 0.3 : can ? 1 : 0.5; c.addChild(ic);
      const put = (s: string, y: number, size: number, col: number, bold: boolean, dx = 0) => { const q = fit(plain(s, size, col, bold ? { fontWeight: '700' } : {}), w - 56 - dx); q.anchor.set(0, 0.5); q.position.set(-w / 2 + 42 + dx, y); c.addChild(q); };
      put(it.name, -8, 11.5, locked || !can ? C.muted : C.armor, true);
      const price = !locked && !have; if (price) { const q = Art.icon('loi', 13); q.position.set(-w / 2 + 48, 9); q.alpha = can ? 1 : 0.6; c.addChild(q); }
      put(locked ? 'Mở ở chương 2' : have ? (on ? `Mang · có ${have}` : `Có ${have}`) : on ? `Trừ ${it.cost} Lõi` : lack > 0 ? `${it.cost} · thiếu ${lack}` : `${it.cost} Lõi`, 9, 10.5, on ? C.gold : price && can ? C.ice : C.muted, on, price ? 13 : 0);
      if (on) c.addChild(tick(w / 2 - 7, -16));
    });
    const it = DATA.items.find(i => i.id === itemPicked);
    if (about === 'vat' && it) { line = `${it.name}: ${it.desc}. ${kitNote}`; tint = C.armor; }
    else line = 'Chạm để mang theo. Món chưa có thì trừ Lõi khi vào trận; không dùng tới thì vẫn còn.';
  } else {
    const pics = h.art(lv.towers.map(t => 'tower.' + t)), w = (R - 18) / 4, room = slots - picked.length;
    const keep = (ids: string[]) => { m.kit = [...ids, ...m.kit.filter(id => !lv.towers.includes(id))].slice(0, slots); saveMeta(m); };
    if (kit) button(h, 'Bỏ hết', RX + R - 36, hy, 72, 24, C.panelHi, 12, () => { keep([]); about = ''; audio.play('tap'); h.redraw(); }, picked.length > 0);
    lv.towers.forEach((id, i) => {
      const on = !kit || picked.includes(id), c = tile(h, RX + w / 2 + (i % 4) * (w + 6), T + 173 + Math.floor(i / 4) * 48, w, 44, kit && on ? 0x6fd36a : 0x3a3733, kit && on ? 0x2c3a26 : 0x1f1e21, () => {
        kitPicked = id; about = 'thap'; kitNote = '';
        if (kit) { if (on) keep(picked.filter(q => q !== id)); else if (room) keep([...picked, id]); else kitNote = `Đã đủ ${slots}, bỏ bớt một tháp đã.`; }
        audio.play('tap'); h.redraw();
      });
      if (pics) { const a = Art.towerIcon(id, 36); a.x = -w / 2 + 20; a.alpha = on ? 1 : 0.4; c.addChild(a); }
      const nm = plain(DATA.towers[id].name.replace(' ', '\n'), 10.5, on ? C.armor : C.muted, { fontWeight: '700', lineHeight: 13 }); fit(nm, w - 42); nm.anchor.set(0, 0.5); nm.position.set(-w / 2 + 39, 1); c.addChild(nm);
      if (kit && on) c.addChild(tick(w / 2 - 7, -16));
    });
    const t = DATA.towers[kitPicked];
    if (about === 'thap' && (kitNote || (t && lv.towers.includes(kitPicked)))) { line = kitNote || `${t.name}: ${t.blurb}`; tint = kitNote ? C.gold : C.armor; }
    else line = kit ? (room ? `Chạm để chọn, còn ${room} chỗ.` : `Đủ ${slots} tháp. Chạm lại để bỏ.`) : 'Thử thách và Vô Tận không mang hỗ trợ.';
  }
  if (about === 'kho' && !mode) { line = `${(DATA.rules.difficulty[m.difficulty] as { name: string }).name}: ${LEVELS[m.difficulty]}`; tint = C.armor; }
  const say = left(h, line, RX, T + 250, 11.5, tint, R); say.scale.set(Math.min(1, 34 / say.height));

  // chân bảng
  const enter = () => {
    if (none) { gear = 'thap'; about = 'thap'; kitNote = 'Chạm để chọn ít nhất một tháp.'; audio.play('tap', 0.5); h.redraw(); return; }
    if (buy.length) { for (const id of buy) { m.cores -= costOf(id); m.items[id] = (m.items[id] ?? 0) + 1; } m.loadout = [...own, ...buy].slice(0, max); buy = []; saveMeta(m); audio.play('coin'); }
    start(levelId, false, mode);
  };
  const label = spent ? `${go} · trừ ${spent} Lõi` : go;
  button(h, 'Đóng', RX + 39, by, 78, 38, C.panelHi, 14, () => h.close());
  if (resumeWave !== null) {
    button(h, `Tiếp tục · đợt ${resumeWave}`, RX + 84 + 70, by, 140, 38, C.panelHi, 14, () => start(levelId, true, mode));
    button(h, label, RX + 230 + (R - 230) / 2, by, R - 230, 38, C.accent, 15, enter, !none);
  } else button(h, label, RX + 84 + (R - 84) / 2, by, R - 84, 38, C.accent, 17, enter, !none);
}

const tick = (x: number, y: number) => new Graphics().circle(x, y, 7).fill(0x3fae49).stroke({ width: 1.2, color: 0x16301a }).moveTo(x - 3.4, y).lineTo(x - 0.8, y + 2.6).lineTo(x + 3.7, y - 2.7).stroke({ width: 1.9, color: 0xffffff, cap: 'round', join: 'round' });

/** Cột trái: hình màn có mũi tên lối vào và chấm trạm, tên, số đợt, rồi phần thưởng. */
function drawSide(h: SheetHost, levelId: string, n: number, ready: boolean, X: number, T: number, w: number, H: number, spoils: boolean, team: boolean, deep: boolean) {
  const lv = DATA.levels[levelId], prog = h.meta.levels[levelId], ph = Math.min(w * 0.55, H - 122), pw = ph / 0.55, px = X + (w - pw) / 2, frame = cut(pw, ph, 10, px + pw / 2, T + ph / 2);
  h.box.addChild(new Graphics().poly(frame).fill(0x151417));
  if (ready) { const p = Art.picture(`nho_${n}`), k = new Graphics().poly(frame).fill(0xffffff); p.position.set(px, T); p.width = pw; p.height = ph; p.mask = k; h.box.addChild(p, k); }
  // toạ độ bản đồ sang ảnh nhỏ (ảnh vẽ rộng hơn bản đồ 100 điểm hai bên, 50 điểm trên dưới)
  const at = (q: number[]) => ({ x: px + Math.max(0.03, Math.min(0.97, (q[0] + 100) / 1000)) * pw, y: T + Math.max(0.06, Math.min(0.94, (q[1] + 50) / 550)) * ph }), g = new Graphics(), seen = new Set<string>();
  for (const p of lv.paths as unknown as { points: number[][] }[]) {
    const P = p.points, i = Math.max(0, P.findIndex(q => q[0] > -75 && q[0] < 875 && q[1] > -25 && q[1] < 475)), a = P[i], b = P[Math.min(P.length - 1, i + 2)], e = P[P.length - 1], s = at(a), d = Math.atan2(b[1] - a[1], b[0] - a[0]), key = `${Math.round(s.x / 9)},${Math.round(s.y / 9)}`, z = at(e), kz = `t${Math.round(z.x / 9)},${Math.round(z.y / 9)}`;
    const turn = (r: number, o: number) => ({ x: s.x + Math.cos(d + o) * r, y: s.y + Math.sin(d + o) * r });
    if (!seen.has(key)) { seen.add(key); g.poly([turn(9, 0), turn(7.5, 2.4), turn(3, Math.PI), turn(7.5, -2.4)]).fill(C.red).stroke({ width: 1.5, color: 0xffffff }); }
    if (!seen.has(kz)) { seen.add(kz); g.circle(z.x, z.y, 6.5).fill({ color: C.ink, alpha: 0.7 }).circle(z.x, z.y, 4).fill(C.accent).stroke({ width: 1.3, color: 0xffffff }); }
  }
  g.poly(frame).stroke({ width: 2, color: lv.boss && !deep ? C.red : C.line }); h.box.addChild(g);

  const y = T + ph;
  const k = left(h, deep ? 'SAU TRẬN CUỐI' : `MÀN ${n}${lv.boss ? ' · BOSS VÙNG' : ''}`, X + 2, y + 15, 11.5, lv.boss && !deep ? 0xff8a70 : C.accent, 0, true);
  if (!deep && (prog || team)) for (let i = 0; i < 3; i++) { const s = Art.icon('star', 15); s.position.set(X + w - 42 + i * 17, y + 15); s.alpha = i < (prog?.stars ?? 0) ? 1 : 0.18; h.box.addChild(s); }
  fit(k, w - 62);
  const name = txt(deep ? MODES.endless.name : lv.name, 22); name.anchor.set(0, 0.5); name.position.set(X + 2, y + 36); h.box.addChild(fit(name, w - 4));
  fit(left(h, deep ? 'Địch không dừng. Trụ được mấy đợt?' : `${lv.waves.length} đợt · ${roads(lv)}${!team && prog ? ` · kỷ lục ${prog.bestLives} mạng` : ''}`, X + 2, y + 57, 12, C.muted), w - 4);
  // địch của màn: con đã gặp thì hiện hình, con lạ để dấu hỏi. Đủ chỗ mới vẽ.
  const fy = y + 88;
  if (!deep && fy + 20 < T + H - 42) {
    const all = new Set<string>(); foesIn([lv.waves, lv.elite?.add], all); const cap = Math.floor((w + 4) / 38), known = (e: string) => h.meta.seen.includes('enemy.' + e), list = [...all].filter(e => !/^tau[2-5]$/.test(e)).sort((a, b) => +!!DATA.enemies[b].boss - +!!DATA.enemies[a].boss || +!!DATA.enemies[b].elite - +!!DATA.enemies[a].elite || +known(b) - +known(a)), show = list.length > cap ? list.slice(0, cap - 1) : list, pics = h.art(show.filter(known).map(e => 'enemy.' + e));
    show.forEach((e, i) => {
      const c = tile(h, X + 19 + i * 38, fy, 34, 34, DATA.enemies[e].boss ? C.red : C.line, 0x262528);
      if (!known(e)) { c.addChild(plain('?', 15, C.muted)); return; }
      if (!pics) return;
      const a = Art.actor('enemy.' + e), B = Art.body('enemy.' + e), z = Math.min(26 / B.h, 29 / B.w); a.facing = 1; a.update(0); a.root.scale.set(z); a.root.y = DATA.enemies[e].flying ? 30 * z : 13; const k = new Graphics().poly(cut(32, 32, 7)).fill(0xffffff); a.root.mask = k; c.addChild(a.root, k);
    });
    if (show.length < list.length) { const c = tile(h, X + 19 + show.length * 38, fy, 34, 34, C.line, 0x262528); c.addChild(plain(`+${list.length - show.length}`, 12, C.muted, { fontWeight: '700' })); }
  }
  if (spoils) spoilsRow(h, levelId, X + 2, w - 4, T + H - 19);
}
/** Mô tả lối đi: số lối vào, số lối ra. */
function roads(lv: (typeof DATA.levels)[string]) {
  const n = (f: (p: number[][]) => number[]) => new Set(lv.paths.map(p => { const q = f((p as unknown as { points: number[][] }).points); return `${Math.round(q[0] / 30)},${Math.round(q[1] / 30)}`; })).size, so = ['', 'một', 'hai', 'ba'];
  const a = n(p => p[0]), b = n(p => p[p.length - 1]);
  return `${so[a]} lối vào${b > 1 ? `, ${so[b]} lối ra` : ''}`;
}
/** Thắng thì được gì: đồ boss kèm tỉ lệ theo độ khó, hoặc linh kiện và món riêng của màn thường. Chạm vào món để xem tên. */
function spoilsRow(h: SheetHost, levelId: string, x: number, w: number, y: number) {
  const m: Meta = h.meta, boss = gearOf(levelId), p = pieceOf(levelId), list = boss.length ? boss : p ? [p.m] : [], own = (k: string) => m.gear.find(q => q.m === k), F = GROWTH.farm;
  if (!list.length) return;
  const room = w - list.length * 39 - 6;
  const say = (a: string, b: string, col: number = C.gold) => { fit(left(h, a, x, y - 8, 11.5, col, 0, true), room); fit(left(h, b, x, y + 9, 10.5, C.armor), room); };
  if (list.includes(spoilSeen)) { const q = own(spoilSeen); say(GROWTH.gear[spoilSeen].name, q ? `Đang có bậc ${GROWTH.rarity[q.r].name.toLowerCase()}` : 'Chưa có món này', q ? RARITY[q.r] : C.gold); }
  else if (boss.length) { const r = GROWTH.drop.rate[m.difficulty]; say('Boss rơi 1 trong 3 món', `Tím ${r[2]}% · Cam ${r[3]}%`); }
  else say(`Thắng: +${F.parts[m.difficulty]} linh kiện`, own(p!.m) ? 'Đã có món riêng của màn' : m.levels[p!.boss]?.wins ? `Món riêng: ${m.farm[levelId] ?? 0}/${F.wins} lần thắng` : `Món riêng: hạ boss màn ${DATA.levelOrder.indexOf(p!.boss) + 1} trước`);
  if (!h.art(['menu:do'])) return;
  list.forEach((k, i) => {
    const q = own(k), c = new Container(); c.position.set(x + w - 18 - (list.length - 1 - i) * 39, y); c.addChild(gearIcon(k, q ? q.r : -1, 34, true));
    if (q) { const ck = Art.icon('check', 13); ck.position.set(12, -12); c.addChild(ck); }
    if (spoilSeen === k) c.addChild(new Graphics().poly(cut(37, 37, 7)).stroke({ width: 2, color: 0xffffff }));
    h.box.addChild(c); h.hit(c, 38, 42, () => { spoilSeen = spoilSeen === k ? '' : k; audio.play('tap'); h.redraw(); });
  });
}
