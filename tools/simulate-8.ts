// Kiểm ca trực: đề dựng đúng, tất định, có người giữ được mà không ai bỏ mặc vẫn thắng, trận dở và điểm lưu được.
import { DATA, makeCtx, modsFrom } from '../src/core/data';
import { CA, caLevel, caScore } from '../src/core/modes';
import { applyCommand, createWorld, migrateWorld, snapshot, step, World } from '../src/core/sim';
import { exportFull, importFull, kitFor, migrateMeta, teamFor } from '../src/save/save';
import { playCa } from './can-ca';

let ok = true; const check = (name: string, pass: boolean) => { console.log(`${name}: ${pass ? 'đạt' : 'KHÔNG ĐẠT'}`); ok &&= pass; };
console.log('\nCa trực');
const each = (f: (c: (typeof CA.list)[number], L: (typeof DATA.levels)[string]) => boolean) => CA.list.every(c => f(c, DATA.levels[caLevel(c.id)]));
check('Ca nào cũng đủ 8 đợt, 10 mạng, 2 hero, 5 tháp, không boss', each((c, L) => L.waves.length === CA.waves && L.lives === CA.lives && L.heroes.map(h => h.id).join() === c.heroes.join() && c.heroes.length === 2 && c.heroes.every(h => DATA.heroes[h]) && L.towers.length === 5 && L.towers.every(t => DATA.towers[t]) && !L.boss && L.waves.flat().every(g => DATA.enemies[g.enemy] && !DATA.enemies[g.enemy].boss)));
check('Có ít nhất hai loại tháp bắn được địch bay', each(c => c.towers.filter(t => t !== 'barrack' && t !== 'shockwave').length >= 2));
check('Ca nằm ngoài danh sách màn thường, màn gốc không bị sửa', each(c => !DATA.levelOrder.includes(caLevel(c.id)) && DATA.levels[c.level].lives === 20 && !DATA.levels[c.level].mode && DATA.levels[c.level].waves.length > CA.waves));
const own = migrateMeta({ v: 5, levels: Object.fromEntries(DATA.levelOrder.map(id => [id, { stars: 3, bestLives: 20, wins: 1, diff: 1 }])), team: ['an', 'vy'], kit: ['drone'], ca: { ca1: 940, xyz: 5 } });
check('Đội và tháp người chơi đang chọn không lọt vào ca', each(c => teamFor(own, caLevel(c.id)) === null && kitFor(own, caLevel(c.id)) === null));
check('Điểm ca nằm trong mã sao lưu, ca lạ bị bỏ; bản lưu cũ vẫn mở được', JSON.stringify(own.ca) === '{"ca1":940}' && importFull(exportFull(own, null))?.meta.ca.ca1 === 940 && JSON.stringify(migrateMeta({ v: 5 }).ca) === '{}');
{ const a = caScore(true, 8, 10, 100), b = caScore(true, 8, 9, 0), c = caScore(false, 6, 0, 0), d = caScore(false, 5, 0, 0); check('Điểm và mức đúng luật', a.total === 1300 && a.medal === 3 && b.medal === 2 && b.total === 1160 && c.total === 500 && c.medal === 1 && d.medal === 0); }
for (const c of CA.list) {
  const N = 12; let win = 0, first: World | null = null, at = 0; for (let i = 0; i < N; i++) { const w = playCa(c.id, i); if (w.result === 'win') win++; if (!first) { first = w; at = i; } }
  check(`${c.id}: có đội giữ được, có đội thua (${win}/${N}); tất định`, win > 0 && win < N && snapshot(playCa(c.id, at)) === snapshot(first!));
  const ctx = makeCtx(caLevel(c.id), modsFrom(CA.upgrades), 'ca'), w = createWorld(ctx, 84), run = (w: World, x: typeof ctx, t: number) => { const end = w.time + t; while (w.time < end && !w.result) { step(w, x); w.events.length = 0; } };
  applyCommand(w, ctx, { c: 'build', slot: 0, type: c.towers[0] }); applyCommand(w, ctx, { c: 'callWave' }); run(w, ctx, 6);
  const m = migrateWorld(JSON.parse(snapshot(w))), c2 = makeCtx(m.levelId, m.mods, m.mode); run(m, c2, 20); run(w, ctx, 20);
  const none = createWorld(ctx, 84); while (!none.result && none.time < 1200) { applyCommand(none, ctx, { c: 'callWave' }); step(none, ctx); none.events.length = 0; }
  check(`${c.id}: lưu dở rồi mở lại chạy y hệt; không xây gì thì thua`, snapshot(m) === snapshot(w) && none.result === 'lose');
}
process.exitCode = ok ? 0 : 1;
