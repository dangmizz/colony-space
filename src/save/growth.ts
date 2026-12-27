// Cấp hero và kho đồ trong bản lưu: cộng EXP, rơi đồ, mặc, nâng bậc. Luật và số liệu ở src/core/growth.ts.

import { DATA, Mods, modsFrom } from '../core/data';
import { Build, fits, fixedBuild, GearDef, GROWTH, levelOf, TOP } from '../core/growth';
import type { Meta } from './save';

/** Một món trong kho chung; `by`: hero đang mặc, trống là đang cất. Mỗi mẫu chỉ giữ một món, bậc cao nhất từng có. */
export interface Item { m: string; r: number; by: string }
export interface Drop { m: string; r: number; /** Món mới, lên bậc món đang có, hay rã thành linh kiện. */ out: 'new' | 'up' | 'parts'; parts: number }

/** Dấu trong `seen`: có món mới hoặc bậc kỹ năng mới mà chưa mở trang Hero xem. */
export const FRESH = 'hero.moi';
/** Đầu của dấu trong `seen` cho từng món vừa nhặt hoặc vừa lên bậc mà chưa xem. */
export const NEW_GEAR = 'do.moi.';
const G = GROWTH, cap = G.exp[TOP - 1];
export const heroLevel = (m: Meta, id: string) => levelOf(m.exp[id] ?? joinExp(m));
/** Người mới vào đội bắt đầu thua cấp trung bình của đội một cấp. */
function joinExp(m: Meta) { const all = Object.values(m.exp); return all.length ? G.exp[Math.max(0, Math.floor(all.reduce((a, e) => a + levelOf(e), 0) / all.length) - 2)] : 0; }
const comers = (id: string) => [...DATA.levels[id].heroes.map(h => h.id), ...(DATA.levels[id].joined ?? [])];

/** Cộng EXP sau một trận: người ra trận nhận đủ, người dự bị nhận một nửa, người vừa vào đội theo cấp của đội. */
export function grant(m: Meta, amount: number, fielded: string[], joined: string[] = []) {
  const add = (id: string, n: number) => { m.exp[id] = Math.min(cap, (m.exp[id] ?? joinExp(m)) + n); };
  for (const id of Object.keys(m.exp)) if (!fielded.includes(id)) add(id, Math.floor(amount * G.gain.bench));
  for (const id of fielded) add(id, amount);
  for (const id of joined) if (m.exp[id] === undefined) add(id, 0);
}
export const winExp = (levelId: string, first: boolean) => (first ? G.gain.first + (DATA.levels[levelId].boss ? G.gain.boss : 0) : G.gain.again);
export const joinedBy = comers;

/** Bù cho các màn đã thắng mà chưa có EXP và đồ (bản lưu cũ, hoặc mở thẳng tới một màn). Cả đội nhận đủ, mỗi boss một món. */
export function catchUp(m: Meta, ids: string[]) {
  for (const id of ids) {
    const team = [...new Set([...Object.keys(m.exp), ...(DATA.levels[id].heroes.map(h => h.id))])];
    grant(m, winExp(id, true) + G.gain.again * Math.min(20, Math.max(0, (m.levels[id]?.wins ?? 1) - 1)), team, comers(id));
    if (DATA.levels[id].boss) { if (!m.seen.includes(FRESH)) m.seen.push(FRESH); let s = DATA.levelOrder.indexOf(id) * 7919 + (m.plays + 1) * 104729; roll(m, id, 1, true, () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }); }
  }
}

/** Boss của màn này rơi ba mẫu nào. */
export const gearOf = (levelId: string) => { const n = DATA.levelOrder.indexOf(levelId) + 1; return Object.keys(G.gear).filter(k => G.gear[k].level === n); };
/** Rơi một món rồi cất vào kho ngay. Hạ boss lần đầu ít nhất xanh dương (màn chót ít nhất tím); lâu không gặp tím, cam thì chắc chắn có. */
export function roll(m: Meta, levelId: string, diff: number, first: boolean, rnd: () => number): Drop | null {
  const pool = gearOf(levelId); if (!pool.length) return null;
  let x = rnd() * 100, r = 0; const rate = G.drop.rate[diff] ?? G.drop.rate[1];
  while (r < 3 && x >= rate[r]) x -= rate[r++];
  if (first) r = Math.max(r, levelId === DATA.levelOrder[DATA.levelOrder.length - 1] ? 2 : 1);
  if (m.luck[0] + 1 >= G.drop.purpleIn) r = Math.max(r, 2);
  if (m.luck[1] + 1 >= G.drop.orangeIn) r = 3;
  m.luck = [r >= 2 ? 0 : m.luck[0] + 1, r === 3 ? 0 : m.luck[1] + 1];
  const id = pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))], have = m.gear.find(q => q.m === id);
  if (!have) { m.gear.push({ m: id, r, by: '' }); return { m: id, r, out: 'new', parts: 0 }; }
  const up = r > have.r, parts = G.rarity[up ? have.r : r].parts;
  if (up) have.r = r;
  m.parts += parts; return { m: id, r, out: up ? 'up' : 'parts', parts };
}

