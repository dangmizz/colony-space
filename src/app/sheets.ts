// Ba bảng lớn mở từ bản đồ vùng: cây nâng cấp, chuẩn bị trận (độ khó, vật phẩm), sổ tay.
// Mỗi bảng chỉ là một hàm vẽ vào khung 600×332; bản đồ vùng lo nền tối, nút đóng và vẽ lại sau mỗi lần chạm.

import { Container, Graphics } from 'pixi.js';
import { Art } from '../art/registry';
import { cut, IconId } from '../art/icons';
import { audio } from '../audio/audio';
import { DATA, UpgradeDef, upgradeOpen } from '../core/data';
import { heroesOwned, Meta, saveMeta, starsTotal, teamFor } from '../save/save';
import { C, makeButton, plain, txt } from './draw';

export const SHEET = { w: 604, h: 336 };
export interface SheetHost {
  meta: Meta; box: Container;
  /** Vùng chạm chữ nhật quanh (x, y) trong hệ toạ độ của bảng. */
  hit(v: Container, w: number, h: number, onTap: () => void): void;
  redraw(): void; close(): void;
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
    const y = T + 74 + r * 48, list = DATA.upgrades.filter(u => u.branch === b);
    const ic = Art.icon(BRANCH[b], 26, C.gold); ic.position.set(L + 30, y - 6); h.box.addChild(ic);
    const nm = plain(b, 11, C.muted, { fontWeight: '700' }); nm.position.set(L + 30, y + 13); h.box.addChild(nm);
    list.forEach((u, i) => {
      const x = L + 102 + i * 90 + (i === 5 ? 2 : 0), owned = m.upgrades.includes(u.id), open = upgradeOpen(m.upgrades, u), can = !owned && open && free >= u.cost;
      if (i) {
        const last = u.tier === 4 && i === 5, on = owned || open;
        if (last) { const o = plain('hoặc', 9, C.muted); o.position.set(x - 45, y - 26); h.box.addChild(o); }
        else h.box.addChildAt(new Graphics().rect(x - 52, y - 1, 14, 3).fill(on ? C.accent : C.line), 1);
      }
      const c = tile(h, x, y, 82, 42, picked === u.id ? 0xffffff : owned ? C.ice : can ? C.accent : C.line, owned ? 0x1d3136 : 0x262528, () => { picked = u.id; audio.play('tap'); h.redraw(); });
      const t = plain(u.name, u.name.length > 12 ? 10 : 11, owned ? C.ice : open ? C.armor : C.muted, { fontWeight: '700', align: 'center', wordWrap: true, wordWrapWidth: 78 }); t.y = -7; c.addChild(t);
      const p = plain(owned ? 'Đã có' : `${u.cost} sao`, 10.5, owned ? C.ice : can ? C.gold : C.muted); p.y = 11; c.addChild(p);
    });
  });
  const u = DATA.upgrades.find(u => u.id === picked)!, y = T + 268;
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

