// Chế độ chơi dựng từ màn có sẵn: Báo Động Đỏ, Một Khẩu Phần (thử thách) và Phòng Tuyến Vô Tận.
// Mỗi chế độ là một bản LevelDef khác; lõi mô phỏng chạy y như màn thường. Số liệu ở src/data/modes.json.

import modes from '../data/modes.json';
import enemies from '../data/enemies.json';
import rules from '../data/rules.json';
import ca from '../data/ca-truc.json';
import type { LevelDef, WaveGroup } from './data';

export type Mode = 'red' | 'ration' | 'endless' | 'ca';
export type Trial = 'red' | 'ration';
export const TRIALS: Trial[] = ['red', 'ration'];
export const MODES = modes;
type E = { hp: number; gold: number; spacing: number };
const foe = (id: string) => (enemies as unknown as Record<string, E>)[id];
type Tune = { hp: number; gold: number; towers?: number };
export const tuneOf = (id: string, mode: Trial): Tune => ({ ...modes[mode].base, ...(modes.levels as unknown as Record<string, Partial<Record<Trial, Partial<Tune>>>>)[id]?.[mode] });

/** Vàng người chơi lẽ ra đã kiếm được trong các đợt bị cắt đi. */
const earned = (L: LevelDef, waves: WaveGroup[][]) => waves.reduce((a, w) => a + L.waveBonus + w.reduce((b, g) => b + g.count * foe(g.enemy).gold, 0), 0);
const span = (w: WaveGroup[]) => Math.max(...w.map(g => (g.delay ?? 0) + g.count * (g.interval ?? foe(g.enemy).spacing)));

export interface CaMod { name: string; text: string; night?: number; count?: number; hp?: number; pace?: number; gold?: number; maxTowers?: number; wind?: { every: number; speed: number; drift: number }; rain?: { every: number; jumps: number; laser: number } }
export interface CaDef { id: string; level: string; mods: string[]; heroes: string[]; towers: string[]; hp: number }
export const CA = ca as Omit<typeof ca, 'mods' | 'list'> & { mods: Record<string, CaMod>; list: CaDef[] };
/** Mã màn của một ca, nằm chung kho với các màn thường nhưng không có trong levelOrder. */
export const caLevel = (id: string) => `level${id}`;

/** Dựng màn của một ca trực: các đợt cuối của màn gốc, hero và tháp do ca chỉ định, rồi áp từng biến động. */
export function caVariant(src: LevelDef, c: CaDef): LevelDef {
  const cut = src.waves.length - CA.waves, M = c.mods.map(k => CA.mods[k]), all = (f: (m: CaMod) => number | undefined) => M.reduce((a, m) => a * (f(m) ?? 1), 1);
  const many = all(m => m.count), quick = all(m => m.pace), night = all(m => m.night), rain = M.find(m => m.rain)?.rain;
  const waves = src.waves.slice(cut).map(w => w.map(g => (g.count > 1 && many !== 1 ? { ...g, count: Math.max(1, Math.round(g.count * many)), interval: (g.interval ?? foe(g.enemy).spacing) / many } : { ...g })));
  const L: LevelDef = {
    // màn đầu game còn khoá cấp tháp, tuyệt chiêu và Phản Ứng: vào ca thì mở hết như nhau
    ...src, id: caLevel(c.id), mode: 'ca', ca: c, waves, lives: CA.lives, towers: c.towers, maxTowerLevel: 4, ults: true, reactions: CA.reactions, joined: undefined, finale: undefined, hpGrowth: CA.growth, legend: undefined, dropFromWave: 1,
    heroes: src.heroes.slice(0, 2).map(({ joinWave: _, ...h }, i) => ({ ...h, id: c.heroes[i] })),
    gold: Math.round((src.gold + earned(src, src.waves.slice(0, cut))) * CA.gold * all(m => m.gold) / 10) * 10, hpMult: (src.hpMult ?? 1) * c.hp * all(m => m.hp),
    stages: src.stages?.map(s => ({ ...s, wave: Math.max(1, s.wave - cut) })),
  };
  if (night !== 1) L.night = { mult: night * (src.night?.mult ?? 1) };
  if (rain) L.rain = rain;
  const wind = M.find(m => m.wind)?.wind, most = M.find(m => m.maxTowers)?.maxTowers; if (wind) L.wind = wind; if (most) L.maxTowers = most;
  if (quick !== 1) {
    // màn có nhịp riêng thì lõi thôi nhân máu theo nhịp chung (rules.pace.hp): phải bù lại, không thì địch yếu đi
    if (!src.pace) L.hpMult! *= rules.pace.hp;
    L.pace = { hero: src.pace?.hero ?? rules.pace.hero, enemy: (src.pace?.enemy ?? rules.pace.enemy) * quick };
  }
  return L;
}
/** Dấu nhận đề: trận lưu dở mà đề đã soạn lại thì không mở tiếp được. */
export const caMark = (c: CaDef) => [c.level, c.mods, c.heroes, c.towers, c.hp].join('|');

