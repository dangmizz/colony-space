// Ba bảng lớn mở từ bản đồ vùng: cây nâng cấp, chuẩn bị trận (độ khó, vật phẩm), sổ tay.
// Mỗi bảng chỉ là một hàm vẽ vào khung 600×332; bản đồ vùng lo nền tối, nút đóng và vẽ lại sau mỗi lần chạm.

import { Container, Graphics } from 'pixi.js';
import { Art } from '../art/registry';
import { cut, IconId } from '../art/icons';
import { audio } from '../audio/audio';
import { DATA, diffOf, UpgradeDef, upgradeOpen } from '../core/data';
import { gearIcon, RARITY } from '../art/gear';
import { buildHero, fits, GearSlot, GROWTH, SLOTS, TOP } from '../core/growth';
import { buildsFor, heroLevel, inSlot, upCost, upgradeItem, wear } from '../save/growth';
import { chapterOf, heroesOwned, kitFor, Meta, saveMeta, squad, starsTotal, swapHero, teamFor } from '../save/save';
import { Mode, MODES, TRIALS, tuneOf } from '../core/modes';
import type { World } from '../core/sim';
import { ACHIEVEMENTS, progressOf } from '../save/progress';
import diary from '../data/diary.json';
import { C, fit, makeButton, plain, txt } from './draw';

export const SHEET = { w: 604, h: 336 };
export interface SheetHost {
  meta: Meta; box: Container;
  /** Vùng chạm chữ nhật quanh (x, y) trong hệ toạ độ của bảng. */
  hit(v: Container, w: number, h: number, onTap: () => void): void;
  redraw(): void; close(): void;
  /** Ảnh cho hình trong bảng: đủ thì trả về true; chưa thì đi nạp rồi tự vẽ lại bảng. */
  art(ids: string[]): boolean;
}

function button(h: SheetHost, label: string, x: number, y: number, w: number, hgt: number, color: number, size: number, onTap: () => void, on = true) {
  const b = makeButton(label, w, hgt, on ? color : 0x232225, size);
  b.view.position.set(x, y); b.view.alpha = on ? 1 : 0.55;
  h.box.addChild(b.view); h.hit(b.view, w, Math.max(38, hgt), onTap);
}
function tile(h: SheetHost, x: number, y: number, w: number, hgt: number, line: number, fill: number, onTap?: () => void) {
  const c = new Container(); c.position.set(x, y);
  c.addChild(new Graphics().poly(cut(w, hgt, 8)).fill(fill).stroke({ width: 2, color: line }));
  h.box.addChild(c);
  if (onTap) h.hit(c, w, hgt, onTap);
  return c;
}
const L = -SHEET.w / 2, T = -SHEET.h / 2;
const left = (h: SheetHost, s: string, x: number, y: number, size: number, color: number = C.armor, wrap = 0, bold = false) => {
  const t = plain(s, size, color, { ...(wrap ? { wordWrap: true, wordWrapWidth: wrap, lineHeight: size * 1.4 } : {}), ...(bold ? { fontWeight: '700' as const } : {}) });
  t.anchor.set(0, wrap ? 0 : 0.5); t.position.set(x, y); h.box.addChild(t); return t;
};

// ---------------- cây nâng cấp ----------------

export const freeStars = (m: Meta) => starsTotal(m) - m.upgrades.reduce((a, id) => a + (DATA.upgrades.find(u => u.id === id)?.cost ?? 0), 0);
const BRANCH: Record<string, IconId> = { 'Vũ Khí': 'ngam', Hero: 'khien', 'Đổ Bộ': 'nhom', 'Phản Ứng': 'no' };
let picked = 'ongngam';

