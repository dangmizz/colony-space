// Dò máu địch cho từng ca trực: đội và tháp cố định theo ca, máy chơi xếp ô ngẫu nhiên, tìm mức để khoảng một nửa số lượt giữ được. Ghi `hp` vào src/data/ca-truc.json.
// npx tsx tools/can-ca.ts [số lượt] [ca,...] [do: chỉ đo]
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { DATA, makeCtx } from '../src/core/data';
import { fixedBuild } from '../src/core/growth';
import { CA, caLevel, caScore, caVariant } from '../src/core/modes';
import { play, Team } from './can-bang';

const GOAL = 0.5, me = fileURLToPath(import.meta.url);
export function caTeam(id: string, seed: number): Team {
  const c = CA.list.find(c => c.id === id)!; let s = seed * 7919 + 104729; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const slots: Record<number, string> = {}, forms: Record<string, string> = {};
  makeCtx(caLevel(id)).slots.forEach((_, i) => { slots[i] = c.towers[Math.floor(rnd() * c.towers.length)]; });
  for (const k of c.towers) forms[k] = rnd() < 0.5 ? 'a' : 'b';
  return { kit: c.towers, slots, forms, heroes: c.heroes, builds: Object.fromEntries(c.heroes.map(h => [h, fixedBuild([0, 0, 0])])) };
}
export const playCa = (id: string, i: number, lazy = false) => play(id, caTeam(id, i), 1, 84 + i, lazy, 'ca');

if (process.argv[1] && fileURLToPath(new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`)) === me) {
  if (process.send) process.on('message', (j: any) => {
    const c = CA.list.find(c => c.id === j.id)!; c.hp = j.hp; DATA.levels[caLevel(c.id)] = caVariant(DATA.levels[c.level], c);
    const w = playCa(j.id, j.i), r = caScore(w.result === 'win', w.wave.started, w.lives, w.stats.early ?? 0); process.send!({ ...j, win: w.result === 'win', time: w.time, medal: r.medal, held: r.held });
  });
  else {
    const n = +(process.argv[2] ?? 60), ids = (process.argv[3] || CA.list.map(c => c.id).join()).split(','), only = process.argv[4] === 'do', t0 = Date.now();
    const kids = Array.from({ length: Math.max(2, cpus().length - 3) }, () => fork(me, [], { execArgv: process.execArgv }));
    const run = async (jobs: any[]) => { const out: any[] = []; await Promise.all(kids.map(c => new Promise<void>(done => { const next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.off('message', on); done(); } }, on = (m: any) => { out.push(m); next(); }; c.on('message', on); next(); }))); return out; };
    const hp: Record<string, number> = Object.fromEntries(ids.map(id => [id, CA.list.find(c => c.id === id)!.hp])), lo = { ...hp }, hi = { ...hp };
    if (!only) {
      for (const id of ids) { lo[id] = 0.5; hi[id] = 5; }
      // mỗi vòng dò cả các ca cùng lúc nên mọi nhân đều bận
      for (let k = 0; k < 6; k++) { for (const id of ids) hp[id] = Math.sqrt(lo[id] * hi[id]); const r = await run(ids.flatMap(id => Array.from({ length: Math.ceil(n / 2) }, (_, i) => ({ id, hp: hp[id], i: i + 500 })))); for (const id of ids) { const q = r.filter(o => o.id === id); if (q.filter(o => o.win).length / q.length > GOAL) lo[id] = hp[id]; else hi[id] = hp[id]; } }
      for (const id of ids) hp[id] = Math.round(Math.sqrt(lo[id] * hi[id]) * 100) / 100;
    }
    const out = await run(ids.flatMap(id => Array.from({ length: n }, (_, i) => ({ id, hp: hp[id], i })))), pct = (r: any[], f: (o: any) => boolean) => Math.round(r.filter(f).length / r.length * 100);
    for (const id of ids) { const r = out.filter(o => o.id === id); console.log(`${id} ${DATA.levels[caLevel(id)].name}: máu ×${hp[id]}, giữ được ${pct(r, o => o.win)}%, Đồng trở lên ${pct(r, o => o.medal >= 1)}%, Vàng ${pct(r, o => o.medal === 3)}%, ${(r.reduce((a, o) => a + o.time, 0) / r.length / 60).toFixed(1)} phút`); }
    if (!only) { const f = fileURLToPath(new URL('../src/data/ca-truc.json', import.meta.url)); let s = readFileSync(f, 'utf8'); for (const id of ids) s = s.replace(new RegExp(`("id": "${id}".*"hp": )[\\d.]+`), `$1${hp[id]}`); JSON.parse(s); writeFileSync(f, s); }
    console.log(`${Math.round((Date.now() - t0) / 1000)} giây`); kids.forEach(c => c.kill());
  }
}
