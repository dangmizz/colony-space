// Kiểm ca trực: lịch đúng luật, ngày tính theo giờ Việt Nam, đề tất định, thưởng không nhận trùng, trận dở và điểm lưu được. Độ khó cả lịch đo riêng: npx tsx tools/soan-ca.ts do
import { DATA, makeCtx, modsFrom } from '../src/core/data';
import { CA, caDate, caDay, caLevel, caMark, caOf, caScore, caToday } from '../src/core/modes';
import { applyCommand, createWorld, migrateWorld, snapshot, step, World } from '../src/core/sim';
import { exportFull, importFull, kitFor, loadBattle, migrateMeta, saveBattle, teamFor } from '../src/save/save';
import { scoreCa } from '../src/save/ca';
import { fitsLevel, playCa } from './soan-ca';

let ok = true; const check = (name: string, pass: boolean) => { console.log(`${name}: ${pass ? 'đạt' : 'KHÔNG ĐẠT'}`); ok &&= pass; };
console.log(`\nCa trực, lịch ${CA.list.length} ca`);
const N = CA.list.length, each = (f: (c: (typeof CA.list)[number], L: (typeof DATA.levels)[string], i: number) => boolean) => CA.list.every((c, i) => f(c, DATA.levels[caLevel(c.id)], i));
check('Ít nhất 180 ca, chẵn tuần, bắt đầu từ thứ hai, mã không trùng', N >= 180 && N % 7 === 0 && new Date(CA.start).getUTCDay() === 1 && new Set(CA.list.map(c => c.id)).size === N);
check('Ca nào cũng đủ 8 đợt, 10 mạng, 2 hero, 5 tháp, không boss', each((c, L) => L.waves.length === CA.waves && L.lives === CA.lives && L.heroes.map(h => h.id).join() === c.heroes.join() && new Set(c.heroes).size === 2 && c.heroes.every(h => !!DATA.heroes[h]) && new Set(L.towers).size === 5 && L.towers.every(t => !!DATA.towers[t]) && !L.boss && c.hp > 0 && L.waves.flat().every(g => DATA.enemies[g.enemy] && !DATA.enemies[g.enemy].boss)));
check('Có ít nhất hai loại tháp bắn được địch bay', each(c => c.towers.filter(t => t !== 'barrack' && t !== 'shockwave').length >= 2));
check('Ngày thường một biến động, cuối tuần hai, hợp với màn', each((c, _, i) => c.mods.length === (i % 7 >= 5 ? 2 : 1) && c.mods.every(k => !!CA.mods[k] && fitsLevel(k, c.level))));
check('Mưa axit luôn có tháp laser hoặc Tesla', each(c => !c.mods.includes('mua') || c.towers.some(t => t === 'tesla' || t.startsWith('laser'))));
check('Không trùng màn trong 5 ngày, không trùng biến động và hero hai ngày liền, kể cả lúc quay vòng', each((c, _, i) => [1, 2, 3, 4, 5].every(d => CA.list[(i + d) % N].level !== c.level) && !CA.list[(i + 1) % N].mods.some(k => c.mods.includes(k)) && !CA.list[(i + 1) % N].heroes.some(k => c.heroes.includes(k))));
{ const used = (a: string[], all: string[]) => all.every(q => a.filter(x => x === q).length >= 8); check('Hero, tháp, biến động nào cũng ra ít nhất 8 lần', used(CA.list.flatMap(c => c.heroes), Object.keys(DATA.heroes)) && used(CA.list.flatMap(c => c.towers), Object.keys(DATA.towers)) && used(CA.list.flatMap(c => c.mods), Object.keys(CA.mods))); }
check('Ca nằm ngoài danh sách màn thường, màn gốc không bị sửa', each(c => !DATA.levelOrder.includes(caLevel(c.id)) && DATA.levels[c.level].lives === 20 && !DATA.levels[c.level].mode && DATA.levels[c.level].waves.length > CA.waves));

const D0 = caToday(Date.parse(CA.start + 'T05:00:00Z'));
check('Ngày đổi lúc 0 giờ Việt Nam', caToday(Date.parse('2026-12-28T16:59:59Z')) === D0 && caToday(Date.parse('2026-12-28T17:00:00Z')) === D0 + 1 && caDate(D0).dow === 'T2' && caDate(D0).d === 28 && caDate(D0).m === 12);
check('Lịch quay vòng, trước ngày bắt đầu vẫn có ca', caOf(D0) === CA.list[0] && caOf(D0 + N) === CA.list[0] && caOf(D0 - 1) === CA.list[N - 1] && caOf(D0 + N * 3 + 5) === CA.list[5]);
check('Từ mã ca suy lại đúng ngày, kể cả trận để qua nửa đêm', [0, 1, 6, N - 1, N + 3].every(k => [0, 1, 6].every(late => caDay(caOf(D0 + k).id, D0 + k + late) === D0 + k)));