export function drawUpgrades(h: SheetHost) {
  const m = h.meta, free = freeStars(m);
  const title = txt('Nâng cấp', 22); title.position.set(0, T + 24); h.box.addChild(title);
  const st = Art.icon('star', 22); st.position.set(-L - 96, T + 24); h.box.addChild(st);
  left(h, `rảnh ${free}`, -L - 82, T + 24, 14, C.gold, 0, true);
  Object.keys(BRANCH).forEach((b, r) => {
    const y = T + 74 + r * 50, list = DATA.upgrades.filter(u => u.branch === b);
    const ic = Art.icon(BRANCH[b], 26, C.gold); ic.position.set(L + 30, y - 6); h.box.addChild(ic);
    const nm = plain(b, 11, C.muted, { fontWeight: '700' }); nm.position.set(L + 30, y + 13); h.box.addChild(nm);
    list.forEach((u, i) => {
      const pair = i > 0 && list[i - 1].tier === u.tier, x = L + 100 + i * 77, owned = m.upgrades.includes(u.id), open = upgradeOpen(m.upgrades, u), can = !owned && open && free >= u.cost;
      if (i) {
        const on = owned || open;
        if (pair) { const o = plain('hoặc', 9, C.muted); o.position.set(x - 38.5, y - 25); h.box.addChild(o); }
        else h.box.addChildAt(new Graphics().rect(x - 45, y - 1, 13, 3).fill(on ? C.accent : C.line), 1);
      }
      const c = tile(h, x, y, 70, 39, picked === u.id ? 0xffffff : owned ? C.ice : can ? C.accent : C.line, owned ? 0x1d3136 : 0x262528, () => { picked = u.id; audio.play('tap'); h.redraw(); });
      const t = fit(plain(u.name, 10.5, owned ? C.ice : open ? C.armor : C.muted, { fontWeight: '700' }), 59); t.y = -8; c.addChild(t);
      const p = plain(owned ? 'Đã có' : `${u.cost} sao`, 10.5, owned ? C.ice : can ? C.gold : C.muted); p.y = 8; c.addChild(p);
    });
  });
  const u = DATA.upgrades.find(u => u.id === picked)!, y = T + 270;
  const owned = m.upgrades.includes(u.id), open = upgradeOpen(m.upgrades, u);
  left(h, u.name, L + 20, y - 8, 15, C.gold, 0, true);
  left(h, u.desc + (owned ? '' : !open ? ` · ${blocked(m.upgrades, u)}` : ''), L + 20, y + 11, 12);
  const can = !owned && open && free >= u.cost;
  button(h, owned ? 'Đã có' : can || !open ? `Mua · ${u.cost} sao` : `Thiếu ${u.cost - free} sao`, -L - 80, y, 130, 36, C.accent, 14, () => {
    if (!can) return;
    m.upgrades.push(u.id); saveMeta(m); audio.play('upgrade'); h.redraw();
  }, can);
  button(h, 'Chia lại', -70, -T - 24, 120, 34, C.panelHi, 13, () => { m.upgrades = []; saveMeta(m); audio.play('sell'); h.redraw(); });
  button(h, 'Xong', 70, -T - 24, 120, 34, C.accent, 14, () => h.close());
}
function blocked(owned: string[], u: UpgradeDef) {
  const rival = DATA.upgrades.find(o => o.branch === u.branch && o.tier === u.tier && o.id !== u.id && owned.includes(o.id));
  return rival ? `đã chọn ${rival.name}` : 'mua nút bên trái trước';
}

// ---------------- chuẩn bị trận ----------------

/** Kiểu trận đang chọn trong bảng: thường, hai thử thách, hoặc Vô Tận (kèm bản đồ đang chọn). */
let mode: Mode | undefined, arena = '';
export function prepMode(m?: Mode) { mode = m; arena = ''; }