export function drawPrep(h: SheetHost, levelId: string, resumeWave: number | null, play: (resume: boolean) => void) {
  const m = h.meta, lv = DATA.levels[levelId], prog = m.levels[levelId], n = DATA.levelOrder.indexOf(levelId) + 1;
  const k = plain(`MÀN ${n}${lv.boss ? ' · BOSS VÙNG' : ''}`, 12, C.accent, { letterSpacing: 1.5, fontWeight: '700' }); k.position.set(0, T + 17); h.box.addChild(k);
  const title = txt(lv.name, 22); title.position.set(0, T + 37); h.box.addChild(title);
  const team = teamFor(m, levelId), heroes = team ? '' : ' · ' + lv.heroes.map(x => DATA.heroes[x.id].name + (x.joinWave ? ` (đợt ${x.joinWave})` : '')).join(', ');
  const info = plain(`${lv.waves.length} đợt · ${lv.paths.length > 1 ? 'hai lối vào' : 'một lối vào'}${heroes}${prog ? ` · kỷ lục ${prog.stars} sao, còn ${prog.bestLives} mạng` : ''}`, 12, C.muted); info.position.set(0, T + 60); h.box.addChild(info);
  if (team) for (const c of [k, title, info]) c.x = -70;
  if (team) heroesOwned(m).forEach((id, i) => {
    const on = team.includes(id), c = tile(h, -L - 154 + i * 52, T + 38, 48, 48, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528, () => { if (on) return; m.team = [team[1], id]; saveMeta(m); h.redraw(); });
    const p = Art.portrait('hero.' + id, 40, on ? C.accent : C.line); p.alpha = on ? 1 : 0.45; c.addChild(p);
  });
  left(h, 'Độ khó', L + 22, T + 84, 13, C.gold, 0, true);
  DATA.rules.difficulty.forEach((d, i) => {
    const on = m.difficulty === i, c = tile(h, L + 90 + i * 141, T + 114, 134, 40, on ? 0xffdc9a : C.line, on ? 0xf09a1e : 0x262528, () => { m.difficulty = i; saveMeta(m); h.redraw(); });
    const a = plain(d.name, 14, on ? 0x1d140a : C.armor, { fontWeight: '700' }); a.y = -7; c.addChild(a);
    const b = plain(`máu ${Math.round(d.hp * 100)}%${(prog?.diff ?? -1) >= i ? ' · đã thắng' : ''}`, 10.5, on ? 0x3a2408 : C.muted); b.y = 10; c.addChild(b);
  });
  left(h, `Vật phẩm: mang tối đa ${DATA.rules.itemSlots}, dùng rồi mới mất`, L + 22, T + 150, 13, C.gold, 0, true);
  const lo = Art.icon('loi', 20); lo.position.set(-L - 70, T + 150); h.box.addChild(lo); left(h, `${m.cores} Lõi`, -L - 57, T + 150, 13, C.ice, 0, true);
  DATA.items.forEach((it, i) => {
    const x = L + 62 + i * 96, y = T + 206, have = m.items[it.id] ?? 0, on = m.loadout.includes(it.id) && have > 0, locked = (it.fromChapter ?? 1) > 1;
    const c = tile(h, x, y, 90, 88, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528, () => {
      itemPicked = it.id;
      if (!locked && have) { if (on) m.loadout = m.loadout.filter(q => q !== it.id); else { const cur = m.loadout.filter(q => (m.items[q] ?? 0) > 0); m.loadout = [...cur.slice(-DATA.rules.itemSlots + 1), it.id]; } saveMeta(m); }
      h.redraw();
    });
    const ic = Art.icon(it.id as IconId, 32); ic.y = -20; ic.alpha = locked ? 0.35 : 1; c.addChild(ic);
    const nm = plain(it.name, 10.5, locked ? C.muted : C.armor, { fontWeight: '700' }); nm.y = 7; c.addChild(nm);
    const q = plain(locked ? 'Mở ở chương 2' : on ? `Mang theo · ${have}` : have ? `Có ${have}` : 'Chưa có', 10, on ? C.gold : C.muted); q.y = 22; c.addChild(q);
    if (itemPicked === it.id) c.addChild(new Graphics().rect(-30, 37, 60, 2.5).fill(C.accent));
  });
  const it = DATA.items.find(i => i.id === itemPicked)!, locked = (it.fromChapter ?? 1) > 1;
  left(h, `${it.name}: ${it.desc}`, L + 22, T + 270, 12);
  if (!locked) button(h, `Đổi ${it.cost} Lõi`, -L - 76, T + 270, 116, 30, C.panelHi, 12, () => {
    if (m.cores < it.cost) return;
    m.cores -= it.cost; m.items[it.id] = (m.items[it.id] ?? 0) + 1;
    if (!m.loadout.includes(it.id) && m.loadout.filter(q => (m.items[q] ?? 0) > 0).length < DATA.rules.itemSlots) m.loadout = [...m.loadout.filter(q => (m.items[q] ?? 0) > 0), it.id];
    saveMeta(m); audio.play('coin'); h.redraw();
  }, m.cores >= it.cost);
  const by = -T - 26, go = prog?.wins ? 'Chơi lại' : 'Vào trận';
  if (resumeWave !== null) {
    button(h, 'Đóng', -190, by, 110, 38, C.panelHi, 14, () => h.close());
    button(h, `Tiếp tục · đợt ${resumeWave}`, -20, by, 190, 38, C.panelHi, 15, () => play(true));
    button(h, go, 170, by, 150, 38, C.accent, 16, () => play(false));
  } else {
    button(h, 'Đóng', -90, by, 130, 38, C.panelHi, 14, () => h.close());
    button(h, go, 80, by, 170, 38, C.accent, 17, () => play(false));
  }
}
let itemPicked = 'bomlanh';

// ---------------- sổ tay ----------------

