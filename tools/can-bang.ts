// Đo cân bằng màn 5–12: hàng trăm đội hình ngẫu nhiên, chạy song song.
// npm run can-bang -- [số đội mỗi màn] [các màn, cách nhau dấu phẩy] [độ khó 0–3]
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { makeCtx, modsFrom, nearestOnPaths } from '../src/core/data';
import { Build, expectedLevel, fixedBuild } from '../src/core/growth';
import { CA, type Mode } from '../src/core/modes';
import { alleyHeld, applyCommand, createWorld, dropReady, gateReady, slotLock, slotStage, step, towerAt, World } from '../src/core/sim';

export interface Team { kit: string[]; slots: Record<number, string>; forms: Record<string, string>; heroes: string[]; /** Cấp và đồ riêng; bỏ trống là cấp thường thấy ở màn đó, không đồ. */ builds?: Record<string, Build> }
const HEROES: Record<number, string[]> = { 5: ['an', 'vy', 'bao'], 6: ['an', 'vy', 'bao', 'han'], 7: ['an', 'vy', 'bao', 'han'], 8: ['an', 'vy', 'bao', 'han', 'loi'], 9: ['an', 'vy', 'bao', 'han', 'loi'], 10: ['an', 'vy', 'bao', 'han', 'loi', 'ven'], 11: ['an', 'vy', 'bao', 'han', 'loi', 'ven'], 12: ['an', 'vy', 'bao', 'han', 'loi', 'ven'], 13: ['an', 'vy', 'bao', 'han', 'loi', 'ven'], ...Object.fromEntries([14, 15, 16].map(l => [l, ['an', 'vy', 'bao', 'han', 'loi', 'ven', 'quang']])), ...Object.fromEntries([17, 18, 19, 20].map(l => [l, ['an', 'vy', 'bao', 'han', 'loi', 'ven', 'quang', 'chap']])) };
// Người chơi tới màn này thường đã có chừng này nâng cấp.
const UPS = ['ongngam', 'giapday', 'themghe', 'conghuong', 'muasi', 'giaytu', 'khauphan', 'vondau', 'nangre', 'tiepmau'];
// Từ chương 4 số nâng cấp mua được theo sao, chừng này là vừa phải.
const upsFor = (level: number) => UPS.slice(0, level - 1);

export function randomTeam(level: number, seed: number): Team {
  let s = seed * 7919 + level * 104729; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pick = <T,>(a: T[], n: number) => { const b = [...a], o: T[] = []; while (o.length < n && b.length) o.push(b.splice(Math.floor(rnd() * b.length), 1)[0]); return o; };
  const ctx = makeCtx(`level${level}`), kit = pick(ctx.level.towers, 3 + Math.floor(rnd() * 3)), slots: Record<number, string> = {}, forms: Record<string, string> = {};
  ctx.slots.forEach((_, i) => { slots[i] = kit[Math.floor(rnd() * kit.length)]; });
  for (const k of kit) forms[k] = rnd() < 0.5 ? 'a' : 'b';
  return { kit, slots, forms, heroes: level < 3 ? ['an', 'vy'] : pick(HEROES[level] ?? HEROES[5], 2) };
}

/** Hero ở cấp thường thấy khi tới màn này, nhánh chọn ngẫu nhiên theo đội. */
export function buildsAt(level: number, team: Team, mode?: Mode): Record<string, Build> {
  const s = [...JSON.stringify(team.slots)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), pick = [s >> 3 & 1, s >> 5 & 1, s >> 7 & 1];
  return Object.fromEntries(team.heroes.map(id => [id, mode ? fixedBuild(pick) : { lv: expectedLevel(level), pick, gear: [] }]));
}