export function drawPrep(h: SheetHost, first: string, saved: World | null, start: (levelId: string, resume: boolean, mode?: Mode) => void, pickHero: (id: string) => void) {
  const m = h.meta, deep = mode === 'endless', levelId = deep && arena ? arena : first, lv = DATA.levels[levelId], prog = m.levels[levelId], n = DATA.levelOrder.indexOf(levelId) + 1;
  const play = (resume: boolean) => start(levelId, resume, mode), resumeWave = saved?.levelId === levelId && saved.mode === mode ? Math.max(1, saved.wave.started) : null;
  const k = plain(deep ? 'SAU TRẬN CUỐI' : `MÀN ${n}${lv.boss ? ' · BOSS VÙNG' : ''}`, 12, C.accent, { letterSpacing: 1.5, fontWeight: '700' }); k.position.set(0, T + 17); h.box.addChild(k);
  const title = txt(deep ? MODES.endless.name : lv.name, 22); title.position.set(0, T + 37); h.box.addChild(title);
  const team = teamFor(m, levelId), heroes = team ? '' : ' · ' + lv.heroes.map(x => DATA.heroes[x.id].name + (x.joinWave ? ` (đợt ${x.joinWave})` : '')).join(', ');
  const info = plain(deep ? 'Địch không dừng. Trụ được mấy đợt?' : `${lv.waves.length} đợt · ${roads(lv)}${heroes}${prog ? (team ? ` · ${prog.stars} sao` : ` · kỷ lục ${prog.stars} sao, còn ${prog.bestLives} mạng`) : ''}`, 12, C.muted); info.position.set(0, T + 60); h.box.addChild(info);
  if (team) { const w = SHEET.w - 312; for (const c of [k, title, info]) { fit(c, w); c.x = L + 14 + w / 2; } }
  // hai ô "Ra trận": chạm vào ô nào thì mở trang Hero để đổi người đó
  if (team) {
    left(h, 'Ra trận', -L - 274, T + 14, 12, C.gold, 0, true); const hint = plain('chạm để đổi', 11, C.muted); hint.anchor.set(1, 0.5); hint.position.set(-L - 18, T + 14); h.box.addChild(hint);
    team.forEach((id, i) => {
      const c = tile(h, -L - 212 + i * 131, T + 45, 126, 42, C.accent, 0x4a3210, () => { audio.play('tap'); pickHero(id); });
      const p = Art.portrait('hero.' + id, 34, C.accent); p.x = -43; c.addChild(p);
      const nm = fit(plain(DATA.heroes[id].name, 12, C.armor, { fontWeight: '700' }), 78); nm.anchor.set(0, 0.5); nm.position.set(-21, -8); c.addChild(nm);
        const lvT = plain(mode ? `cấp ${TOP}, không đồ` : `cấp ${heroLevel(m, id)}`, 10.5, C.ice); lvT.anchor.set(0, 0.5); lvT.position.set(-21, 9); c.addChild(fit(lvT, 80));
    });
  }
  // lần đầu vào game: chỉ nói phải làm gì, độ khó và vật phẩm để sau khi thắng màn 1
  if (!mode && levelId === 'level1' && !Object.values(m.levels).some(l => l.wins)) {
    const steps: [string, string][] = [['Giữ trạm phát sóng', `Đừng để địch chạy tới trạm. Mất hết ${lv.lives} mạng là thua.`], ['Dựng tháp trên bãi đáp', 'Chạm bãi trống rồi chọn tháp. Hạ địch thì có thêm vàng.'], ['Đưa Rây Mông ra chặn đường', 'Kéo Rây Mông tới chỗ địch đi qua. Anh gục thì nửa phút sau quay lại.']];
    const ready = h.art(lv.towers.map(t => 'tower.' + t));
    steps.forEach(([a, b], i) => {
      const c = tile(h, 0, T + 112 + i * 54, 556, 48, C.line, 0x262528), p = i === 0 ? Art.icon('lives', 28) : i === 2 ? Art.portrait('hero.an', 36, C.accent) : ready ? Art.towerIcon(lv.towers[0], 42) : null;
      if (p) { p.x = -246; c.addChild(p); }
      const t = plain(a, 14, C.gold, { fontWeight: '700' }), d = plain(b, 12, C.armor);
      t.anchor.set(0, 0.5); t.position.set(-212, -10); d.anchor.set(0, 0.5); d.position.set(-212, 10); c.addChild(t, d);
    });
    left(h, 'Thắng màn này thì được chọn độ khó và mang vật phẩm.', L + 22, T + 272, 12, C.muted);
    const by = -T - 26;
    button(h, 'Đóng', -90, by, 130, 38, C.panelHi, 14, () => h.close());
    button(h, resumeWave !== null ? `Tiếp tục · đợt ${resumeWave}` : 'Vào trận', 80, by, 180, 38, C.accent, resumeWave !== null ? 15 : 17, () => play(resumeWave !== null));
    return;
  }
  left(h, deep ? 'Bản đồ' : mode ? 'Luật chơi' : 'Độ khó', L + 22, T + 82, 13, C.gold, 0, true);
  if (deep) MODES.endless.maps.forEach((id, i) => {
    const on = id === levelId, c = tile(h, L + 76 + i * 113, T + 114, 108, 40, on ? 0xffdc9a : C.line, on ? 0xf09a1e : 0x262528, () => { arena = id; audio.play('tap'); h.redraw(); });
    const a = plain(DATA.levels[id].name, 12, on ? 0x1d140a : C.armor, { fontWeight: '700' }); a.scale.set(Math.min(1, 100 / a.width)); a.y = -7; c.addChild(a);
    const b = plain(m.endless[id] ? `kỷ lục ${m.endless[id]} đợt` : 'chưa thử', 10.5, on ? 0x3a2408 : C.muted); b.y = 10; c.addChild(b);
  });
  else {
    // ba sao thì mở hai thử thách, chọn ngay trên hàng này
    if ((prog?.stars ?? 0) >= 3) [undefined, ...TRIALS].forEach((md, i) => {
      const on = mode === md, c = tile(h, L + 218 + i * 144, T + 81, 138, 24, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528), won = md && m.trials.includes(`${levelId}.${md}`);
      h.hit(c, 138, 32, () => { mode = md; audio.play('tap'); h.redraw(); });
      if (md) { const ic = Art.icon(md, 16); ic.x = -56; ic.alpha = won ? 1 : 0.55; c.addChild(ic); }
      const t = fit(plain(md ? MODES[md].name : 'Trận thường', 12, on ? C.gold : C.armor, { fontWeight: '700' }), md ? 92 : 126); t.x = md ? 2 : 0; c.addChild(t);
      if (won) { const ck = Art.icon('check', 13); ck.x = 58; c.addChild(ck); }
    });
    else { const t = left(h, prog ? 'Đạt 3 sao để mở hai thử thách' : '', 0, T + 82, 12, C.muted); t.anchor.set(1, 0.5); t.x = -L - 22; }
    if (mode) {
      const md = mode as 'red' | 'ration', won = m.trials.includes(`${levelId}.${md}`), M = MODES[md], c = tile(h, 0, T + 114, 560, 40, C.line, 0x262528), tw = tuneOf(levelId, md).towers;
      const ic = Art.icon(md, 30); ic.x = -256; c.addChild(ic);
      const t = plain(`${M.rule}${tw ? ` Tối đa ${tw} tháp.` : ''} ${won ? `Đã xong, chơi lại được ${M.again} Lõi.` : `Thưởng ${M.cores} Lõi và huy hiệu.`}`, 12, C.armor, { wordWrap: true, wordWrapWidth: 500, lineHeight: 16 }); t.anchor.set(0, 0.5); t.x = -230; c.addChild(t);
    } else DATA.rules.difficulty.forEach((_, i) => {
      const d = diffOf(lv, i);
      const on = m.difficulty === i, c = tile(h, L + 90 + i * 141, T + 114, 134, 40, on ? 0xffdc9a : C.line, on ? 0xf09a1e : 0x262528, () => { m.difficulty = i; saveMeta(m); h.redraw(); });
      const a = plain(d.name, 14, on ? 0x1d140a : C.armor, { fontWeight: '700' }); a.y = -7; c.addChild(a);
      const b = fit(plain(`máu ${Math.round(d.hp * 100)}%${(prog?.diff ?? -1) >= i ? ' · đã thắng' : ''}`, 10.5, on ? 0x3a2408 : C.muted), 122); b.y = 10; c.addChild(b);
    });
  }
  const kit = kitFor(m, levelId), ch = chapterOf(m), slots = DATA.rules.towerSlots, picked = m.kit.filter(id => lv.towers.includes(id)).slice(0, slots), none = !!kit && !picked.length;
  // chưa tích tháp nào thì chưa vào được, mở lại ngăn tháp cho thấy
  const enter = () => { if (none) { gear = 'thap'; kitNote = 'Chạm để chọn ít nhất một tháp'; audio.play('tap', 0.5); h.redraw(); } else play(false); };
  const byes = () => {
  const by = -T - 26, go = !mode && prog?.wins ? 'Chơi lại' : 'Vào trận';
  if (resumeWave !== null) {
    button(h, 'Đóng', -190, by, 110, 38, C.panelHi, 14, () => h.close());
    button(h, `Tiếp tục · đợt ${resumeWave}`, -20, by, 190, 38, C.panelHi, 15, () => play(true));
    button(h, go, 170, by, 150, 38, C.accent, 16, () => enter(), !none);
  } else {
    button(h, 'Đóng', -90, by, 130, 38, C.panelHi, 14, () => h.close());
    button(h, go, 80, by, 170, 38, C.accent, 17, () => enter(), !none);
  }
  };
  // thử thách và Vô Tận không mang vật phẩm
  const pics = (mode || (kit && gear === 'thap')) && h.art(lv.towers.map(t => 'tower.' + t));
  if (mode && !kit) {
    left(h, 'Tháp dùng được', L + 22, T + 149, 12, C.muted);
    lv.towers.forEach((id, i) => { const c = tile(h, L + 50 + i * 72, T + 207, 67, 80, C.line, 0x262528), nm = fit(plain(DATA.towers[id].name, 9.5, C.armor, { fontWeight: '700' }), 61); nm.y = 27; c.addChild(nm); if (pics) { const a = Art.towerIcon(id, 50); a.y = -10; c.addChild(a); } });
    byes(); return;
  }
  if (kit && !mode) (['thap', 'vat'] as const).forEach((q, i) => button(h, q === 'thap' ? `Tháp ${picked.length}/${slots}` : 'Vật phẩm', L + 74 + i * 112, T + 149, 104, 26, gear === q ? C.accent : C.panelHi, 12, () => { gear = q; audio.play('tap'); h.redraw(); }));
  if (kit && (mode || gear === 'thap')) {
    // chạm để tích, chạm lại để bỏ; bộ vừa mang trận trước còn nguyên tích
    const room = slots - picked.length, note = kitNote || (room ? `Chạm để chọn, còn ${room} chỗ` : `Đủ ${slots} tháp, chạm lại để bỏ`), x0 = L + (mode ? 22 : 250);
    left(h, note, x0, T + 149, 12, kitNote ? C.gold : C.muted); kitNote = '';
    const keep = (ids: string[]) => { m.kit = [...ids, ...m.kit.filter(id => !lv.towers.includes(id))].slice(0, slots); saveMeta(m); };
    button(h, 'Bỏ hết', -L - 58, T + 149, 84, 26, C.panelHi, 12, () => { keep([]); audio.play('tap'); h.redraw(); }, picked.length > 0);
    lv.towers.forEach((id, i) => {
      const on = picked.includes(id), c = tile(h, L + 50 + i * 72, T + 207, 67, 80, on ? 0x6fd36a : 0x3a3733, on ? 0x2c3a26 : 0x1f1e21, () => {
        if (on) keep(picked.filter(q => q !== id)); else if (room) { kitPicked = id; keep([...picked, id]); } else { kitPicked = id; kitNote = `Đã đủ ${slots}, bỏ bớt một tháp đã`; }
        audio.play('tap'); h.redraw();
      });
      if (pics) { const a = Art.towerIcon(id, 50); a.y = -10; a.alpha = on ? 1 : 0.35; c.addChild(a); }
      const nm = fit(plain(DATA.towers[id].name, 9.5, on ? C.armor : C.muted, { fontWeight: '700' }), 61); nm.y = 27; c.addChild(nm);
      if (on) c.addChild(new Graphics().circle(24, -30, 9).fill(0x3fae49).stroke({ width: 1.5, color: 0x16301a }).moveTo(19.5, -30).lineTo(23, -26.5).lineTo(28.8, -33.5).stroke({ width: 2.4, color: 0xffffff, cap: 'round', join: 'round' }));
      if (kitPicked === id) c.addChild(new Graphics().rect(-24, 37, 48, 2.5).fill(C.accent));
    });
    const t = DATA.towers[lv.towers.includes(kitPicked) ? kitPicked : picked[0] ?? lv.towers[0]]; left(h, `${t.name}: ${t.blurb}`, L + 22, T + 256, 12, C.armor, 556);
    byes(); return;
  }
  left(h, kit ? `Mang tối đa ${DATA.rules.itemSlots}` : `Vật phẩm: mang tối đa ${DATA.rules.itemSlots}, dùng rồi mới mất`, kit ? L + 250 : L + 22, T + 150, 13, kit ? C.muted : C.gold, 0, !kit);
  const lo = Art.icon('loi', 20); lo.position.set(-L - 70, T + 150); h.box.addChild(lo); left(h, `${m.cores} Lõi`, -L - 57, T + 150, 13, C.ice, 0, true);
  DATA.items.forEach((it, i) => {
    const x = L + 62 + i * 96, y = T + 206, have = m.items[it.id] ?? 0, on = m.loadout.includes(it.id) && have > 0, locked = (it.fromChapter ?? 1) > ch;
    const c = tile(h, x, y, 90, 88, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528, () => {
      itemPicked = it.id;
      if (!locked && have) { if (on) m.loadout = m.loadout.filter(q => q !== it.id); else { const cur = m.loadout.filter(q => (m.items[q] ?? 0) > 0); m.loadout = [...cur.slice(-DATA.rules.itemSlots + 1), it.id]; } saveMeta(m); }
      h.redraw();
    });
    const ic = Art.icon(it.id as IconId, 32); ic.y = -20; ic.alpha = locked ? 0.35 : 1; c.addChild(ic);
    const nm = fit(plain(it.name, 10.5, locked ? C.muted : C.armor, { fontWeight: '700' }), 82); nm.y = 7; c.addChild(nm);
    const q = plain(locked ? 'Mở ở chương 2' : on ? `Mang theo · ${have}` : have ? `Có ${have}` : 'Chưa có', 10, on ? C.gold : C.muted); q.y = 22; c.addChild(q);
    if (itemPicked === it.id) c.addChild(new Graphics().rect(-30, 37, 60, 2.5).fill(C.accent));
  });
  const it = DATA.items.find(i => i.id === itemPicked)!, locked = (it.fromChapter ?? 1) > ch;
  left(h, `${it.name}: ${it.desc}`, L + 22, T + 270, 12);
  if (!locked) button(h, `Đổi ${it.cost} Lõi`, -L - 76, T + 270, 116, 30, C.panelHi, 12, () => {
    if (m.cores < it.cost) return;
    m.cores -= it.cost; m.items[it.id] = (m.items[it.id] ?? 0) + 1;
    if (!m.loadout.includes(it.id) && m.loadout.filter(q => (m.items[q] ?? 0) > 0).length < DATA.rules.itemSlots) m.loadout = [...m.loadout.filter(q => (m.items[q] ?? 0) > 0), it.id];
    saveMeta(m); audio.play('coin'); h.redraw();
  }, m.cores >= it.cost);
  byes();
}
/** Mô tả lối đi: số lối vào, số lối ra. */
function roads(lv: (typeof DATA.levels)[string]) {
  const n = (f: (p: number[][]) => number[]) => new Set(lv.paths.map(p => { const q = f((p as unknown as { points: number[][] }).points); return `${Math.round(q[0] / 30)},${Math.round(q[1] / 30)}`; })).size, so = ['', 'một', 'hai', 'ba'];
  const a = n(p => p[0]), b = n(p => p[p.length - 1]);
  return `${so[a]} lối vào${b > 1 ? `, ${so[b]} lối ra` : ''}`;
}
let gear: 'thap' | 'vat' = 'thap', kitPicked = 'laserbeam', kitNote = '';
let itemPicked = 'bomlanh';

