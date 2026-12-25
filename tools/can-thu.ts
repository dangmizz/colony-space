// Dò số cho thử thách: tìm hệ số máu địch (không xuống dưới FLOOR, thiếu thì bù vàng) để khoảng 1/3 số đội ngẫu nhiên qua được, ghi vào src/data/modes.json.
// npm run can-thu -- [số đội] [các màn] [red,ration]   ·   npm run can-thu -- vo-tan [số đội]  chỉ in số đợt giữ được.
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { MODES, Trial } from '../src/core/modes';
import { play, randomTeam } from './can-bang';

const GOAL = 0.33, FLOOR = 0.85, me = fileURLToPath(import.meta.url), M = MODES as any;
/** Màn 1–4 dùng đội của màn 5 cho đủ người, chỉ giữ tháp màn ấy có. */
if (process.send) {
  process.on('message', (j: any) => {
    if (!j) process.exit(0);
    if (j.endless) { const w = play(j.level, randomTeam(j.level, j.i), 1, 84 + j.i, false, 'endless'); process.send!({ ...j, wave: w.wave.started, time: w.time }); return; }
    const saved = M.levels[`level${j.level}`] ?? {}, tune = (d: number) => { const r = (x: number) => Math.round(x * 50) / 50, base = M[j.mode].base; return { ...saved[j.mode], hp: r(Math.max(FLOOR, d)), gold: r(base.gold * Math.min(3, Math.max(1, FLOOR / d))) }; }, rate = (d: number, n: number) => {
      M.levels[`level${j.level}`] = { ...saved, [j.mode]: tune(d) }; let win = 0, time = 0;
      for (let i = 0; i < n; i++) { const w = play(j.level, randomTeam(j.level, i + 500), 1, 84 + i, false, j.mode); if (w.result === 'win') win++; time += w.time; }
      return { p: win / n, time: time / n };
    };
    let lo = 0.3, hi = 2.4; for (let k = 0; k < 6; k++) { const mid = (lo + hi) / 2; if (rate(mid, j.n).p >= GOAL) lo = mid; else hi = mid; }
    const d = (lo + hi) / 2; process.send!({ ...j, ...tune(d), ...rate(d, j.n * 2) });
  });
} else {
  const endless = process.argv[2] === 'vo-tan', n = +(process.argv[endless ? 3 : 2] ?? 16), out: any[] = [];
  const levels = endless ? M.endless.maps.map((s: string) => +s.slice(5)) : (process.argv[3] ?? Array.from({ length: 20 }, (_, i) => i + 1).join()).split(',').map(Number);
  const jobs: any[] = endless ? levels.flatMap((level: number) => Array.from({ length: n }, (_, i) => ({ endless, level, i }))) : levels.flatMap((level: number) => (process.argv[4] ?? 'red,ration').split(',').map(mode => ({ level, mode: mode as Trial, n })));
  await Promise.all(Array.from({ length: Math.max(2, cpus().length - 3) }, () => new Promise<void>(done => {
    const c = fork(me, [], { execArgv: process.execArgv }), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); done(); } };
    c.on('message', m => { out.push(m); next(); }); next();
  })));
  if (endless) for (const l of levels) { const r = out.filter(o => o.level === l).map(o => o.wave).sort((a, b) => a - b); console.log(`Màn ${l}: giữ ${r[0]}–${r[r.length - 1]} đợt, giữa ${r[r.length >> 1]}, ${Math.round(out.filter(o => o.level === l).reduce((a, o) => a + o.time, 0) / n / 6) / 10} phút`); }
  else {
    const f = fileURLToPath(new URL('../src/data/modes.json', import.meta.url)), raw = JSON.parse(readFileSync(f, 'utf8'));
    for (const o of out.sort((a, b) => a.level - b.level)) { Object.assign((raw.levels[`level${o.level}`] ??= {})[o.mode] ??= {}, { hp: o.hp, gold: o.gold }); console.log(`Màn ${o.level} ${o.mode}: máu ×${o.hp}, vàng ×${o.gold}, thắng ${Math.round(o.p * 100)}%, ${Math.round(o.time / 6) / 10} phút`); }
    raw.levels = Object.fromEntries(Object.entries(raw.levels).sort((a, b) => +a[0].slice(5) - +b[0].slice(5)));
    writeFileSync(f, JSON.stringify(raw, null, 2).replace(/\{\n\s+"hp": ([\d.]+)(?:,\n\s+"gold": ([\d.]+))?(?:,\n\s+"towers": (\d+))?\n\s+\}/g, (_, h, g, t) => `{ "hp": ${h}${g ? `, "gold": ${g}` : ''}${t ? `, "towers": ${t}` : ''} }`) + '\n');
  }
}
