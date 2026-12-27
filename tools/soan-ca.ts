// Soạn lịch ca trực: bốc màn, biến động, hero, tháp theo luật; máy chơi dò máu địch để khoảng một nửa số lượt giữ được, rồi đo lại bằng lượt mới. Ca nào lệch thì bốc lại.
// npx tsx tools/soan-ca.ts          soạn cả lịch (khoảng nửa giờ, dừng giữa chừng thì chạy lại sẽ làm tiếp), ghi vào src/data/ca-truc.json
// npx tsx tools/soan-ca.ts lai      giữ nguyên đề, chỉ dò lại máu địch: chạy sau khi đổi số của tháp, địch, hero (ca nào lệch hẳn mới bốc lại)
// Biến NHAN=3 để chỉ dùng 3 nhân khi máy đang bận.
// npx tsx tools/soan-ca.ts do [số lượt] [ca,...]   chỉ đo lịch đang có
// npx tsx tools/soan-ca.ts bien-dong               đo từng biến động làm trận khó hay dễ đi bao nhiêu
import { fork } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA, makeCtx } from '../src/core/data';
import { fixedBuild } from '../src/core/growth';
import { CA, type CaDef, caLevel, caScore, caVariant } from '../src/core/modes';
import { play, Team } from './can-bang';

const me = fileURLToPath(import.meta.url), WEEKS = 26, SIZE = WEEKS * 7;
const rng = (seed: number) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export function caTeam(c: CaDef, seed: number): Team {
  const rnd = rng(seed * 7919 + 104729), slots: Record<number, string> = {}, forms: Record<string, string> = {};
  makeCtx(caLevel(c.id)).slots.forEach((_, i) => { slots[i] = c.towers[Math.floor(rnd() * c.towers.length)]; });
  for (const k of c.towers) forms[k] = rnd() < 0.5 ? 'a' : 'b';
  return { kit: c.towers, slots, forms, heroes: c.heroes, builds: Object.fromEntries(c.heroes.map(h => [h, fixedBuild([0, 0, 0])])) };
}
export function playCa(c: CaDef, i: number) { return play(c.id, caTeam(c, i), 1, 84 + i, false, 'ca'); }

type Row = { win: number; medal: number; time: number };
const once = (c: CaDef, hp: number, i: number): Row => {
  const d = { ...c, hp }; DATA.levels[caLevel(c.id)] = caVariant(DATA.levels[c.level], d); const w = playCa(d, i), won = w.result === 'win';
  return { win: +won, medal: caScore(won, w.wave.started, w.lives, 0).medal, time: w.time };
};
export interface Seen { n: number; win: number; bronze: number; gold: number; min: number }
const sum = (r: Row[]): Seen => { const p = (f: (o: Row) => boolean) => Math.round(r.filter(f).length / r.length * 100); return { n: r.length, win: p(o => !!o.win), bronze: p(o => o.medal >= 1), gold: p(o => o.medal === 3), min: Math.round(r.reduce((a, o) => a + o.time, 0) / r.length / 6) / 10 }; };
/** Mức máu mà một nửa số lượt giữ được, khớp đường logistic vào các lượt đã chơi. */
function half(pts: [number, number][]) {
  let best = 1, top = -Infinity;
  for (const a of [3, 5, 8, 12]) for (let m = Math.log(0.3); m < Math.log(8); m += 0.02) { let l = 0; for (const [x, y] of pts) { const p = Math.min(0.98, Math.max(0.02, 1 / (1 + Math.exp(a * (x - m))))); l += Math.log(y ? p : 1 - p); } if (l > top) { top = l; best = m; } }
  return Math.exp(best);
}
const good = (s: Seen) => s.win >= 35 && s.win <= 65 && s.bronze >= 60 && s.gold <= 45;
function tune(c: CaDef): { hp: number; seen: Seen; ok: boolean } {
  const pts: [number, number][] = [], go = (hp: number, i: number) => { const r = once(c, hp, i); pts.push([Math.log(hp), r.win]); return r; };
  for (let i = 0; i < 18; i++) go(0.4 * Math.pow(6, i / 17), 500 + i);
  const m = half(pts); for (let i = 0; i < 28; i++) go(m * Math.pow(1.7, i / 27 - 0.5), 600 + i);
  let hp = 1, seen: Seen = sum([{ win: 0, medal: 0, time: 0 }]);
  for (let k = 0; k < 2; k++) { hp = Math.round(half(pts) * 100) / 100; seen = sum(Array.from({ length: 40 }, (_, i) => go(hp, 1000 + k * 100 + i))); if (good(seen)) return { hp, seen, ok: true }; if (seen.win >= 35 && seen.win <= 65) break; }
  return { hp, seen, ok: false };
}