// ---- lịch: mỗi ngày một ca, tính theo giờ Việt Nam cho mọi máy ----
const DAY = 86400000;
/** Số thứ tự ngày theo giờ Việt Nam. */
export const caToday = (now = Date.now()) => Math.floor((now + 7 * 3600000) / DAY);
/** Lịch bắt đầu từ một thứ hai và dài chẵn tuần, nên quay vòng thì cuối tuần vẫn là ca hai biến động. */
const START = Date.parse(CA.start + 'T00:00:00Z') / DAY, wrap = (i: number) => ((i % CA.list.length) + CA.list.length) % CA.list.length;
export const caOf = (day: number) => CA.list[wrap(day - START)];
/** Ngày gần nhất (không quá hôm nay) mang ca này: trận để dở qua nửa đêm vẫn tính cho đúng ngày. */
export const caDay = (id: string, today = caToday()) => today - wrap(today - START - CA.list.findIndex(c => c.id === id));
export const caDate = (day: number) => { const d = new Date(day * DAY); return { dow: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getUTCDay()], d: d.getUTCDate(), m: d.getUTCMonth() + 1 }; };

/** Điểm một ca: đợt đã dọn, mạng còn lại khi giữ được, và số giây gọi đợt sớm. */
export function caScore(won: boolean, started: number, lives: number, early: number) {
  const S = CA.score, held = won ? CA.waves : Math.max(0, started - 1);
  return { held, total: held * S.wave + (won ? lives * S.life : 0) + Math.floor(early) * S.early, medal: won ? (lives >= CA.lives ? 3 : 2) : held >= CA.medal.bronze ? 1 : 0 };
}

export function variant(L: LevelDef, mode?: Mode): LevelDef {
  if (!mode || mode === 'ca') return L; // màn của ca đã dựng sẵn
  // người vào giữa trận thì nay có mặt từ đầu; đội chỉ hai hero như mọi màn khác
  const heroes = L.heroes.slice(0, 2).map(({ joinWave: _, ...h }) => h), common = { ...L, heroes, mode, finale: undefined, hpGrowth: undefined, dropFromWave: 1 };
  if (mode === 'endless') {
    const E = modes.endless;
    return { ...common, lives: E.lives, gold: E.gold, waveBonus: E.waveBonus, hpGrowth: E.growth, hpMult: (E.hp as Record<string, number>)[L.id] ?? L.hpMult, stages: L.stages?.map((s, i) => ({ ...s, wave: E.stages[i] })), waves: Array.from({ length: E.waves }, (_, i) => endlessWave(L, i + 1)) };
  }
  const T = tuneOf(L.id, mode);
  if (mode === 'red') {
    const n = modes.red.waves, cut = L.waves.length - n;
    return { ...common, lives: 1, gold: Math.round((L.gold + earned(L, L.waves.slice(0, cut))) * T.gold / 10) * 10, hpMult: T.hp, stages: L.stages?.map(s => ({ ...s, wave: Math.max(1, s.wave - cut) })), waves: L.waves.slice(cut) };
  }
  // cả trận dồn thành một đợt: đợt sau nối vào khi đợt trước chưa đi hết
  const from = Math.floor(L.waves.length * modes.ration.skip), one: WaveGroup[] = []; let t = 0;
  for (const w of L.waves.slice(from)) { for (const g of w) one.push({ ...g, delay: (g.delay ?? 0) + t }); t += Math.max(modes.ration.minGap, span(w) * modes.ration.overlap); }
  return { ...common, lives: 1, gold: Math.round((L.gold + earned(L, L.waves.slice(0, from))) * T.gold / 10) * 10, hpMult: T.hp, maxTowers: T.towers, stages: L.stages?.map(s => ({ ...s, wave: 1 })), waves: [one] };
}

/** Đợt thứ n của Vô Tận: kho địch rộng dần theo n, mỗi đợt một chủ đề, cứ mười đợt có boss. Cùng bản đồ thì luôn ra cùng đợt. */
function endlessWave(L: LevelDef, n: number): WaveGroup[] {
  const E = modes.endless; let s = (n * 7919 + (L.chapter ?? 1) * 104729) >>> 0;
  const rnd = () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
  const open = L.paths.map((_, i) => i).filter(i => !L.stages?.some((q, k) => q.path === i && E.stages[k] > n)), any = !!(L.crane || L.shift);
  const lane = (i: number) => (any ? {} : { path: open[i % open.length] }), themes = E.themes.filter(t => t.from <= n), theme = themes[Math.floor(rnd() * themes.length)];
  const boss = n % E.bossEvery === 0 ? E.bosses[(n / E.bossEvery - 1) % E.bosses.length] : '';
  let left = (E.budget + E.budgetStep * n) * (boss ? 0.6 : 1), at = 0; const out: WaveGroup[] = [], first = Math.floor(rnd() * open.length);
  const pool = theme.enemies.filter(e => foe(e).hp <= (E.budget + E.budgetStep * n) * 0.45), parts = Math.min(5, 2 + Math.floor(n / 6));
  if (boss) { out.push({ enemy: boss, count: 1, ...lane(0) }); at = 4; }
  for (let i = 0; i < parts; i++) {
    const enemy = pool[Math.floor(rnd() * pool.length)], hp = foe(enemy).hp, count = Math.max(1, Math.min(18, Math.round(left / (parts - i) / hp))), interval = Math.max(0.35, foe(enemy).spacing * E.tight);
    out.push({ enemy, count, delay: Math.round(at * 10) / 10, interval, ...lane(first + i) }); left -= count * hp; at += Math.min(9, count * interval * 0.6 + 1);
  }
  return out;
}