export const gearDef = (q: { m: string }): GearDef => G.gear[q.m];
export const wornBy = (m: Meta, hero: string) => m.gear.filter(q => q.by === hero);
export const inSlot = (m: Meta, hero: string, slot: string) => m.gear.find(q => q.by === hero && gearDef(q).slot === slot);
/** Mặc cho hero này; món đang ở ô đó về kho, ai đang mặc món này thì cởi ra. Mặc lại món đang mặc là cởi. */
export function wear(m: Meta, hero: string, q: Item): boolean {
  if (!fits(gearDef(q), DATA.heroes[hero])) return false;
  if (q.by === hero) { q.by = ''; return true; }
  const old = inSlot(m, hero, gearDef(q).slot); if (old) old.by = '';
  q.by = hero; return true;
}
export const upCost = (q: Item) => G.rarity[q.r + 1]?.cost ?? 0;
export function upgradeItem(m: Meta, q: Item): boolean { const c = upCost(q); if (!c || m.parts < c) return false; m.parts -= c; q.r++; return true; }

/** Đã hạ boss giữ mẫu này chưa: hạ rồi thì chế được món còn thiếu. */
export const canCraft = (m: Meta, id: string) => !!G.gear[id] && !m.gear.some(q => q.m === id) && !!m.levels[DATA.levelOrder[G.gear[id].level - 1]]?.wins;
/** Chế một món còn thiếu bằng linh kiện, cho người rơi hoài không trúng mẫu cần. */
export function craft(m: Meta, id: string): boolean { if (!canCraft(m, id) || m.parts < G.craft.cost) return false; m.parts -= G.craft.cost; m.gear.push({ m: id, r: G.craft.r, by: '' }); return true; }

// ---- chơi lại màn thường

/** Mẫu đồ riêng của một màn thường: ba màn thường trong vùng giữ ba mẫu của boss vùng đó. */
export function pieceOf(levelId: string) {
  const i = DATA.levelOrder.indexOf(levelId); if (i < 0 || DATA.levels[levelId].boss) return null;
  const b = DATA.levelOrder.findIndex((id, j) => j > i && DATA.levels[id].boss), at = DATA.levelOrder.slice(0, i).reverse().findIndex(id => DATA.levels[id].boss), m = gearOf(DATA.levelOrder[b])[at < 0 ? i : at];
  return m ? { m, boss: DATA.levelOrder[b] } : null;
}
export interface Spoils { parts: number; cores: number; /** Tiến độ món riêng của màn. */ piece?: { m: string; n: number } }
/** Lần đầu thắng ở độ khó cao hơn trước: thưởng cộng dồn mọi mức vừa vượt. */
export const stepBonus = (diff: number, was: number) => { let cores = 0, parts = 0; for (let d = Math.max(0, was) + 1; d <= diff; d++) { cores += G.farm.stepCores[d]; parts += G.farm.stepParts[d]; } return { cores, parts }; };
/** Thưởng khi thắng trận thường, ngoài sao, EXP và đồ boss. Món riêng tính từ lúc đã hạ boss vùng; đủ số lần thì vào kho ngay. `was`: độ khó cao nhất từng thắng trước trận này. */
export function spoils(m: Meta, levelId: string, diff: number, was: number): { got: Spoils; drop: Drop | null } {
  const got: Spoils = stepBonus(diff, was), p = pieceOf(levelId); let drop: Drop | null = null;
  if (p) {
    got.parts += G.farm.parts[diff] ?? 0;
    if (m.levels[p.boss]?.wins && !m.gear.some(q => q.m === p.m)) {
      const n = (m.farm[levelId] ?? 0) + 1; got.piece = { m: p.m, n };
      if (n >= G.farm.wins) { delete m.farm[levelId]; m.gear.push({ m: p.m, r: 0, by: '' }); drop = { m: p.m, r: 0, out: 'new', parts: 0 }; } else m.farm[levelId] = n;
    }
  }
  m.parts += got.parts; m.cores += got.cores; return { got, drop };
}