// ---- luật bốc đề ----
const HERO = Object.keys(DATA.heroes), TOWER = Object.keys(DATA.towers), LEVELS = DATA.levelOrder.filter(id => !DATA.levels[id].boss && (DATA.levels[id].chapter ?? 1) > 1); // màn 1–3 cân cho tháp cấp 2: vào ca phải nhân máu gần 7 lần
const flyers = (id: string) => { let f = 0, n = 0; for (const g of DATA.levels[id].waves.slice(-CA.waves).flat()) { n += g.count; if (DATA.enemies[g.enemy].flying) f += g.count; } return f / n; };
/** Biến động nào hợp màn nào: không chồng lên cơ chế màn đã có, gió cần nhiều địch bay, gió và mưa cần tấm ảnh của vùng 2 trở đi. */
export const fitsLevel = (k: string, id: string) => { const L = DATA.levels[id], late = (L.chapter ?? 1) > 1; return k === 'dem' ? !L.night : k === 'gio' ? late && !L.wind && flyers(id) >= 0.3 : k === 'mua' ? late && !L.rain : true; };
const CLASH = [['dong', 'trau'], ['itthap', 'khanvang'], ['gio', 'mua']], clash = (a: string, b: string) => CLASH.some(p => p.includes(a) && p.includes(b));
/** Lần bốc thứ `turn` cho ngày thứ `i`, xét theo các ngày sát bên. */
function draw(i: number, turn: number, list: (CaDef | undefined)[], use: Record<string, number>): CaDef {
  const rnd = rng(84000 + i * 101 + turn * 7), near = (k: number) => [...Array(k)].flatMap((_, d) => [list[(i - d - 1 + SIZE) % SIZE], list[(i + d + 1) % SIZE]]).filter(Boolean) as CaDef[];
  // món nào ít được dùng thì được ưu tiên, để cả lịch chia đều
  const pick = (a: string[], n: number, ok: (q: string, got: string[]) => boolean = () => true) => { const o: string[] = []; for (const q of a.map(q => ({ q, k: (use[q] ?? 0) + rnd() * 3 })).sort((x, y) => x.k - y.k)) if (o.length < n && ok(q.q, o)) o.push(q.q); return o; };
  const nMods = i % 7 >= 5 ? 2 : 1, busy = near(5).map(c => c.level), last = near(1);
  for (;;) {
    const level = pick(LEVELS, 1, q => !busy.includes(q))[0], heroes = pick(HERO, 2, q => !last.some(c => c.heroes.includes(q)));
    const mods = pick(Object.keys(CA.mods), nMods, (q, got) => fitsLevel(q, level) && !last.some(c => c.mods.includes(q)) && !got.some(g => clash(g, q)));
    const towers = pick(TOWER, 5), need = mods.includes('mua') && !towers.some(t => t === 'tesla' || t.startsWith('laser')), stuck = DATA.levels[level].alley && heroes.every(h => DATA.heroes[h].flies);
    if (mods.length === nMods && heroes.length === 2 && !need && !stuck) return { id: `ca${i + 1}`, level, mods, heroes, towers: TOWER.filter(t => towers.includes(t)), hp: 1 };
  }
}
const pool = <J, R>(jobs: J[], each: (r: R) => void) => { // mỗi tiến trình một ca; `each` có thể thêm việc vào `jobs`
  const n = Math.max(2, +(process.env.NHAN ?? cpus().length - 3)); return Promise.all(Array.from({ length: n }, () => new Promise<void>(done => { const c = fork(me, [], { execArgv: process.execArgv }), next = () => { const j = jobs.shift(); if (j) c.send(j as any); else { c.kill(); done(); } }; c.on('message', m => { each(m as R); next(); }); next(); })));
};