export function play(level: number | string, team: Team, diff = 1, seed = 84, lazy = false, mode?: Mode, look?: (w: World, ctx: ReturnType<typeof makeCtx>) => void): World {
  const ctx = makeCtx(`level${level}`, modsFrom(typeof level === 'string' ? CA.upgrades : upsFor(level)), mode, team.builds ?? buildsAt(+level, team, mode)), w = createWorld(ctx, seed, { diff, team: team.heroes, aid: level === 20 && !mode ? [1, 2, 3] : [] });
  const order = Object.keys(team.slots).map(Number), L = ctx.level;
  while (!w.result && w.tick < 30 * 60 * (mode === 'endless' ? 90 : 40)) {
    const act = w.tick % 15 === 0;
    if (w.wave.phase === 'idle') applyCommand(w, ctx, { c: 'callWave' });
    if (act) {
      for (const s of [...w.map.spores]) if (w.time > s.until - 9.5) applyCommand(w, ctx, { c: 'clean', slot: s.slot });
      const built = w.towers.length;
      // xây trước bốn tháp, rồi xen kẽ nâng và xây
      const next = built >= (L.maxTowers ?? 99) ? undefined : order.find(i => !towerAt(w, i) && !slotStage(w, ctx, i) && (built >= 4 || !slotLock(w, ctx, i)));
      const low = lazy ? undefined : [...w.towers].filter(t => t.level < 4).sort((a, b) => a.level - b.level || order.indexOf(a.slot) - order.indexOf(b.slot))[0];
      if (next !== undefined && (built < 4 || !low || low.level >= (built < 7 ? 3 : 4))) { if (slotLock(w, ctx, next)) applyCommand(w, ctx, { c: 'unlock', slot: next }); applyCommand(w, ctx, { c: 'build', slot: next, type: team.slots[next] }); }
      else if (low) applyCommand(w, ctx, { c: 'upgrade', slot: low.slot, form: team.forms[low.type] });
      else if (!lazy) for (const t of w.towers) for (const i of [0, 1]) applyCommand(w, ctx, { c: 'skill', slot: t.slot, i });
      if (L.lamps && built >= 4) L.lamps.forEach((_, i) => applyCommand(w, ctx, { c: 'lamp', i }));
      if (L.gates && gateReady(w) && w.map.closed < 0) applyCommand(w, ctx, { c: 'gate', path: 0 });
      if (L.crane && w.map.route === 0) applyCommand(w, ctx, { c: 'crane' });
      if (L.alley && !alleyHeld(w, ctx)) { const h = w.heroes.find(h => h.respawnAt === 0 && !ctx.heroes[h.type].flies); if (h && Math.hypot(h.ax - L.alley.x, h.ay - L.alley.y) > 6) applyCommand(w, ctx, { c: 'moveHero', hero: h.id, x: L.alley.x, y: L.alley.y }); }
      if (w.enemies.length) {
        const lead = [...w.enemies].sort((a, b) => b.dist - a.dist)[0];
        if (w.enemies.length >= 6) for (const h of w.heroes) if (w.time >= h.ultAt) applyCommand(w, ctx, { c: 'ult', hero: h.id, x: lead.x, y: lead.y });
        if (dropReady(w, ctx)) { const n = nearestOnPaths(ctx, lead.x, lead.y), p = ctx.paths[lead.path].at(n.along + 40); applyCommand(w, ctx, { c: 'drop', x: p.x, y: p.y }); }
      }
    }
    step(w, ctx); look?.(w, ctx); w.events.length = 0;
  }
  return w;
}

const me = fileURLToPath(import.meta.url);
if (process.argv[1] && fileURLToPath(new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`)) === me) {
  const n = +(process.argv[2] ?? 60), levels = (process.argv[3] ?? '5,6,7,8,9,10,11,12').split(',').map(Number), diff = +(process.argv[4] ?? 1);
  if (process.send) {
    process.on('message', (j: any) => { if (!j) process.exit(0); const t = randomTeam(j.level, j.i), w = play(j.level, t, j.diff); process.send!({ level: j.level, team: t, win: w.result === 'win', lives: w.lives, wave: w.wave.started, time: w.time, gold: w.gold }); });
  } else {
    const jobs = levels.flatMap(level => Array.from({ length: n }, (_, i) => ({ level, i, diff }))), out: any[] = [], t0 = Date.now();
    await Promise.all(Array.from({ length: Math.max(2, cpus().length - 3) }, () => new Promise<void>(done => {
      const c = fork(me, [], { execArgv: process.execArgv }), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); done(); } };
      c.on('message', m => { out.push(m); next(); }); next();
    })));
    const share = (rows: any[]) => ['machinegun', 'barrack', 'drone', 'frozen', 'lasergun', 'tesla', 'shockwave', 'laserbeam'].map(k => { const o = rows.filter(r => r.team.kit.includes(k)).length; return `${k.slice(0, 7)} ${rows.length ? Math.round(o / rows.length * 100) : 0}%`; }).join('  ');
    for (const l of levels) {
      const r = out.filter(o => o.level === l), win = r.filter(o => o.win), lose: Record<number, number> = {};
      for (const o of r) if (!o.win) lose[o.wave] = (lose[o.wave] ?? 0) + 1;
      console.log(`Màn ${l}: thắng ${win.length}/${r.length}, ba sao ${win.filter(o => o.lives >= 18).length}, ${Math.round(r.reduce((a, o) => a + o.time, 0) / r.length / 60 * 10) / 10} phút, thua ở đợt ${JSON.stringify(lose)}\n   ${share(win)}`);
    }
    const win = out.filter(o => o.win); console.log(`\nMọi màn, đội thắng có mặt: ${share(win)}\n${((Date.now() - t0) / 1000).toFixed(0)} giây`);
  }
}