// ---- cấp tuyệt chiêu và Thả Dù

export const DROP = 'drop';
export const ultLevel = (m: Meta, id: string) => m.ult[id] ?? 1;
/** Giá lên cấp kế, 0 là đã cao nhất. */
export const ultCost = (m: Meta, id: string) => G.ult.cost[ultLevel(m, id) - 1] ?? 0;
export function upUlt(m: Meta, id: string): boolean { const c = ultCost(m, id); if (!c || m.cores < c) return false; m.cores -= c; m.ult[id] = ultLevel(m, id) + 1; return true; }
/** Trả về cấp 1, hoàn đủ Lõi đã bỏ vào. */
export function backUlt(m: Meta, id: string): number { const n = G.ult.cost.slice(0, ultLevel(m, id) - 1).reduce((a, b) => a + b, 0); m.cores += n; delete m.ult[id]; return n; }
/** Nâng cấp ngoài trận cộng cấp Thả Dù. Thử thách và Vô Tận: Thả Dù cấp 1. */
export function modsFor(m: Meta, fixed: boolean): Mods {
  const o = modsFrom(m.upgrades), i = ultLevel(m, DROP) - 1, D = G.ult.drop;
  if (!fixed && i > 0) { o.dropHp += D.hp[i] / D.hp[0] - 1; o.dropDps += D.dps[i] / D.dps[0] - 1; }
  return o;
}

/** Cấp, nhánh và đồ của cả đội lúc vào trận. Thử thách và Vô Tận: ai cũng cấp cao nhất, không đồ. */
export function buildsFor(m: Meta, fixed: boolean): Record<string, Build> {
  return Object.fromEntries(Object.keys(DATA.heroes).map(id => { const pick = m.pick[id] ?? [0, 0, 0]; return [id, fixed ? fixedBuild(pick) : { lv: heroLevel(m, id), pick, gear: wornBy(m, id).map(q => ({ m: q.m, r: q.r })), ult: ultLevel(m, id) }]; }));
}

/** Đọc phần cấp và đồ từ bản lưu, bỏ thứ hỏng. */
export function readGrowth(cur: any): Pick<Meta, 'exp' | 'pick' | 'gear' | 'parts' | 'luck' | 'ult' | 'farm'> {
  const int = (x: unknown, top: number) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.min(top, Math.floor(x))) : 0), exp: Record<string, number> = {}, pick: Record<string, number[]> = {}, gear: Item[] = [];
  for (const id of Object.keys(DATA.heroes)) {
    if (typeof cur.exp?.[id] === 'number') exp[id] = int(cur.exp[id], cap);
    if (Array.isArray(cur.pick?.[id])) pick[id] = G.pickAt.map((_, i) => (cur.pick[id][i] ? 1 : 0));
  }
  if (Array.isArray(cur.gear)) for (const q of cur.gear) {
    const d = G.gear[q?.m]; if (!d || gear.some(o => o.m === q.m)) continue;
    const by = DATA.heroes[q.by] && fits(d, DATA.heroes[q.by]) && !gear.some(o => o.by === q.by && gearDef(o).slot === d.slot) ? q.by : '';
    gear.push({ m: q.m, r: int(q.r, 3), by });
  }
  const ult: Record<string, number> = {}, farm: Record<string, number> = {};
  for (const id of [...Object.keys(G.ult.hero), DROP]) { const n = int(cur.ult?.[id], G.ult.cost.length + 1); if (n > 1) ult[id] = n; }
  for (const id of DATA.levelOrder) { const n = int(cur.farm?.[id], G.farm.wins - 1); if (n && !DATA.levels[id].boss) farm[id] = n; }
  return { ult, farm, exp, pick, gear, parts: int(cur.parts, 9999), luck: [int(cur.luck?.[0], 99), int(cur.luck?.[1], 99)] };
}
