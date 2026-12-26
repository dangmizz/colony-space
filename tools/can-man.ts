// Dò máu địch từng màn cho tỉ lệ thắng của đội ngẫu nhiên khớp mốc: `hpMult` theo Lính Dù, `legend` theo Huyền Thoại. Ghi thẳng vào levelN.json.
// npx tsx tools/can-man.ts [số đội] [màn,...] [chỉ đo: do]
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { DATA } from '../src/core/data';
import { play, randomTeam } from './can-bang';

/** Mốc thắng (%) [Lính Dù, Huyền Thoại]. Màn 1–4 giữ Lính Dù như cũ. Trong một vùng thì khó dần, qua vùng mới thì nhẹ lại. */
export const GOAL: Record<number, [number, number]> = { 1: [0, 80], 2: [0, 70], 3: [0, 65], 4: [0, 55], 5: [92, 55], 6: [80, 42], 7: [74, 38], 8: [62, 28], 9: [78, 42], 10: [70, 36], 11: [66, 33], 12: [56, 26], 13: [74, 38], 14: [66, 32], 15: [60, 28], 16: [52, 24], 17: [68, 34], 18: [62, 28], 19: [54, 24], 20: [48, 20] };
const me = fileURLToPath(import.meta.url), r2 = (x: number) => Math.round(x * 100) / 100;
if (process.send) {
  process.on('message', (j: any) => {
    const L = DATA.levels[`level${j.level}`], rate = (diff: number, n: number, from = 0) => { let w = 0; for (let i = 0; i < n; i++) w += +(play(j.level, randomTeam(j.level, i + from), diff, 84 + i).result === 'win'); return w / n * 100; };
    const find = (key: 'hpMult' | 'legend', diff: number, goal: number) => {
      let lo = (L[key] ?? 1) * 0.55, hi = (L[key] ?? 1) * 1.9; // nhị phân theo tỉ lệ
      for (let k = 0; k < 5; k++) { const mid = Math.sqrt(lo * hi); L[key] = mid; if (rate(diff, j.n) > goal) lo = mid; else hi = mid; }
      L[key] = r2(Math.sqrt(lo * hi));
    };
    if (!j.only) { if (GOAL[j.level][0]) find('hpMult', 1, GOAL[j.level][0]); find('legend', 3, GOAL[j.level][1]); }
    process.send!({ level: j.level, hpMult: L.hpMult, legend: L.legend, ld: rate(1, j.n, j.only ? 2000 : 1000), ht: rate(3, j.n, j.only ? 2000 : 1000) });
  });
} else {
  const n = +(process.argv[2] ?? 20), only = process.argv[4] === 'do', jobs = (process.argv[3] || Object.keys(GOAL).join()).split(',').map(level => ({ level: +level, n, only })).sort((a, b) => b.level - a.level), out: any[] = [], t0 = Date.now();
  await Promise.all(Array.from({ length: Math.max(2, cpus().length - 3) }, () => new Promise<void>(done => { const c = fork(me, [], { execArgv: process.execArgv }), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); done(); } }; c.on('message', m => { out.push(m); next(); }); next(); })));
  for (const o of out.sort((a, b) => a.level - b.level)) {
    console.log(`Màn ${o.level}: máu ×${o.hpMult ?? 1}, Huyền Thoại ×${o.legend ?? 1} · đội mới: Lính Dù ${Math.round(o.ld)}% (mốc ${GOAL[o.level][0] || '-'}), Huyền Thoại ${Math.round(o.ht)}% (mốc ${GOAL[o.level][1]})`);
    if (only) continue;
    const f = `src/data/levels/level${o.level}.json`; let s = readFileSync(f, 'utf8');
    for (const k of ['hpMult', 'legend'] as const) if (o[k]) { const re = new RegExp(`"${k}": [\\d.]+`); s = re.test(s) ? s.replace(re, `"${k}": ${o[k]}`) : s.replace(/^(\s*)"dropFromWave"/m, `$1"${k}": ${o[k]},\n$1"dropFromWave"`); }
    JSON.parse(s); writeFileSync(f, s);
  }
  console.log(`${Math.round((Date.now() - t0) / 1000)} giây`);
}
