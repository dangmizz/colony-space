// Kiểm tra Phase 4 (màn 13–20), chạy cùng lúc với hai bộ kia qua `npm run sim`.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DATA, makeCtx, modsFrom } from '../src/core/data';
import { alleyHeld, applyCommand, createWorld, migrateWorld, snapshot, step, World } from '../src/core/sim';
import story from '../src/data/story.json';
import { play, randomTeam, Team } from './can-bang';

const LV = [13, 14, 15, 16, 17, 18, 19, 20], TOP = 14;
const sum = (w: World) => ({ win: w.result === 'win', lives: w.lives, wave: w.wave.started, time: Math.round(w.time) });
if (process.send) {
  const level = +process.argv[2], rows = [];
  for (let i = 0; i < TOP; i++) { const t = randomTeam(level, i); rows.push({ t, ...sum(play(level, t)) }); }
  const best = rows.filter(r => r.win).sort((a, b) => b.lives - a.lives)[0];
  const poor: Team = { ...rows[0].t, slots: Object.fromEntries(Object.entries(rows[0].t.slots).slice(0, 3)) };
  const again = best && snapshot(play(level, best.t)) === snapshot(play(level, best.t));
  process.send({ level, rows, poor: sum(play(level, poor, 1, 84, true)), again }, () => process.exit(0));
} else {
  let ok = true;
  const check = (name: string, pass: boolean) => { console.log(`${name}: ${pass ? 'đạt' : 'KHÔNG ĐẠT'}`); ok &&= pass; };
  const all: any[] = await Promise.all(LV.map(l => new Promise<any>((done, bad) => { const c = fork(fileURLToPath(import.meta.url), [`${l}`], { execArgv: process.execArgv }); c.on('message', done); c.on('error', bad); c.on('exit', code => { if (code) bad(new Error(`Màn ${l} lỗi`)); }); })));
  console.log(`\nMàn 13–20, mỗi màn ${TOP} đội hình ngẫu nhiên, độ khó Lính Dù`);
  for (const r of all) { const win = r.rows.filter((x: any) => x.win), b = [...win].sort((a, c) => c.lives - a.lives)[0]; console.log(`  Màn ${r.level}: thắng ${win.length}/${TOP}, ba tháp không nâng thì ${r.poor.win ? 'vẫn thắng' : `thua đợt ${r.poor.wave}`}${b ? `. Đội tốt nhất còn ${b.lives} mạng, ${b.time} giây` : ''}`); }
  check('Màn nào cũng có đội thắng', all.every(r => r.rows.some((x: any) => x.win)));
  check('Xây ba tháp rồi bỏ mặc thì thua mọi màn 13–20', all.every(r => !r.poor.win));
  check('Tất định màn 13–20', all.every(r => r.again));

  type C = ReturnType<typeof makeCtx>;
  const start = (id: string, o = {}) => { const ctx = makeCtx(id), w = createWorld(ctx, 5, o); w.gold = 1e6; w.lives = 1e6; return { ctx, w }; };
  const go = (w: World, ctx: C, t: number, f?: (ev: World['events']) => void) => { const end = w.time + t; while (w.time < end && !w.result) { step(w, ctx); f?.(w.events); w.events.length = 0; } };
  const call = (w: World, ctx: C) => { for (let k = 0; k < 400 && !applyCommand(w, ctx, { c: 'callWave' }).ok; k++) { for (const e of w.enemies) e.hp = Math.min(e.hp, 0.01); go(w, ctx, 0.5); w.enemies.length = 0; } };
  const spawn = (w: World, ctx: C, type: string, path: number, n = 1) => { for (let i = 0; i < n; i++) w.wave.spawns.push({ at: w.time + i * 0.1, type, path }); go(w, ctx, n * 0.1 + 0.3); return w.enemies.filter(e => e.type === type); };

  { // mặt trận mở dần
    const { ctx, w } = start('level14'), i = ctx.level.slots.findIndex(s => s.stage), before = applyCommand(w, ctx, { c: 'build', slot: i, type: 'machinegun' }).ok, ev = new Set<string>();
    for (let k = 0; k < 8; k++) { call(w, ctx); go(w, ctx, 1, e => e.forEach(x => ev.add(x.k))); }
    check('Băng nứt: ô bên lối mới khoá tới đợt 8, có báo trước một đợt', i >= 0 && !before && w.map.stage === 1 && ev.has('stage') && applyCommand(w, ctx, { c: 'build', slot: i, type: 'machinegun' }).ok);
    const used = LV.filter(l => makeCtx(`level${l}`).level.stages).map(l => makeCtx(`level${l}`).level);
    check('Không địch nào đi lối chưa mở', used.every(L => L.waves.every((g, k) => g.every(x => !L.stages!.some(s => s.path === (x.path ?? 0) && k + 1 < s.wave)))));
  }
  { // tàu cán
    const { ctx, w } = start('level15'); call(w, ctx); let warn = -1, hit = -1, hurt = false;
    const R = ctx.level.rail!, [x, y] = R.from, [tx, ty] = R.to, l = Math.hypot(tx - x, ty - y), off = (o: { x: number; y: number }) => Math.abs((o.x - x) * (ty - y) - (o.y - y) * (tx - x)) / l;
    const p = ctx.paths[0]; let d = 0; while (d < p.length && off(p.at(d)) > 4) d += 3;
    go(w, ctx, R.first - 1); const [e] = spawn(w, ctx, 'xetangco', 0); e.dist = d; e.x = p.at(d).x; e.y = p.at(d).y; e.stunUntil = w.time + 60; let horns = 0, runs = 0;
    go(w, ctx, 8, ev => ev.forEach(q => { if (q.k === 'railWarn') { warn = w.time; horns++; } if (q.k === 'rail') { hit = w.time; runs++; } })); hurt = e.hp < e.maxHp;
    if (warn < 0) go(w, ctx, R.every + 2, ev => ev.forEach(q => { if (q.k === 'railWarn') warn = w.time; if (q.k === 'rail') hit = w.time; }));
    check('Tàu chạy qua: còi trước khi tới, địch đứng trên ray bị thương', hurt && hit > 0 && warn !== -1 && horns <= 1 && runs === 1);
  }
  { // đoàn tàu năm toa
    const { ctx, w } = start('level16'); w.heroes.length = 0; spawn(w, ctx, 'tau1', 0); go(w, ctx, 20); const c = w.enemies.filter(e => ctx.enemies[e.type].car).sort((a, b) => b.dist - a.dist), gaps = c.slice(1).map((e, i) => c[i].dist - e.dist);
    check('Đoàn tàu: đủ năm toa, nối đuôi nhau', c.length === 5 && gaps.every(g => g > 30 && g < 90));
    c[1].hp = 0; go(w, ctx, 14); const c2 = w.enemies.filter(e => ctx.enemies[e.type].car && e.hp > 0); check('Đoàn tàu: mất một toa thì các toa sau vẫn chạy tiếp', c2.length === 4 && c2.every(e => e.dist > 300));
  }
  { // hẻm tắt
    const run = (hold: boolean) => { const { ctx, w } = start('level17'); const A = ctx.level.alley!; if (hold) applyCommand(w, ctx, { c: 'moveHero', hero: w.heroes[0].id, x: A.x, y: A.y }); else w.heroes.length = 0; go(w, ctx, 9); const held = alleyHeld(w, ctx), es = spawn(w, ctx, 'dronekhien', 0, 1).concat(spawn(w, ctx, 'chuotmay', 0, 4)); if (hold) w.heroes[0].hp = w.heroes[0].maxHp = 1e9; const seen = new Set<number>(); go(w, ctx, 14, () => es.forEach(e => { if (e.type === 'chuotmay') seen.add(e.path); })); return [held, seen.has(1)]; };
    const [h0, s0] = run(false), [h1, s1] = run(true); check('Hẻm: bỏ trống thì địch lẻn đường tắt, có người đứng thì không', !h0 && s0 && h1 && !s1);
  }
  { // mưa axit
    const { ctx, w } = start('level18'), rain: boolean[] = []; for (let k = 0; k < 5; k++) { call(w, ctx); go(w, ctx, 0.3); rain.push(w.map.rain); } check(`Mưa axit tới rồi tạnh theo đợt (${rain.map(r => r ? 'mưa' : 'tạnh').join(', ')})`, rain.includes(true) && rain.includes(false));
  }
  { // xà lan hai bờ
    const { ctx, w } = start('level19'); check('Xà lan có ô riêng và đổi chỗ sau 3 đợt', ctx.slotAlt.some(Boolean) && (() => { const b = w.barge; for (let k = 0; k < 4; k++) { call(w, ctx); go(w, ctx, 0.3); } return w.barge !== b; })());
  }
  { // Tổng Quản ba giai đoạn, viện binh theo vùng
    const { ctx, w } = start('level20', { aid: [1, 2, 3, 4] }), ph: number[] = [], aid: number[] = []; w.heroes.forEach(h => { h.hp = h.maxHp = 1e9; }); const [b] = spawn(w, ctx, 'tongquan', 0);
    const see = (ev: World['events']) => ev.forEach(e => { if (e.k === 'phase') ph.push(e.phase); if (e.k === 'aid') aid.push(e.chapter); });
    go(w, ctx, 6, see); const calls = w.enemies.length > 1; b.hp = b.maxHp * 0.6; go(w, ctx, 4, see); const sh = b.shield > 0; b.shield = 0; b.hp = b.maxHp * 0.3; go(w, ctx, 20, see);
    check(`Tổng Quản: qua đủ ba giai đoạn (${ph.join()}), có khiên ở giai đoạn 2, viện binh ${aid.join()}`, ph.join() === '1,2' && sh && aid.join() === '1,2,3,4'); void calls;
    const q = start('level20'), [c] = spawn(q.w, q.ctx, 'tongquan', 0), none: number[] = []; c.hp = c.maxHp * 0.6; go(q.w, q.ctx, 1); c.shield = 0; c.hp = c.maxHp * 0.3; go(q.w, q.ctx, 20, ev => ev.forEach(e => { if (e.k === 'aid') none.push(1); })); check('Chưa đủ sao thì không có viện binh', !none.length);
  }
  { // Quang, Chập
    const bad: string[] = [];
    for (const h of ['quang', 'chap']) { const { ctx, w } = start('level20', { team: [h, 'an'] }), ev = new Set<string>(); const me = w.heroes.find(q => q.type === h)!; applyCommand(w, ctx, { c: 'build', slot: 0, type: 'machinegun' }); const es = spawn(w, ctx, 'robotkhien', 0, 6); es.forEach(e => { e.dist = ctx.paths[0].nearest(me.x, me.y).along - 30; }); go(w, ctx, 16, e => e.forEach(x => ev.add(x.k)));
      const e = w.enemies[0], u = applyCommand(w, ctx, { c: 'ult', hero: me.id, x: (e?.x ?? me.x) + 40, y: e?.y ?? me.y }).ok; const need = h === 'quang' ? ['slash'] : ['mini', 'miniShot']; if (!u || need.some(k => !ev.has(k))) bad.push(`${h} (${u ? '' : 'không tung được, '}${[...ev].join(' ')})`); }
    check(`Quang và Chập ra trận, dùng được kỹ năng và tuyệt chiêu ${bad.join()}`, !bad.length);
  }
  { // lưu giữa trận rồi đọc lại
    const same = LV.map(l => { const run = (cut: boolean) => { const ctx = makeCtx(`level${l}`, modsFrom(['ongngam', 'conghuong'])); let w = createWorld(ctx, 11, { aid: [1, 2] }); w.gold = 1e5; w.lives = 1e5; const t = ctx.level.towers; ctx.slots.forEach((_, i) => { applyCommand(w, ctx, { c: 'unlock', slot: i }); applyCommand(w, ctx, { c: 'build', slot: i, type: t[i % t.length] }); }); for (let k = 0; k < ctx.level.waves.length && !w.result; k++) { applyCommand(w, ctx, { c: 'callWave' }); for (let i = 0; i < 300; i++) { step(w, ctx); w.events.length = 0; if (cut && i === 120) w = JSON.parse(snapshot(w)); } } return snapshot(w); }; return run(false) === run(true); });
    check(`Lưu giữa trận rồi đọc lại, màn 13–20 ${same.every(Boolean) ? '' : LV.filter((_, i) => !same[i]).join()}`, same.every(Boolean));
    const { ctx, w } = start('level12'); applyCommand(w, ctx, { c: 'callWave' }); go(w, ctx, 8); const old: any = JSON.parse(snapshot(w)); old.v = 7; delete old.aid; for (const k of ['stage', 'railAt', 'rain', 'aid']) delete old.map[k];
    const m = migrateWorld(old); let died = ''; try { go(m, ctx, 40); } catch (e) { died = String(e); } check(`Trận lưu từ Phase 3 (v7) vẫn chạy tiếp ${died}`, m.v === 11 && !died);
  }
  { // truyện liền mạch
    const S = story as any, ids = Array.from({ length: 20 }, (_, i) => `level${i + 1}`);
    check('Truyện: đủ thoại trước và sau 20 màn, ba lời của boss cuối, hai cái kết', ids.every(i => S.levels[i]?.before?.length >= 2 && S.levels[i]?.after?.length >= 1) && S.levels.level20.phases.length === 2 && S.ending.true.length === 4 && S.ending.open.length === 4);
    // lời trong trận: đúng mốc có thật, đủ ngắn để đọc trong lúc đánh, người nói có tên
    const bad: string[] = [], need: Record<string, string> = { barge: 'bargeEvery', bargeGo: 'bargeEvery', turbine: 'turbine', gate: 'gates', sand: 'shift', lamp: 'lamps', wind: 'wind', crane: 'crane', train: 'rail', alley: 'alley', 'rain:on': 'rain', 'rain:off': 'rain', boss: 'boss', husk: 'boss', reap: 'boss', jam: 'boss', spore: 'boss', barrack: 'towers' };
    for (const i of ids) {
      const T = S.levels[i], L = DATA.levels[i] as any, say = (at: string, lines: { who: string; text: string }[], max: number) => { for (const l of lines) if (!S.speakers[l.who] || l.text.length > max) bad.push(`${i}.${at}: ${l.text}`); };
      for (const k of ['before', 'after', 'join', 'bossStory']) say(k, T[k] ?? [], k === 'before' || k === 'after' ? 250 : 130); for (const p of T.phases ?? []) say('phases', p, 130); say('lose', T.lose ?? [], 105); say('replay', T.replay ?? [], 115);
      if (T.lose?.length !== 1 || !T.replay?.length) bad.push(`${i} thiếu lời thua hoặc chơi lại`);
      for (const [k, lines] of Object.entries<any>(T.radio)) { say(k, lines, 115); const [m, n] = k.split(':'); if (m === 'wave' ? +n < 1 || +n > L.waves.length : m === 'stage' ? !L.stages?.[+n] : m === 'aid' ? !L.finale : !need[k] || !L[need[k]]) bad.push(`${i} mốc ${k}`); }
    }
    for (const p of [S.comic, ...Object.values<any>(S.chapters), S.ending.true, S.ending.open]) if (p.length > 4 || p.some((f: any) => f.line.split('\n').length > 3)) bad.push('truyện tranh quá dài');
    check(`Truyện: lời trong trận đúng mốc, vừa khung, có tên người nói ${bad.slice(0, 5).join(' | ')}`, !bad.length);
  }
  if (!ok) process.exitCode = 1;
}
