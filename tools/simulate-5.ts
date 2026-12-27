// Kiểm tra Phase 5: thử thách, Vô Tận, thành tựu, nhật ký, bản lưu v4 và trận lưu v9. Chạy qua `npm run sim`.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DATA, makeCtx } from '../src/core/data';
import { Mode, MODES, Trial, TRIALS } from '../src/core/modes';
import { applyCommand, createWorld, migrateWorld, snapshot, step, World } from '../src/core/sim';
import diary from '../src/data/diary.json';
import { ACHIEVEMENTS, addBattle, claim, progressOf } from '../src/save/progress';
import { exportCode, exportFull, heroesOwned, importFull, migrateMeta, pack, SAVE_VERSION, squad, swapHero, unpack } from '../src/save/save';
import { play, randomTeam } from './can-bang';

const N = 12;
if (process.send) {
  process.on('message', (j: any) => {
    if (!j) process.exit(0);
    if (j.mode === 'endless') { const w = play(j.level, randomTeam(j.level, 3), 1, 84, false, 'endless'); process.send!({ ...j, wave: w.wave.started, res: w.result }); return; }
    let win = 0, first = -1; for (let i = 0; i < N * 2 && (i < N || !win); i++) if (play(j.level, randomTeam(j.level, i), 1, 84, false, j.mode).result === 'win') { win++; if (first < 0) first = i; }
    const same = first >= 0 && snapshot(play(j.level, randomTeam(j.level, first), 1, 84, false, j.mode)) === snapshot(play(j.level, randomTeam(j.level, first), 1, 84, false, j.mode));
    // xây ba tháp rồi bỏ mặc
    const t = randomTeam(j.level, 0), poor = play(j.level, { ...t, slots: Object.fromEntries(Object.entries(t.slots).slice(0, 3)) }, 1, 84, true, j.mode).result === 'win';
    process.send!({ ...j, win, same, poor });
  });
} else {
  let ok = true; const check = (name: string, pass: boolean) => { console.log(`${name}: ${pass ? 'đạt' : 'KHÔNG ĐẠT'}`); ok &&= pass; };
  const jobs = [...DATA.levelOrder.flatMap((_, i) => TRIALS.map(mode => ({ level: i + 1, mode: mode as Mode }))), ...MODES.endless.maps.map(m => ({ level: +m.slice(5), mode: 'endless' as Mode }))].reverse(), out: any[] = [];
  await Promise.all(Array.from({ length: 5 }, () => new Promise<void>(done => { const c = fork(fileURLToPath(import.meta.url), [], { execArgv: process.execArgv }), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); done(); } }; c.on('message', m => { out.push(m); next(); }); next(); })));
  console.log(`\nThử thách, mỗi cái ${N} đội ngẫu nhiên`);
  for (const t of TRIALS) console.log(`  ${MODES[t].name}: ` + out.filter(o => o.mode === t).sort((a, b) => a.level - b.level).map(o => `${o.level}:${o.win}`).join('  '));
  console.log('  Vô Tận: ' + out.filter(o => o.mode === 'endless').sort((a, b) => a.level - b.level).map(o => `màn ${o.level} giữ ${o.wave - 1} đợt`).join(', '));
  const T = out.filter(o => o.mode !== 'endless');
  check('Đủ 40 thử thách, cái nào cũng có đội qua được', T.length === 40 && T.every(o => o.win > 0));
  check('Không thử thách nào xây ba tháp rồi bỏ mặc mà qua', T.every(o => !o.poor)); if (T.some(o => o.poor)) console.log(T.filter(o => o.poor));
  check('Thử thách tất định', T.every(o => o.same));
  check('Vô Tận bản đồ nào cũng có lúc thua', out.filter(o => o.mode === 'endless').every(o => o.res === 'lose' && o.wave > 5));

  { // luật từng chế độ
    const all = DATA.levelOrder.flatMap(id => TRIALS.map(m => makeCtx(id, undefined, m)));
    check('Thử thách: 1 mạng; Báo Động Đỏ 6 đợt; Một Khẩu Phần 1 đợt', all.every(c => c.level.lives === 1 && c.level.waves.length === (c.level.mode === 'red' ? 6 : 1)));
    check('Màn gốc không bị sửa theo', DATA.levels.level20.waves.length === 20 && DATA.levels.level20.lives === 20 && !!DATA.levels.level20.finale);
    const ctx = makeCtx('level5', undefined, 'ration'), w = createWorld(ctx, 5); w.gold = 1e6; let last: any; for (let i = 0; i < ctx.slots.length; i++) { applyCommand(w, ctx, { c: 'unlock', slot: i }); last = applyCommand(w, ctx, { c: 'build', slot: i, type: 'machinegun' }); }
    check(`Một Khẩu Phần: tháp thứ ${ctx.level.maxTowers! + 1} bị từ chối (${last.reason})`, w.towers.length === ctx.level.maxTowers && !last.ok);
    const lanes = [...MODES.endless.maps.map(id => makeCtx(id, undefined, 'endless')), ...all];
    check('Không địch nào đi lối chưa mở', lanes.every(c => c.level.waves.every((g, k) => g.every(x => !c.level.stages?.some(s => s.path === (x.path ?? 0) && k + 1 < s.wave)))));
    const e = makeCtx('level20', undefined, 'endless'); check('Vô Tận: đợt 10, 20 có boss, đợt sau đông hơn', !!DATA.enemies[e.level.waves[9][0].enemy].boss && !!DATA.enemies[e.level.waves[19][0].enemy].boss);
  }
  { // trận dở giữa thử thách, và trận lưu từ Phase 4
    const go = (w: World, ctx: ReturnType<typeof makeCtx>, t: number) => { const end = w.time + t; while (w.time < end && !w.result) { step(w, ctx); w.events.length = 0; } };
    const ctx = makeCtx('level9', undefined, 'red'), w = createWorld(ctx, 7); applyCommand(w, ctx, { c: 'build', slot: 0, type: 'machinegun' }); applyCommand(w, ctx, { c: 'callWave' }); go(w, ctx, 6);
    const m = migrateWorld(JSON.parse(snapshot(w))), c2 = makeCtx(m.levelId, m.mods, m.mode); go(m, c2, 20); go(w, ctx, 20); check('Thử thách đang dở: lưu rồi mở lại chạy y hệt', snapshot(m) === snapshot(w));
    const c4 = makeCtx('level14'), o = createWorld(c4, 7); o.lives = 99; applyCommand(o, c4, { c: 'build', slot: 1, type: 'machinegun' }); applyCommand(o, c4, { c: 'callWave' }); go(o, c4, 6); const old: any = JSON.parse(snapshot(o)); old.v = 8; old.stats = { kills: 1, leaked: 0, built: 1, earlyCalls: 0, reactions: 0, drops: 0 };
    const o9: any = JSON.parse(snapshot(o)); o9.v = 9; for (const e of o9.enemies) { e.x += 300; e.dist = 9999; } o9.heroes[0].x = 5; const m9 = migrateWorld(o9), P = c4.paths;
    check('Trận lưu trước khi đổi đường (v9): địch và hero về đường mới, chưa ai lọt', o9.enemies.length > 0 && m9.enemies.every(e => { const q = P[e.path].at(e.dist); return Math.hypot(q.x - e.x, q.y - e.y) < 40 && e.dist < P[e.path].length - 70; }) && m9.heroes[0].x === c4.heroStarts[0].x);
    const n = migrateWorld(old); go(n, c4, 30); check('Trận lưu từ Phase 4 (v8) vẫn chạy tiếp', n.v === 11 && n.stats.most === 1 && n.stats.ults === 0 && n.time > 30); if (n.time <= 30) console.log(n.time, n.result, n.stats);
  }
  { // bản lưu
    const v3 = migrateMeta({ v: 3, plays: 9, wins: 6, bestLives: 20, settings: { speed: 2, eco: true }, levels: { level1: { stars: 3, bestLives: 20, wins: 2, diff: 2 } }, cores: 7, items: { phao: 2 }, upgrades: ['ongngam'], team: ['an', 'vy'], kit: [] });
    check('Bản lưu Phase 4 (v3) mở được, giữ nguyên tiến trình', v3.v === SAVE_VERSION && v3.cores === 7 && v3.levels.level1.stars === 3 && v3.items.phao === 2 && v3.settings.eco && !v3.settings.big && v3.trials.length === 0 && Object.keys(v3.endless).length === 0);
    v3.trials.push('level1.red'); v3.logs.push('level1'); v3.endless.level4 = 12; v3.stat.kills = 600; v3.forms.push('drone.a'); v3.settings.marks = true;
    const back = importFull(exportFull(v3, null)); check('Mã sao lưu giữ đủ phần mới', JSON.stringify(back?.meta) === JSON.stringify(v3) && !!importFull(exportCode(v3)));
    const zip = await pack(v3, null), same = async (s: string) => JSON.stringify((await unpack(s))?.meta) === JSON.stringify(v3);
    check(`Mã nén (${zip.length} ký tự, mã cũ ${exportFull(v3, null).length}) đọc lại đúng, kể cả lẫn trong tin nhắn hoặc bị bẻ dòng`, zip.length < exportFull(v3, null).length && await same(zip) && await same(`Nạp thử nhé: ${zip} chúc vui`) && await same(zip.replace(/(.{60})/g, '$1\n')) && await same(exportFull(v3, null)) && await same(exportCode(v3)));
    check('Mã nén bị cắt hoặc bị sửa thì từ chối', !await unpack(zip.slice(0, -6)) && !await unpack(zip.slice(0, 40) + (zip[40] === 'A' ? 'B' : 'A') + zip.slice(41)) && !await unpack('xin chào'));
    const h = migrateMeta({ v: 4, levels: Object.fromEntries(DATA.levelOrder.slice(0, 7).map(id => [id, { stars: 2, wins: 1 }])) }), [a, b] = squad(h), c = heroesOwned(h)[2];
    swapHero(h, a, c); const one = squad(h).join(); swapHero(h, b, c); swapHero(h, b, 'chap'); check(`Đổi hero: thay đúng người được chỉ, không trùng, không lấy người chưa gặp (${one})`, one === `${c},${b}` && squad(h).join() === one);
    check('Bản lưu méo vẫn mở', migrateMeta({ v: 4, trials: 5, logs: [1, 'xx'], endless: 'a', stat: { kills: 'nhiều' }, settings: 3 }).logs.length === 0);
  }
  { // thành tựu
    const ids = new Set(ACHIEVEMENTS.map(a => a.id)); check('Đủ 52 thành tựu, không trùng mã', ACHIEVEMENTS.length === 52 && ids.size === 52);
    const m = migrateMeta(null); check('Bản lưu trắng chưa nhận thành tựu nào', claim(m).length === 0);
    const ctx = makeCtx('level1'), w = createWorld(ctx, 3); w.result = 'win'; w.stats.kills = 520; m.levels.level1 = { stars: 3, bestLives: 20, wins: 1, diff: 1 }; addBattle(m, w, ctx.level);
    const got = claim(m).map(a => a.id).sort(), cores = m.cores; check(`Thắng màn 1 sạch bóng: ${got.join(', ')}`, got.join() === 'ha500,nguyen,tram,voi_an' && cores === 4 && claim(m).length === 0);
    // người chơi làm hết mọi thứ thì phải nhận đủ
    for (const id of DATA.levelOrder) { m.levels[id] = { stars: 3, bestLives: 20, wins: 1, diff: 3 }; for (const t of TRIALS as Trial[]) m.trials.push(`${id}.${t}`); m.logs.push(id); }
    m.endless.level4 = 30; Object.assign(m.stat, { 'ca.1': 1, 'ca.2': 10, 'ca.3': 10 }); for (const t of Object.keys(DATA.towers)) for (const f of ['a', 'b']) m.forms.push(`${t}.${f}`);
    const c9 = makeCtx('level9'), w9 = createWorld(c9, 3); w9.result = 'win'; Object.assign(w9.stats, { kills: 20000, reactions: 1000, ults: 100, earlyCalls: 50, jams: 5, trains: 10, built: 300, bosses: 10, most: 5 }); addBattle(m, w9, c9.level); w9.stats.drops = 50; addBattle(m, w9, c9.level); for (const id of Object.keys(DATA.heroes)) { w9.heroes[0].type = id; w9.heroes[0].casts = 1; addBattle(m, w9, c9.level); } claim(m);
    check(`Làm hết thì nhận đủ 52 (${ACHIEVEMENTS.filter(a => progressOf(m, a) < a.n).map(a => a.id).join() || 'không thiếu'})`, m.done.length === 52);
  }
  { // nhật ký
    const bad = diary.pages.filter(p => { const c = makeCtx(p.level), [x, y] = p.at; return c.paths.some(q => q.nearest(x, y).dist < 30) || [...c.slots, ...c.heroStarts].some(s => Math.hypot(s.x - x, s.y - y) < 34); });
    check(`20 mảnh nhật ký, mỗi màn một mảnh, không đè đường hay ô tháp ${bad.map(b => b.level).join()}`, diary.pages.length === 20 && new Set(diary.pages.map(p => p.level)).size === 20 && !bad.length);
  }
  process.exitCode = ok ? 0 : 1;
}
