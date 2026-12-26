// Đo nhịp trận: ở từng đợt địch tiến xa tới đâu, mất mấy mạng, vàng tồn bao nhiêu. Chỉ đọc, không ghi tệp nào.
// npx tsx tools/do-nhip.ts [số đội] [các màn] [ngan: chỉ in năm phần trận]
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { play, randomTeam } from './can-bang';

interface Row { p: number; lives: number; gold: number; lost: number; l4: number }
const me = fileURLToPath(import.meta.url), avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
if (process.send) process.on('message', (j: any) => {
  const rows: Row[] = []; let n = 0;
  const w = play(j.level, randomTeam(j.level, j.i + 7000), j.diff, 84 + j.i, false, undefined, (w, ctx) => {
    const s = w.wave.started; n = ctx.level.waves.length; if (!s) return;
    const r = rows[s - 1] ??= { p: 0, lives: w.lives, gold: w.gold, lost: 0, l4: w.towers.filter(t => t.level >= 4).length / ctx.slots.length };
    for (const e of w.enemies) r.p = Math.max(r.p, Math.min(1, e.dist / ctx.paths[e.path].length));
  });
  rows.forEach((r, i) => { r.lost = r.lives - (rows[i + 1]?.lives ?? Math.max(0, w.lives)); });
  process.send!({ ...j, n, rows, win: w.result === 'win', time: w.time });
}); else {
  const N = +(process.argv[2] ?? 20), levels = (process.argv[3] || Array.from({ length: 20 }, (_, i) => i + 1).join()).split(',').map(Number), short = process.argv[4] === 'ngan', out: any[] = [];
  const jobs = Array.from({ length: N }, (_, i) => levels.flatMap(level => [1, 3].map(diff => ({ level, diff, i })))).flat();
  await Promise.all(Array.from({ length: Math.max(2, cpus().length - 3) }, () => new Promise<void>(done => { const c = fork(me, [], { execArgv: process.execArgv }), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); done(); } }; c.on('message', m => { out.push(m); next(); }); next(); })));
  for (const level of levels) for (const diff of [1, 3]) {
    const r = out.filter(o => o.level === level && o.diff === diff), n = r[0].n, win = r.filter(o => o.win);
    console.log(`Màn ${level} ${diff === 1 ? 'Lính Dù' : 'Huyền Thoại'}: thắng ${Math.round(win.length / r.length * 100)}%, ${avg(win.map(o => o.time / 60)).toFixed(1)} phút`);
    const part = (k: number) => r.flatMap(o => o.rows.filter((_: Row, i: number) => (short ? (i === n - 1 ? 5 : Math.min(4, Math.floor(i / (n - 1) * 5))) : i) === k)), cells = Array.from({ length: short ? 6 : n }, (_, k) => part(k));
    console.log('  tiến %  ' + cells.map(a => String(Math.round(avg(a.map((x: Row) => x.p)) * 100)).padStart(4)).join(' '));
    console.log('  mất mạng' + cells.map(a => avg(a.map((x: Row) => x.lost)).toFixed(1).padStart(4)).join(' '));
    console.log('  vàng tồn' + cells.map(a => String(Math.round(avg(a.map((x: Row) => x.gold)))).padStart(4)).join(' '));
  }
}
