// Bài kiểm màn mẫu mini-boss: chỉ bật ở chế độ thường, địch nặng lì đòn, ba mini-boss chạy đúng luật.
import { DATA, makeCtx } from '../src/core/data';
import { applyCommand, createWorld, step, towerAt, type Enemy } from '../src/core/sim';

let bad = 0; const check = (ok: boolean, s: string) => { console.log(`${ok ? 'ĐẠT' : 'KHÔNG ĐẠT'}  ${s}`); if (!ok) bad++; };
const isElite = (k: string) => !!DATA.enemies[k].elite, pilots = DATA.levelOrder.filter(l => DATA.levels[l].elite);
const has = (l: string, mode?: 'red' | 'ration') => makeCtx(l, undefined, mode).level.waves.flat().some(g => isElite(g.enemy));
check(pilots.every(l => has(l) && makeCtx(l).heavy), `Có mini-boss ở màn mẫu: ${pilots.join(', ')}`);
check(DATA.levelOrder.filter(l => !pilots.includes(l)).every(l => !has(l) && !makeCtx(l).heavy), 'Màn khác giữ nguyên');
check(pilots.every(l => !has(l, 'red') && !has(l, 'ration') && !makeCtx(l, undefined, 'red').heavy), 'Thử thách của màn mẫu không dính mini-boss');
check(Object.keys(DATA.levels).filter(l => DATA.levels[l].mode).every(l => !makeCtx(l, undefined, DATA.levels[l].mode).heavy && !makeCtx(l, undefined, DATA.levels[l].mode).level.waves.flat().some(g => isElite(g.enemy))), 'Ca trực không dính mini-boss');

/** Sân thử: một con đứng cạnh ô tháp, không có đợt nào chạy. */
function arena(type: string, tower?: string, form = 'a') {
  const ctx = makeCtx('level12'), w = createWorld(ctx, 7, { diff: 1 }), P = ctx.paths[0]; w.gold = 1e6; w.heroes.forEach(h => { h.x = h.ax = 790; h.y = h.ay = 440; });
  const slot = 3, s = ctx.slots[slot], at = P.nearest(s.x, s.y).along;
  if (tower) { applyCommand(w, ctx, { c: 'build', slot, type: tower }); for (let i = 0; i < 3; i++) applyCommand(w, ctx, { c: 'upgrade', slot, form }); for (let i = 0; i < 40; i++) step(w, ctx); }
  const L = ctx.level.waves; ctx.level.waves = [[{ enemy: type, count: 1 }], ...L.slice(1)]; applyCommand(w, ctx, { c: 'callWave' }); step(w, ctx); ctx.level.waves = L;
  const e = w.enemies.find(e => e.type === type)!; e.dist = at - 30; const p = P.at(e.dist); e.x = p.x; e.y = p.y; e.hp = e.maxHp = 1e6; w.wave.phase = 'idle' as typeof w.wave.phase; w.events.length = 0;
  return { ctx, w, e };
}
const run = (a: { ctx: ReturnType<typeof makeCtx>; w: ReturnType<typeof createWorld>; e: Enemy }, sec: number, f?: () => void) => { const seen: string[] = []; for (let i = 0; i < sec * 30; i++) { step(a.w, a.ctx); for (const v of a.w.events) seen.push(v.k); a.w.events.length = 0; f?.(); } return seen; };

{ const a = arena('cuathep', 'shockwave'); let back = 0, prev = a.e.dist; run(a, 5, () => { if (a.e.dist < prev - 0.01) back++; prev = a.e.dist; }); check(back === 0 && a.e.hp < a.e.maxHp, 'Búa Địa Chấn trúng Cua Thép nhưng không đẩy lùi được'); }
{ const a = arena('bogi', 'shockwave'); let back = 0, prev = a.e.dist; run(a, 3, () => { if (a.e.dist < prev - 0.01) back++; prev = a.e.dist; }); check(back > 0, 'Bọ Gỉ vẫn bị đẩy lùi'); }
{ const a = arena('hotong', 'frozen'); let stuns = 0, was = 0; run(a, 7, () => { if (a.e.stunUntil > was + 0.5) stuns++; was = a.e.stunUntil; }); check(stuns === 1, `Địch nặng chỉ bị đóng băng một lần trong 7 giây (${stuns})`); }
{ const a = arena('thichnghi', 'lasergun'); check(a.e.resist === 'laser', `Xây toàn laser thì Giáp Thích Nghi vào trận đã kháng laser (${a.e.resist})`); }
{ const a = arena('thichnghi'); check(a.e.resist === undefined, 'Chưa xây tháp thì nó chưa kháng gì'); }
{ const a = arena('thichnghi', 'machinegun'); a.e.resist = undefined; a.e.hp = a.e.maxHp = 2000; run(a, 12, () => { if (a.e.step) a.e.dist = Math.min(a.e.dist, 300); }); check(a.e.resist === 'physical', `Giáp Thích Nghi kháng vật lý sau khi ăn đạn (${a.e.resist})`); }
{ const a = arena('tatthap', 'machinegun'); const s = run(a, 6); check(s.includes('jamWarn') && s.includes('blackout') && towerAt(a.w, 3)!.blindUntil > 0, 'Kẻ Tắt Tháp báo trước rồi tắt tháp'); }
{ const a = arena('tatthap', 'machinegun'); let hit = false; const s = run(a, 6, () => { if (a.e.jamAt && !hit) { hit = true; const h = a.w.heroes[0]; h.x = h.ax = a.e.x + 10; h.y = h.ay = a.e.y; } }); check(s.includes('jamFail') && !s.includes('blackout'), 'Hero áp sát thì nó hỏng nhịp'); }
{ const a = arena('tatthap', 'shockwave', 'b'); a.e.next = a.w.time + 4; const s = run(a, 7); check(!s.includes('blackout'), 'Xung EMP chặn được nhịp tắt tháp'); }
process.exitCode = bad ? 1 : 0;