let tab: 'thap' | 'dich' = 'thap', page: Record<string, string> = { thap: 'machinegun', dich: 'bogi' }, form = '';
const GROUP: Record<string, string> = { physical: 'Vật lý', laser: 'Laser', electric: 'Điện', control: 'Khống chế' };

export function drawCodex(h: SheetHost, stage: (id: string, scale: number) => Container) {
  const m = h.meta;
  const title = txt('Sổ tay', 22); title.position.set(0, T + 24); h.box.addChild(title);
  (['thap', 'dich'] as const).forEach((t, i) => button(h, t === 'thap' ? 'Tháp' : 'Địch', L + 64 + i * 96, T + 26, 90, 32, tab === t ? C.accent : C.panelHi, 13, () => { tab = t; form = ''; h.redraw(); }));
  button(h, 'Xong', -L - 62, T + 26, 90, 32, C.panelHi, 13, () => h.close());
  const open = DATA.levelOrder.filter((_, i) => i === 0 || m.levels[DATA.levelOrder[i - 1]]?.wins);
  const known = tab === 'thap' ? new Set(open.flatMap(l => DATA.levels[l].towers)) : new Set(m.seen.filter(s => s.startsWith('enemy.')).map(s => s.slice(6)));
  const ids = Object.keys(tab === 'thap' ? DATA.towers : DATA.enemies);
  ids.forEach((id, i) => {
    const on = page[tab] === id, c = tile(h, L + 52 + (i % 2) * 70, T + 86 + Math.floor(i / 2) * 64, 64, 58, on ? 0xffdc9a : C.line, on ? 0x4a3210 : 0x262528, () => { page[tab] = id; form = ''; h.redraw(); });
    if (!known.has(id)) { const q = txt('?', 26, C.muted); c.addChild(q); return; }
    if (tab === 'thap') { const a = Art.towerIcon(id, 48); c.addChild(a); }
    else { const u = Art.unit('enemy.' + id), a = stage('enemy.' + id, 40 / Math.max(28, u.height)); a.y = 20 + (DATA.enemies[id].flying ? 30 * 40 / Math.max(28, u.height) : 0); c.addChild(a); }
  });
  const id = page[tab], x = L + 172, w = -L - x - 22;
  h.box.addChild(new Graphics().poly(cut(w + 16, 268, 10, x + w / 2 - 2, T + 190)).fill({ color: 0x151417, alpha: 0.8 }).stroke({ width: 1.5, color: C.line }));
  if (!known.has(id)) { left(h, tab === 'thap' ? 'Chưa mở tháp này. Thắng thêm màn để nhận.' : 'Chưa gặp. Ra trận rồi quay lại đây.', x + 8, T + 90, 14, C.muted, w - 16); return; }
  if (tab === 'dich') {
    const e = DATA.enemies[id];
    left(h, e.name, x + 8, T + 78, 19, C.gold, 0, true);
    left(h, e.blurb ?? '', x + 8, T + 98, 13, C.armor, w - 16);
    const rows: [string, string][] = [['Máu', `${e.hp}`], ['Giáp', e.armor ? `${Math.round(e.armor * 100)}%` : 'không'], ['Tốc độ', e.speed > 60 ? 'rất nhanh' : e.speed >= 45 ? 'nhanh' : e.speed >= 35 ? 'vừa' : 'chậm'], ['Lọt thì mất', `${e.lives} mạng`], ['Vàng', `${e.gold}`],
      ['Kiểu', [e.flying ? 'bay' : 'đi bộ', e.insulated ? 'Dị Thể, cách điện' : 'robot', e.regen ? `hồi ${e.regen} máu/giây` : '', e.heal ? 'sửa đồng bọn' : ''].filter(Boolean).join(', ')]];
    rows.forEach(([a, b], i) => { left(h, a, x + 8, T + 158 + i * 24, 13, C.muted); left(h, b, x + 110, T + 158 + i * 24, 13, C.armor, 0, true); });
    return;
  }
  const t = DATA.towers[id], f = form && t.forms?.[form];
  left(h, f ? f.name : t.name, x + 8, T + 78, 19, C.gold, 0, true);
  left(h, f ? f.blurb : t.blurb ?? '', x + 8, T + 96, 12.5, C.armor, w - 110);
  const pic = Art.towerIcon(id, 78, f ? 4 : 3, form); pic.position.set(x + w - 52, T + 112); h.box.addChild(pic);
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