// ---------------- hero ----------------

let heroPicked = '';
/** Mở trang Hero ở đúng người này; để trống thì là người đầu đội. */
export function heroPage(id = '') { heroPicked = id; }
/** Có người mới nhập đội mà chưa mở trang Hero xem. */
export const newHeroes = (m: Meta) => heroesOwned(m).filter(id => !m.seen.includes('gap.' + id));
/** Màn mà thắng xong thì hero này vào đội. */
const joinAt = (id: string) => DATA.levelOrder.findIndex(l => DATA.levels[l].heroes.some(x => x.id === id) || (DATA.levels[l].joined ?? []).includes(id)) + 1;

/** Trang Hero: cả đội bên trái, người đang xem bên phải, và nút thay từng người đang ra trận. `swapped` chạy sau khi đổi. */
export function drawHeroes(h: SheetHost, stage: (id: string, scale: number) => Container, swapped?: () => void) {
  const m = h.meta, own = heroesOwned(m), team = squad(m), all = Object.keys(DATA.heroes), id = DATA.heroes[heroPicked] ? heroPicked : team[0] ?? all[0], d = DATA.heroes[id], has = own.includes(id);
  const title = txt('Hero', 22); title.anchor.set(0, 0.5); title.position.set(L + 22, T + 26); h.box.addChild(title);
  const wait = (k: number, n: number) => Math.max(1, n - m.luck[k]);
  if (htab === 'do' && has) fit(left(h, `${m.parts} linh kiện (LK) · chắc chắn có tím trong ${wait(0, GROWTH.drop.purpleIn)} lần hạ boss, cam trong ${wait(1, GROWTH.drop.orangeIn)} lần`, L + 86, T + 27, 11.5, C.muted), 404);
  else left(h, own.length > 2 ? 'Chọn hai người ra trận' : 'Đủ ba người thì chọn được ai ra trận', L + 86, T + 27, 12, C.muted);
  button(h, swapped ? 'Quay lại' : 'Xong', -L - 62, T + 26, 90, 32, C.panelHi, 13, () => h.close());
  all.forEach((q, i) => {
    const got = own.includes(q), on = team.includes(q), c = tile(h, L + 52 + (i % 4) * 68, T + 114 + Math.floor(i / 4) * 126, 64, 118, q === id ? 0xffffff : on ? C.accent : C.line, on ? 0x4a3210 : 0x262528, () => { heroPicked = q; audio.play('tap'); h.redraw(); });
    if (got) { const p = Art.portrait('hero.' + q, 50, on ? C.accent : C.line); p.y = -24; c.addChild(p); } else { const t = txt('?', 28, C.muted); t.y = -24; c.addChild(t); }
    const nm = fit(plain(got ? DATA.heroes[q].name : 'Chưa gặp', 11, got ? C.armor : C.muted, { fontWeight: '700' }), 58); nm.y = 12; c.addChild(nm);
    if (got) { const l = plain(`Cấp ${heroLevel(m, q)}`, 10.5, C.ice, { fontWeight: '700' }); l.y = 28; c.addChild(l); }
    const st = plain(on ? 'Ra trận' : got ? 'Dự bị' : `Màn ${joinAt(q)}`, 10.5, on ? C.gold : C.muted); st.y = 44; c.addChild(st);
  });
  const x = L + 300, w = -L - x - 16;
  h.box.addChild(new Graphics().poly(cut(w, 264, 10, x + w / 2, T + 188)).fill({ color: 0x151417, alpha: 0.8 }).stroke({ width: 1.5, color: C.line }));
  if (!has) { left(h, 'Chưa gặp', x + 14, T + 76, 19, C.muted, 0, true); left(h, `Thắng màn ${joinAt(id)} thì người này vào đội.`, x + 14, T + 96, 13, C.armor, w - 28); return; }
  HTABS.forEach(([t, n], i) => button(h, n, x + 49 + i * 92, T + 74, 88, 26, htab === t ? C.accent : C.panelHi, 12, () => { htab = t; audio.play('tap'); h.redraw(); }));
  if (htab === 'nhanh') return drawPicks(h, id, x, w);
  if (htab === 'do') return drawGear(h, id, x, w);
  const lv = heroLevel(m, id), exp = m.exp[id] ?? 0, now = buildHero(id, d, buildsFor(m, false)[id]);
  fit(left(h, d.name, x + 14, T + 102, 17, C.gold, 0, true), w - 112);
  left(h, `"${d.title}"`, x + 14, T + 119, 11.5, C.muted);
  left(h, `${d.flies ? 'Bay' : d.attack === 'melee' ? 'Cận chiến' : 'Bắn xa'} · ${Math.round(now.hp)} máu`, x + 14, T + 135, 12, C.ice, 0, true);
  const a0 = GROWTH.exp[lv - 1], a1 = GROWTH.exp[lv], g = new Graphics().rect(x + 14, T + 146, 100, 7).fill(0x0f0e10);
  g.rect(x + 14, T + 146, 100 * (a1 ? Math.min(1, Math.max(0, exp - a0) / (a1 - a0)) : 1), 7).fill(C.accent); h.box.addChild(g);
  left(h, a1 ? `còn ${a1 - Math.max(a0, exp)} EXP` : 'cấp cao nhất', x + 120, T + 149.5, 10.5, C.muted);
  if (h.art(['hero.' + id])) { const a = stage('hero.' + id, d.flies ? 1 : 1.35); a.position.set(x + w - 40, T + 142); h.box.addChild(a); } // người bay cao hơn chỗ đứng nên vẽ nhỏ lại
  const bl = left(h, d.blurb ?? '', x + 14, T + 159, 11.5, C.armor, w - 28);
  if (d.ult) { const u = left(h, `Tuyệt chiêu: ${d.ult.name}`, x + 14, bl.y + bl.height + 11, 12, C.gold, 0, true); left(h, `${d.ult.blurb} Hồi ${d.ult.cooldown} giây.`, x + 14, u.y + 8, 11.5, C.armor, w - 28); }
  const by = T + 300;
  if (own.length < 3) return;
  if (team.includes(id)) { const t = plain('Đang ra trận', 13, C.gold, { fontWeight: '700' }); t.position.set(x + w / 2, by); h.box.addChild(t); return; }
  team.forEach((q, i) => button(h, `Thay ${DATA.heroes[q].name}`, x + w / 2 + (i - 0.5) * 134, by, 128, 30, C.accent, 12, () => { swapHero(m, q, id); saveMeta(m); audio.play('upgrade'); if (swapped) swapped(); else h.redraw(); }));
}