if (process.argv[1] && fileURLToPath(new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`)) === me) {
  if (process.send) process.on('message', (j: any) => {
    if (j.tune) process.send!({ ...j, ...tune(j.c) });
    else process.send!({ ...j, rows: Array.from({ length: j.n }, (_, i) => once(j.c, j.c.hp, j.from + i)) });
  });
  else if (process.argv[2] === 'do' || process.argv[2] === 'bien-dong') {
    const t0 = Date.now(), diff = process.argv[2] === 'bien-dong', n = +(process.argv[3] ?? 20), ids = process.argv[4]?.split(','), got: Record<string, Row[]> = {}, jobs: any[] = [];
    if (diff) for (const k of Object.keys(CA.mods)) { const L = CA.list.filter(c => c.mods.length === 1 && c.mods[0] === k).slice(0, 5); for (const c of L) for (const on of [1, 0]) for (const from of [3000, 3007]) jobs.push({ key: `${k}.${on}`, c: on ? c : { ...c, mods: [] }, n: 7, from }); }
    else for (const c of CA.list) if (!ids || ids.includes(c.id)) jobs.push({ key: c.id, c, n, from: 2000 });
    await pool<any, any>(jobs, r => { (got[r.key] ??= []).push(...r.rows); });
    if (diff) for (const k of Object.keys(CA.mods)) { const a = sum(got[k + '.1'] ?? []), b = sum(got[k + '.0'] ?? []); console.log(`${CA.mods[k].name.padEnd(12)} có ${a.win}%, bỏ đi ${b.win}%, lệch ${a.win - b.win} (${a.n} lượt mỗi bên)`); }
    else { const s = CA.list.filter(c => got[c.id]).map(c => ({ id: c.id, ...sum(got[c.id]) })), all = sum(Object.values(got).flat()); console.log(`${s.length} ca × ${n} lượt: giữ được ${all.win}%, Đồng trở lên ${all.bronze}%, Vàng ${all.gold}%, trung bình ${all.min} phút`); for (const [a, b] of [[0, 20], [20, 35], [35, 65], [65, 80], [80, 101]]) console.log(`  ${a}–${Math.min(100, b)}%: ${s.filter(q => q.win >= a && q.win < b).length} ca`); console.log('  xa nhất: ' + [...s].sort((a, b) => Math.abs(b.win - 50) - Math.abs(a.win - 50)).slice(0, 8).map(q => `${q.id} ${q.win}%`).join(', ')); }
    console.log(`${Math.round((Date.now() - t0) / 1000)} giây`);
  } else {
    const again = process.argv[2] === 'lai', t0 = Date.now(), tmp = join(tmpdir(), 'colony-soan-ca.json'), f = fileURLToPath(new URL('../src/data/ca-truc.json', import.meta.url));
    const key = JSON.stringify([CA.mods, CA.growth, CA.gold, DATA.enemies, DATA.towers, DATA.heroes, DATA.rules, LEVELS.map(id => DATA.levels[id])]).split('').reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7), old = existsSync(tmp) ? JSON.parse(readFileSync(tmp, 'utf8')) : null;
    const list: (CaDef | undefined)[] = Array(SIZE).fill(undefined), seen: Record<string, Seen> = old?.key === key ? old.seen : {}, use: Record<string, number> = {}, turn: Record<number, number> = {};
    const count = (c: CaDef, by: number) => { for (const q of [c.level, ...c.mods, ...c.heroes, ...c.towers]) use[q] = (use[q] ?? 0) + by; };
    if (old?.key === key) old.list.forEach((c: CaDef | null, i: number) => { if (c) { list[i] = c; count(c, 1); } });
    const jobs: any[] = [], put = (i: number) => { const c = again && !turn[i] && CA.list.length === SIZE ? { ...CA.list[i] } : draw(i, turn[i] ?? 0, list, use); list[i] = c; count(c, 1); jobs.push({ tune: 1, i, c }); };
    for (let i = 0; i < SIZE; i++) if (!list[i]) put(i);
    let done = SIZE - jobs.length, redo = 0; console.log(`Còn ${jobs.length}/${SIZE} ca phải dò`);
    await pool<any, any>(jobs, r => {
      if (r.ok) { list[r.i]!.hp = r.hp; seen[r.c.id] = r.seen; done++; }
      else { redo++; turn[r.i] = (turn[r.i] ?? 0) + 1; count(list[r.i]!, -1); list[r.i] = undefined; if (turn[r.i] > 12) throw new Error(`Ngày ${r.i + 1}: bốc 12 lần chưa được`); put(r.i); console.log(`bỏ ${r.c.id} ${r.c.level} ${r.c.mods}: giữ ${r.seen.win}%, Đồng ${r.seen.bronze}%, Vàng ${r.seen.gold}%`); }
      writeFileSync(tmp, JSON.stringify({ key, seen, list: list.map(c => (c && seen[c.id] ? c : null)) }));
      if (r.ok && done % 20 === 0) console.log(`${done}/${SIZE} · ${Math.round((Date.now() - t0) / 1000)} giây`);
    });
    const s = readFileSync(f, 'utf8'), a = s.indexOf('  "list": ['), body = list.map(c => `    ${JSON.stringify(c)}`).join(',\n'), o = `${s.slice(0, a)}  "list": [\n${body}\n  ]\n}\n`; JSON.parse(o); writeFileSync(f, o); rmSync(tmp);
    const v = Object.values(seen); console.log(`Xong ${SIZE} ca, bốc lại ${redo} lần, ${Math.round((Date.now() - t0) / 1000)} giây. Giữ được ${Math.min(...v.map(q => q.win))}–${Math.max(...v.map(q => q.win))}%, dài ${Math.min(...v.map(q => q.min))}–${Math.max(...v.map(q => q.min))} phút`); console.log(JSON.stringify(use));
  }
}