{ const a = caScore(true, 8, 10, 100), b = caScore(true, 8, 9, 0), c = caScore(false, 6, 0, 0), d = caScore(false, 5, 0, 0); check('Điểm và mức đúng luật', a.total === 1300 && a.medal === 3 && b.medal === 2 && b.total === 1160 && c.total === 500 && c.medal === 1 && d.medal === 0); }
{ // thưởng
  const m = migrateMeta(null), day = D0 + 10, play = (won: boolean, wave: number, lives: number, on = day, today = day) => { const c = caOf(on), w = createWorld(makeCtx(caLevel(c.id), undefined, 'ca'), 84); w.result = won ? 'win' : 'lose'; w.wave.started = wave; w.lives = lives; return scoreCa(m, w, today); };
  const r = [play(false, 3, 0), play(false, 7, 0), play(true, 8, 4), play(false, 7, 0), play(true, 8, 10), play(true, 8, 10)];
  check(`Đồng, Bạc, Vàng nhận phần chênh, tổng 3 Lõi mỗi ca (${r.map(q => q.cores).join()})`, r.map(q => q.cores).join() === '0,1,1,0,1,0' && m.stat['ca.1'] === 1 && m.stat['ca.2'] === 1 && m.stat['ca.3'] === 1 && m.ca[day] === 1200);
  const six = play(true, 8, 10, day - 6), old = play(true, 8, 10, day - 7); check('Ca 6 ngày trước vẫn đủ thưởng, 7 ngày trước chỉ tính điểm', six.cores === 3 && old.cores === 0 && old.late && m.ca[day - 7] === 1200 && !m.caWon[day - 7]);
  for (let i = 0; i < 50; i++) m.ca[day + 20 + i] = 5; const back = importFull(exportFull(m, null))!.meta; check('Bản lưu giữ 30 ngày gần nhất', Object.keys(back.ca).length === 30 && back.ca[day + 69] === 5 && back.caWon[day] === 3);
}
const own = migrateMeta({ v: 5, levels: Object.fromEntries(DATA.levelOrder.map(id => [id, { stars: 3, bestLives: 20, wins: 1, diff: 1 }])), team: ['an', 'vy'], kit: ['drone'], ca: { ca1: 940, [D0]: 940 }, caWon: { [D0]: 9 } });
check('Đội và tháp người chơi đang chọn không lọt vào ca', each(c => teamFor(own, caLevel(c.id)) === null && kitFor(own, caLevel(c.id)) === null));
check('Điểm của bản mẫu và số hỏng bị bỏ; bản lưu cũ vẫn mở được', JSON.stringify(own.ca) === `{"${D0}":940}` && own.caWon[D0] === 3 && JSON.stringify(migrateMeta({ v: 5 }).ca) === '{}');
{ // trận dở của ca đã soạn lại đề
  const box: Record<string, string> = {}; (globalThis as any).localStorage = { getItem: (k: string) => box[k] ?? null, setItem: (k: string, v: string) => { box[k] = v; }, removeItem: (k: string) => { delete box[k]; } };
  const c = CA.list[0], w = createWorld(makeCtx(caLevel(c.id), undefined, 'ca'), 84); saveBattle(w); const same = loadBattle()?.world.levelId === caLevel(c.id); saveBattle({ ...w, ca: 'đề cũ' }); const stale = loadBattle(), { ca: _, ...proto } = w; saveBattle(proto as World); check('Trận dở mở lại được, đề đã đổi thì bỏ', w.ca === caMark(c) && same && !stale && !loadBattle());
}
// chơi thật vài ca rải đều trong lịch
for (const c of [3, 40, 75, 110, 145, 181].map(i => CA.list[i % N])) {
  const ctx = makeCtx(caLevel(c.id), modsFrom(CA.upgrades), 'ca'), w = createWorld(ctx, 84), run = (w: World, x: typeof ctx, t: number) => { const end = w.time + t; while (w.time < end && !w.result) { step(w, x); w.events.length = 0; } };
  applyCommand(w, ctx, { c: 'build', slot: 0, type: c.towers[0] }); applyCommand(w, ctx, { c: 'callWave' }); run(w, ctx, 6);
  const m = migrateWorld(JSON.parse(snapshot(w))), c2 = makeCtx(m.levelId, m.mods, m.mode); run(m, c2, 20); run(w, ctx, 20);
  const none = createWorld(ctx, 84); while (!none.result && none.time < 1200) { applyCommand(none, ctx, { c: 'callWave' }); step(none, ctx); none.events.length = 0; }
  check(`${c.id} (${c.level}, ${c.mods.join('+')}): tất định, lưu dở chạy y hệt, không xây gì thì thua`, snapshot(playCa(c, 1)) === snapshot(playCa(c, 1)) && snapshot(m) === snapshot(w) && none.result === 'lose');
}
process.exitCode = ok ? 0 : 1;