type HTab = 'hoso' | 'nhanh' | 'do';
const HTABS: [HTab, string][] = [['hoso', 'Hồ sơ'], ['nhanh', 'Kỹ năng'], ['do', 'Đồ']];
let htab: HTab = 'hoso', pickSeen = '', slotSeen: GearSlot = 'vukhi', gearSeen = '';

/** Ba bậc kỹ năng ở cấp 4, 7, 10; mỗi bậc chọn một trong hai, đổi lúc nào cũng được. */
function drawPicks(h: SheetHost, id: string, x: number, w: number) {
  const m = h.meta, lv = heroLevel(m, id), mine = m.pick[id] ?? [0, 0, 0]; let note = '';
  GROWTH.pickAt.forEach((need, i) => {
    const y = T + 118 + i * 50, open = lv >= need; fit(left(h, `Cấp ${need}`, x + 12, y, 11, open ? C.gold : C.muted, 0, true), 40);
    GROWTH.picks[id][i].forEach((p, k) => {
      const on = open && (mine[i] ?? 0) === k, key = `${id}.${i}.${k}`, tw = (w - 66) / 2, c = tile(h, x + 56 + tw / 2 + k * (tw + 4), y, tw, 44, pickSeen === key ? 0xffffff : on ? C.accent : C.line, on ? 0x4a3210 : 0x262528, () => {
        pickSeen = key; if (open) { m.pick[id] = GROWTH.pickAt.map((_, q) => (q === i ? k : mine[q] ?? 0)); saveMeta(m); } audio.play(open && !on ? 'upgrade' : 'tap'); h.redraw();
      });
      c.addChild(fit(plain(p.name, 12, on ? C.gold : open ? C.armor : C.muted, { fontWeight: '700' }), tw - 12));
      if (pickSeen === key) note = p.desc + (open ? '' : ` Mở ở cấp ${need}.`);
    });
  });
  left(h, note || (lv < GROWTH.pickAt[0] ? `Đang cấp ${lv}. Lên cấp ${GROWTH.pickAt[0]} thì chọn được nhánh đầu tiên.` : 'Mỗi bậc chọn một. Đổi lại lúc nào cũng được, trận sau mới tính.'), x + 14, T + 252, 12, note ? C.armor : C.muted, w - 28);
}

