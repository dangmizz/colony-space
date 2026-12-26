// Đo sức hero: cùng những đội ấy, không đồ so với mặc đủ bốn món cam, kèm phần sát thương hero gánh.
// npx tsx tools/do-hero.ts [số đội] [các màn] [độ khó 0–3]
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { DATA } from '../src/core/data';
import { fits, GROWTH, SLOTS } from '../src/core/growth';
import { tally } from '../src/core/sim';
import { buildsAt, play, randomTeam } from './can-bang';

const KINDS = ['cấp 1', 'thường', 'cam'] as const;
if (process.send) process.on('message', (j: any) => {
  if (!j) process.exit(0);
  const t = randomTeam(j.level, j.i), b = buildsAt(j.level, t), used = new Set<string>();
  if (j.kind === 0) for (const q of Object.values(b)) q.lv = 1;
  // mỗi người một bộ, chỉ dùng món đã có thể rơi ở màn đó trở về trước
  if (j.kind === 2) for (const id of t.heroes) for (const s of SLOTS) { const pool = Object.keys(GROWTH.gear).filter(k => !used.has(k) && GROWTH.gear[k].slot === s && fits(GROWTH.gear[k], DATA.heroes[id])); const m = pool[(j.i * 7 + s.length) % pool.length]; if (m) { used.add(m); b[id].gear.push({ m, r: 3 }); } }
  tally.hero = tally.all = 0; const w = play(j.level, { ...t, builds: b }, j.diff, 84 + j.i);
  process.send!({ ...j, win: w.result === 'win', share: tally.hero / tally.all });
});
else {
  const n = +(process.argv[2] ?? 40), levels = (process.argv[3] ?? '8,12,16,20').split(',').map(Number), diff = +(process.argv[4] ?? 3), out: any[] = [];
  const jobs = levels.flatMap(level => KINDS.flatMap((_, kind) => Array.from({ length: n }, (_, i) => ({ level, kind, i, diff }))));
  await Promise.all(Array.from({ length: Math.max(2, cpus().length - 3) }, () => new Promise<void>(done => {
    const c = fork(fileURLToPath(import.meta.url), [], { execArgv: process.execArgv }), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); done(); } };
    c.on('message', m => { out.push(m); next(); }); next();
  })));
  const line = (r: any[]) => KINDS.map((k, i) => { const q = r.filter(o => o.kind === i); return `${k} ${Math.round(q.filter(o => o.win).length / q.length * 100)}% (hero gánh ${Math.round(q.reduce((a, o) => a + o.share, 0) / q.length * 100)}%, cao nhất ${Math.round(Math.max(...q.map(o => o.share)) * 100)}%)`; }).join(' · ');
  for (const l of levels) console.log(`Màn ${l}: ${line(out.filter(o => o.level === l))}`);
  console.log(`Tất cả: ${line(out)}`);
}
