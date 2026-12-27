// Màn mẫu mini-boss: dò máu (`elite.hp`, `elite.legend`) theo đội ngẫu nhiên, rồi so với các bộ tháp cố định.
// npx tsx tools/can-tinh-nhue.ts [số đội] [màn,...] [do: chỉ đo | ghi: dò và ghi vào levelN.json] [cu: đo bản không mini-boss]
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { DATA, makeCtx } from '../src/core/data';
import { play, randomTeam, type Team } from './can-bang';

/** Mốc thắng (%) [Lính Dù, Huyền Thoại], lấy theo tools/can-man.ts (không nạp tệp đó vì nó chạy dò ngay). */
const GOAL: Record<number, [number, number]> = { 12: [56, 26], 14: [66, 32], 18: [62, 28] };
const KITS: Record<string, string[]> = { 'ngẫu nhiên': [], 'Băng+Búa+Tia+Gatling': ['frozen', 'shockwave', 'laserbeam', 'machinegun'], 'Barrack+Tia+Tesla+Gatling': ['barrack', 'laserbeam', 'tesla', 'machinegun'], 'Tia+Laser Gun': ['laserbeam', 'lasergun'], 'Băng+Búa+Tia, 3 ô liền nhau': ['frozen', 'shockwave', 'laserbeam'] };
const me = fileURLToPath(import.meta.url);
function teamOf(level: number, kit: string, i: number): Team {
  const t = randomTeam(level, i + 500), k = KITS[kit]; if (!k.length) return t;
  const s = makeCtx(`level${level}`).slots; t.kit = k; t.forms = Object.fromEntries(k.map(q => [q, 'a']));
  if (kit.includes('3 ô')) { const c = s[i % s.length]; t.slots = {}; s.map((_, n) => n).sort((a, b) => Math.hypot(s[a].x - c.x, s[a].y - c.y) - Math.hypot(s[b].x - c.x, s[b].y - c.y)).slice(0, 3).forEach((n, j) => { t.slots[n] = k[j]; }); }
  else s.forEach((_, n) => { t.slots[n] = k[(n + i) % k.length]; });
  return t;
}
if (process.send) process.on('message', (j: any) => {
  const L = DATA.levels[`level${j.level}`]; if (j.old) delete L.elite; else if (j.hp) { L.elite!.hp = j.hp; L.elite!.legend = j.legend; }
  const last = { p: 0, lost: [0, 0, 0, 0, 0], live: 20 };
  const w = play(j.level, teamOf(j.level, j.kit, j.i), j.diff, 84 + j.i, false, undefined, (w, ctx) => { const k = Math.min(4, Math.floor(Math.max(0, w.wave.started - 1) / ctx.level.waves.length * 5)); last.lost[k] += last.live - w.lives; last.live = w.lives; });
  process.send!({ ...j, win: w.result === 'win', lives: w.lives, lost: last.lost, time: w.time });
});
else {
  const n = +(process.argv[2] ?? 24), levels = (process.argv[3] ?? '12,14,18').split(',').map(Number), write = process.argv[4] === 'ghi', old = process.argv[5] === 'cu', t0 = Date.now();
  const kids = Array.from({ length: Math.min(8, Math.max(2, cpus().length - 4)) }, () => fork(me, [], { execArgv: process.execArgv }));
  const run = async (jobs: any[]) => { const out: any[] = [], q = [...jobs]; await Promise.all(kids.map(c => new Promise<void>(done => { const next = () => { const j = q.shift(); if (j) c.send(j); else { c.removeListener('message', got); done(); } }, got = (m: any) => { out.push(m); next(); }; c.on('message', got); next(); }))); return out; };
  const rate = (r: any[]) => (r.length ? r.filter(o => o.win).length / r.length * 100 : 0), many = (o: object, k = n, from = 0) => Array.from({ length: k }, (_, i) => ({ ...o, i: i + from }));
  if (write) {
    const at = levels.map(level => { const E = DATA.levels[`level${level}`].elite!; return { level, hp: [E.hp! * 0.55, E.hp! * 1.5], legend: [E.legend! * 0.55, E.legend! * 1.5] }; }), mid = (a: number[]) => Math.sqrt(a[0] * a[1]);
    for (const key of ['hp', 'legend'] as const) for (let s = 0; s < 5; s++) {
      const r = await run(at.flatMap(a => many({ level: a.level, kit: 'ngẫu nhiên', diff: key === 'hp' ? 1 : 3, hp: mid(a.hp), legend: mid(a.legend) }, n * 2)));
      for (const a of at) { const v = mid(a[key]); if (rate(r.filter(o => o.level === a.level)) > GOAL[a.level][key === 'hp' ? 0 : 1]) a[key][0] = v; else a[key][1] = v; }
      if (s === 4) for (const a of at) { const v = Math.round(mid(a[key]) * 100) / 100; a[key] = [v, v]; }
    }
    for (const a of at) { const E = DATA.levels[`level${a.level}`].elite!, f = `src/data/levels/level${a.level}.json`; E.hp = a.hp[0]; E.legend = a.legend[0]; writeFileSync(f, readFileSync(f, 'utf8').replace(/("elite": \{\s*)"hp": [\d.]+, "legend": [\d.]+/, `$1"hp": ${E.hp}, "legend": ${E.legend}`)); console.log(`Màn ${a.level}: hp ${E.hp}, legend ${E.legend}`); }
  }
  const val = (l: number) => { const E = DATA.levels[`level${l}`].elite; return E ? { hp: E.hp, legend: E.legend } : {}; };
  const r = await run(levels.flatMap(level => [1, 3].flatMap(diff => Object.keys(KITS).flatMap(kit => many({ level, diff, kit, old, ...val(level) }, n, 1000)))));
  for (const diff of [1, 3]) for (const kit of Object.keys(KITS)) { const a = r.filter(o => o.diff === diff && o.kit === kit), win = a.filter(o => o.win); console.log(`${diff === 1 ? 'Lính Dù    ' : 'Huyền Thoại'} ${kit.padEnd(28)} ${Math.round(rate(a))}% (${levels.map(l => `${l}: ${Math.round(rate(a.filter(o => o.level === l)))}`).join(', ')}) · thắng còn 1–9 mạng ${Math.round(win.filter(o => o.lives < 10).length / Math.max(1, win.length) * 100)}% · đội thắng mất mạng theo 5 phần ${[0, 1, 2, 3, 4].map(k => (win.reduce((x, o) => x + o.lost[k], 0) / Math.max(1, win.length)).toFixed(1)).join(' ')}`); }
  kids.forEach(c => c.kill()); console.log(`${Math.round((Date.now() - t0) / 1000)} giây`);
}