/** Bốn ô đồ, ba mẫu của ô đang xem, và chi tiết món đang chọn. */
function drawGear(h: SheetHost, id: string, x: number, w: number) {
  const m = h.meta, d = DATA.heroes[id], G = GROWTH.gear;
  SLOTS.forEach((s, i) => {
    const q = inSlot(m, id, s), c = tile(h, x + 41 + i * 68, T + 119, 64, 54, slotSeen === s ? 0xffffff : C.line, 0x262528, () => { slotSeen = s; gearSeen = q?.m ?? ''; audio.play('tap'); h.redraw(); });
    if (q) { const a = gearIcon(q.m, q.r, 32); a.y = -8; c.addChild(a); } else { const t = plain('trống', 10.5, C.muted); t.y = -8; c.addChild(t); }
    const n = plain(GROWTH.slots[s], 10, C.armor, { fontWeight: '700' }); n.y = 18; c.addChild(n);
  });
  const models = Object.keys(G).filter(k => G[k].slot === slotSeen && fits(G[k], d));
  if (!models.includes(gearSeen)) gearSeen = inSlot(m, id, slotSeen)?.m ?? models.find(k => m.gear.some(q => q.m === k)) ?? models[0];
  models.forEach((k, i) => {
    const q = m.gear.find(o => o.m === k), c = tile(h, x + 51 + i * 91, T + 181, 87, 58, gearSeen === k ? 0xffffff : q?.by === id ? C.accent : C.line, q?.by === id ? 0x4a3210 : 0x262528, () => { gearSeen = k; audio.play('tap'); h.redraw(); });
    const a = gearIcon(k, q ? q.r : -1, 32); a.y = -8; c.addChild(a);
    const n = fit(plain(q ? G[k].name : `Boss màn ${G[k].level}`, 10, q ? C.armor : C.muted, { fontWeight: '700' }), 79); n.y = 19; c.addChild(n);
    if (q?.by && q.by !== id) { const p = Art.portrait('hero.' + q.by, 20, C.line); p.position.set(31, -16); c.addChild(p); }
  });
  const g = G[gearSeen], q = m.gear.find(o => o.m === gearSeen), R = GROWTH.rarity;
  left(h, q ? `${g.name} · ${R[q.r].name.toLowerCase()} · +${Math.round(R[q.r].main * 100)}% ${GROWTH.stat[g.slot]}` : `${g.name} · rơi khi hạ boss màn ${g.level}`, x + 14, T + 221, 11.5, q ? RARITY[q.r] : C.muted, 0, true);
  left(h, q && q.r >= 2 ? g.desc[q.r - 2] : `Từ bậc tím: ${g.desc[0]}`, x + 14, T + 230, 11.5, q && q.r >= 2 ? C.armor : C.muted, w - 28);
  if (!q) return;
  const cost = upCost(q), mine = q.by === id;
  button(h, mine ? 'Cởi ra' : q.by ? `Lấy từ ${DATA.heroes[q.by].name}` : 'Mặc', x + (cost ? 74 : w / 2), T + 299, 120, 30, mine ? C.panelHi : C.accent, 12, () => { wear(m, id, q); saveMeta(m); audio.play(mine ? 'sell' : 'upgrade'); h.redraw(); });
  if (cost) button(h, m.parts >= cost ? `Lên ${R[q.r + 1].name.toLowerCase()} · ${cost} LK` : `Thiếu ${cost - m.parts} linh kiện`, x + 208, T + 299, 138, 30, C.accent, 12, () => { if (upgradeItem(m, q)) { saveMeta(m); audio.play('upgrade'); h.redraw(); } }, m.parts >= cost);
}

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
  const pics = h.art(ids.filter(id => known.has(id)).map(id => (tab === 'dich' ? 'enemy.' : 'tower.') + id));
  ids.forEach((id, i) => {
    const dich = tab === 'dich', on = page[tab] === id, c = tile(h, dich ? L + 38 + (i % 3) * 48 : L + 52 + (i % 2) * 70, dich ? T + 66 + Math.floor(i / 3) * 40 : T + 86 + Math.floor(i / 2) * 64, dich ? 45 : 64, dich ? 37 : 58, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528, () => { page[tab] = id; form = ''; h.redraw(); });
    if (!known.has(id)) { const q = txt('?', 26, C.muted); c.addChild(q); return; }
    if (!pics) return;
    if (tab === 'thap') { const a = Art.towerIcon(id, 48); c.addChild(a); }
    else { const u = Art.unit('enemy.' + id), z = 29 / Math.max(28, u.height), a = stage('enemy.' + id, z); a.y = 14 + (DATA.enemies[id].flying ? 30 * z : 0); c.addChild(a); }
  });
  const id = page[tab], x = L + 172, w = -L - x - 22;
  h.box.addChild(new Graphics().poly(cut(w + 16, 268, 10, x + w / 2 - 2, T + 190)).fill({ color: 0x151417, alpha: 0.8 }).stroke({ width: 1.5, color: C.line }));
  if (!known.has(id)) { left(h, tab === 'thap' ? 'Chưa mở tháp này. Thắng thêm màn để nhận.' : 'Chưa gặp. Ra trận rồi quay lại đây.', x + 8, T + 90, 14, C.muted, w - 16); return; }
  if (tab === 'dich') {
    const e = DATA.enemies[id];
    left(h, e.name, x + 8, T + 78, 19, C.gold, 0, true);
    left(h, e.blurb ?? '', x + 8, T + 98, 13, C.armor, w - 16);
    const rows: [string, string][] = [['Máu', `${e.hp}`], ['Giáp', (e.armor ? `${Math.round(e.armor * 100)}%` : 'không') + (e.shield ? ` · khiên ${e.shield}` : '')], ['Tốc độ', e.speed > 60 ? 'rất nhanh' : e.speed >= 45 ? 'nhanh' : e.speed >= 35 ? 'vừa' : 'chậm'], ['Lọt thì mất', `${e.lives} mạng`], ['Vàng', `${e.gold}`],
      ['Kiểu', [e.flying ? 'bay' : 'đi bộ', e.insulated ? 'Dị Thể, cách điện' : 'robot', e.regen ? `hồi ${e.regen} máu/giây` : '', e.heal ? 'sửa đồng bọn' : '', e.leap ? 'nhảy qua người chặn' : '', e.burrow ? 'chui cát' : '', e.burst ? 'chết là nổ' : '', e.ward ? 'cấp khiên' : ''].filter(Boolean).join(', ')]];
    rows.forEach(([a, b], i) => { left(h, a, x + 8, T + 158 + i * 24, 13, C.muted); left(h, b, x + 110, T + 158 + i * 24, 13, C.armor, 0, true); });
    return;
  }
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

/** Bốn mươi thành tựu, mười hai món một trang. */
function drawAchievements(h: SheetHost) {
  const m = h.meta, per = 12, pages = Math.ceil(ACHIEVEMENTS.length / per); sheetNo = Math.min(sheetNo, pages - 1);
  ACHIEVEMENTS.slice(sheetNo * per, sheetNo * per + per).forEach((a, i) => {
    const got = m.done.includes(a.id), now = Math.min(a.n, progressOf(m, a)), x = (i % 2 ? 1 : -1) * 144, y = T + 68 + Math.floor(i / 2) * 39, c = tile(h, x, y, 282, 36, got ? C.gold : C.line, got ? 0x3a2b14 : 0x232225);
    const nm = plain(a.name, 13, got ? C.gold : C.armor, { fontWeight: '700' }); nm.anchor.set(0, 0.5); nm.position.set(-132, -7); c.addChild(nm);
    const ds = plain(a.desc, 10.5, C.muted); ds.anchor.set(0, 0.5); ds.scale.set(Math.min(1, 208 / ds.width)); ds.position.set(-132, 9); c.addChild(ds);
    if (got) { const ck = Art.icon('check', 20); ck.x = 118; c.addChild(ck); }
    else { const q = plain(a.n > 1 && a.k !== 'few' ? `${now.toLocaleString('vi-VN')}/${a.n.toLocaleString('vi-VN')}` : `+${a.cores} Lõi`, 11, C.armor, { fontWeight: '700' }); q.anchor.set(1, 0.5); q.x = 132; c.addChild(q); }
  });
  left(h, `Đã nhận ${m.done.length}/${ACHIEVEMENTS.length}`, L + 24, -T - 24, 13, C.gold, 0, true);
  button(h, '«', 180, -T - 24, 60, 32, C.panelHi, 16, () => { sheetNo = Math.max(0, sheetNo - 1); h.redraw(); }, sheetNo > 0);
  const pg = plain(`${sheetNo + 1}/${pages}`, 12, C.muted); pg.position.set(224, -T - 24); h.box.addChild(pg);
  button(h, '»', 266, -T - 24, 60, 32, C.panelHi, 16, () => { sheetNo = Math.min(pages - 1, sheetNo + 1); h.redraw(); }, sheetNo < pages - 1);
}
