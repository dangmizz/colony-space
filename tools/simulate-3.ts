// Kiểm tra Phase 3 (màn 5–12), chạy cùng lúc với simulate.ts qua `npm run sim`.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeCtx, modsFrom } from '../src/core/data';
import { applyCommand, createWorld, hidden, migrateWorld, snapshot, step, World } from '../src/core/sim';
import { play, randomTeam, Team } from './can-bang';

const LV = [5, 6, 7, 8, 9, 10, 11, 12], TOP = 12;
const sum = (w: World) => ({ win: w.result === 'win', lives: w.lives, wave: w.wave.started, time: Math.round(w.time), react: w.stats.reactions });
if (process.send) {
  // tiến trình con: chơi trọn một màn với nhiều đội
  const level = +process.argv[2], rows: ({ t: Team } & ReturnType<typeof sum>)[] = [];
  // cả 12 đội đầu đều thắng thì thử thêm, tới 24, để chắc là màn không quá dễ chứ không phải trúng đội tốt
  for (let i = 0; i < TOP || (i < TOP * 2 && rows.every(r => r.win)); i++) { const t = randomTeam(level, i); rows.push({ t, ...sum(play(level, t)) }); }
  const best = rows.filter(r => r.win).sort((a, b) => b.lives - a.lives)[0];
  // xây ba tháp rồi bỏ mặc, không nâng, thì phải thua; đội tốt nhất chạy lại phải ra đúng từng byte
  const poor: Team = { ...rows[0].t, slots: Object.fromEntries(Object.entries(rows[0].t.slots).slice(0, 3)) };
  const again = best && snapshot(play(level, best.t)) === snapshot(play(level, best.t));
  process.send({ level, rows, poor: sum(play(level, poor, 1, 84, true)), again, diff: best ? [0, 1, 2, 3].map(d => sum(play(level, best.t, d))) : [] }, () => process.exit(0));
} else {
  let ok = true;
  const check = (name: string, pass: boolean) => { console.log(`${name}: ${pass ? 'đạt' : 'KHÔNG ĐẠT'}`); ok &&= pass; };
  const all: any[] = await Promise.all(LV.map(l => new Promise<any>((done, bad) => { const c = fork(fileURLToPath(import.meta.url), [`${l}`], { execArgv: process.execArgv }); c.on('message', done); c.on('error', bad); c.on('exit', code => { if (code) bad(new Error(`màn ${l} dừng với mã ${code}`)); }); })));
  console.log(`\nMàn 5–12, mỗi màn ${TOP} đội hình ngẫu nhiên, độ khó Lính Dù`);
  for (const r of all) {
    const win = r.rows.filter((x: any) => x.win), b = [...win].sort((a, c) => c.lives - a.lives)[0];
    console.log(`  Màn ${r.level}: thắng ${win.length}/${r.rows.length}, ba tháp không nâng thì ${r.poor.win ? 'vẫn thắng' : `thua đợt ${r.poor.wave}`}. Đội tốt nhất: ${b ? `${b.t.kit.join(', ')} · còn ${b.lives} mạng, ${b.time} giây, ${b.react} Phản Ứng · bốn độ khó: ${r.diff.map((d: any) => d.win ? d.lives : `thua đ${d.wave}`).join(' / ')}` : 'không có'}`);
  }
  check('Màn nào cũng có đội thắng, và không phải đội nào cũng thắng (trừ màn 5)', all.every(r => { const n = r.rows.filter((x: any) => x.win).length; return n > 0 && (n < r.rows.length || r.level === 5); }));
  check('Xây ba tháp rồi bỏ mặc thì thua mọi màn', all.every(r => !r.poor.win));
  check('Tất định màn 5–12', all.every(r => r.again));

  const start = (id: string, o = {}) => { const ctx = makeCtx(id), w = createWorld(ctx, 5, o); w.gold = 1e6; w.lives = 1e6; return { ctx, w }; };
  const go = (w: World, ctx: any, t: number, f?: () => void) => { const end = w.time + t; while (w.time < end && !w.result) { step(w, ctx); f?.(); w.events.length = 0; } };

  { // cổng ở màn 7: đóng lối nào thì địch mới ra không đi lối đó; đóng rồi phải chờ
    const { ctx, w } = start('level7'); const a = applyCommand(w, ctx, { c: 'gate', path: 1 }).ok, b = applyCommand(w, ctx, { c: 'gate', path: 0 }).ok;
    applyCommand(w, ctx, { c: 'callWave' }); const seen = new Set<number>(); go(w, ctx, 14, () => w.enemies.forEach(e => seen.add(e.path)));
    check('Cổng: lối đóng không có địch, địch dồn hai lối kia, phải chờ mới đổi', a && !b && !seen.has(1) && seen.size === 2);
  }
  { // sương ở màn 6
    const { ctx, w } = start('level6'); w.heroes.length = 0; applyCommand(w, ctx, { c: 'callWave' }); let hid = false, vis = false; go(w, ctx, 30, () => w.enemies.forEach(e => { if (hidden(w, ctx, e)) hid = true; else vis = true; }));
    check('Sương: địch khuất trong sương, ra ngoài thì thấy', hid && vis);
  }
  { // cát màn 9 đổi lối sau mỗi 3 đợt; cẩu màn 12 đổi lối và có thời gian chờ
    const { ctx, w } = start('level9'); const used: number[][] = []; for (let i = 0; i < 6; i++) { const s = new Set<number>(); for (let k = 0; k < 90 && !applyCommand(w, ctx, { c: 'callWave' }).ok; k++) go(w, ctx, 0.5); go(w, ctx, 6, () => w.enemies.forEach(e => s.add(e.path))); used.push([...s]); w.wave.spawns = []; w.enemies.length = 0; w.projectiles.length = 0; }
    check('Cát: ba đợt một lối rồi đổi lối', used.slice(0, 3).every(u => u.every(p => p === used[0][0])) && used.slice(3).every(u => u.every(p => p === 1 - used[0][0])));
    const q = start('level12'), r0 = q.w.map.route, c1 = applyCommand(q.w, q.ctx, { c: 'crane' }).ok, c2 = applyCommand(q.w, q.ctx, { c: 'crane' }).ok;
    check('Cẩu: đổi lối, phải chờ mới đổi tiếp', c1 && !c2 && q.w.map.route !== r0);
  }
  { // ô khoá, đèn, gió
    const { ctx, w } = start('level10'); const i = ctx.level.slots.findIndex((s: any) => s.lock), no = applyCommand(w, ctx, { c: 'build', slot: i, type: 'machinegun' }).ok, g0 = w.gold, un = applyCommand(w, ctx, { c: 'unlock', slot: i }).ok, paid = g0 - w.gold, yes = applyCommand(w, ctx, { c: 'build', slot: i, type: 'machinegun' }).ok;
    check('Ô khoá: trả vàng mới xây được', !no && un && yes && paid === (ctx.level.slots[i] as any).lock);
    check('Đèn: bật một lần, tốn vàng', applyCommand(w, ctx, { c: 'lamp', i: 0 }).ok && !applyCommand(w, ctx, { c: 'lamp', i: 0 }).ok && w.map.lamps.includes(0));
  }
  { // gió màn 11: hai đợt đầu lặng, từ đợt 3 mới thổi
    const { ctx, w } = start('level11'), dirs: number[] = []; for (let k = 0; k < 5; k++) { applyCommand(w, ctx, { c: 'callWave' }); dirs.push(w.map.wind); w.wave.phase = 'idle'; w.wave.spawns = []; }
    check(`Gió: lặng hai đợt đầu rồi đổi chiều (${dirs.join(' ')})`, dirs.join() === '0,0,-1,-1,1');
  }
  { // bốn Phản Ứng đều nổ được trong trận thật
    const kinds = new Set<string>();
    for (const [id, kit] of [['level6', ['frozen', 'drone']], ['level9', ['frozen', 'drone', 'tesla', 'lasergun']], ['level10', ['frozen', 'tesla', 'laserbeam', 'shockwave']]] as const) { const { ctx, w } = start(id); ctx.slots.forEach((_, i) => { applyCommand(w, ctx, { c: 'unlock', slot: i }); applyCommand(w, ctx, { c: 'build', slot: i, type: kit[i % kit.length] }); for (let q = 0; q < 3; q++) applyCommand(w, ctx, { c: 'upgrade', slot: i, form: 'b' }); }); for (let k = 0; k < 30 && kinds.size < 4; k++) { applyCommand(w, ctx, { c: 'callWave' }); go(w, ctx, 16, () => w.events.forEach(e => { if (e.k === 'reaction') kinds.add(e.kind); })); } }
    check(`Đủ bốn Phản Ứng (${[...kinds].join(', ')})`, kinds.size === 4);
  }
  { // sáu dạng mới, sáu hero
    let fine = true; const line: string[] = [];
    for (const type of ['laserbeam', 'shockwave', 'tesla']) { const v = [[3, ''], [4, 'a'], [4, 'b']].map(([lv, form]) => { const { ctx, w } = start('level9'); w.heroes.length = 0; applyCommand(w, ctx, { c: 'unlock', slot: 1 }); applyCommand(w, ctx, { c: 'build', slot: 1, type }); const t = w.towers[0]; t.level = lv as number; t.form = form as string; applyCommand(w, ctx, { c: 'callWave' }); w.wave.spawns = Array.from({ length: 16 }, (_, i) => ({ at: i * 1.2, type: 'bogi', path: i % 2 })) as any; let lost = 0; go(w, ctx, 40, () => { for (const e of w.enemies) { if (e.maxHp === 1e5) lost += 1e5 - e.hp; e.maxHp = e.hp = 1e5; } }); return lost / 40; }); line.push(`${type} ${v.map(x => x.toFixed(0)).join(' / ')}`); fine &&= v.every(x => x > 0); }
    check(`Sáu dạng mới đều gây sát thương (cấp 3 / A / B: ${line.join('; ')})`, fine);
    const bad: string[] = [];
    for (const h of ['an', 'vy', 'bao', 'han', 'loi', 'ven']) { const { ctx, w } = start('level12', { team: [h, h === 'an' ? 'vy' : 'an'] }); applyCommand(w, ctx, { c: 'callWave' }); go(w, ctx, 18); const e = w.enemies[0], id = w.heroes.find(q => q.type === h); if (!e || !id) { bad.push(h); continue; } id.ultAt = 0; const hp = w.enemies.reduce((a, q) => a + q.hp, 0); if (!applyCommand(w, ctx, { c: 'ult', hero: id.id, x: e.x, y: e.y }).ok) bad.push(h); go(w, ctx, 5); if (!Number.isFinite(hp)) bad.push(h); }
    check(`Sáu hero đều ra trận và dùng được tuyệt chiêu${bad.length ? ': ' + bad.join() : ''}`, !bad.length);
  }
  { // lưu giữa trận boss rồi đọc lại
    for (const id of ['level8', 'level12']) {
      const run = (cut: boolean) => { const ctx = makeCtx(id, modsFrom(['ongngam', 'conghuong'])); let w = createWorld(ctx, 11); w.gold = 1e5; w.lives = 1e5; for (let i = 0; i < 6; i++) { applyCommand(w, ctx, { c: 'unlock', slot: i }); applyCommand(w, ctx, { c: 'build', slot: i, type: ['tesla', 'laserbeam', 'shockwave', 'frozen'].filter(t => ctx.level.towers.includes(t))[i % 3] }); }
        for (let k = 0; k < ctx.level.waves.length && !w.result; k++) { applyCommand(w, ctx, { c: 'callWave' }); for (let i = 0; i < 240; i++) { step(w, ctx); w.events.length = 0; if (cut && i === 100) w = JSON.parse(snapshot(w)); } } for (let i = 0; i < 1500; i++) { step(w, ctx); w.events.length = 0; } return snapshot(w); };
      check(`Lưu giữa trận rồi đọc lại (${id}, có boss)`, run(false) === run(true));
    }
    // bản lưu trận Phase 2 (v6) mở được và chơi tiếp
    const { ctx, w } = start('level4'); applyCommand(w, ctx, { c: 'callWave' }); go(w, ctx, 8); const old: any = JSON.parse(snapshot(w)); old.v = 6; delete old.map; delete old.kit; delete old.diff; delete old.team;
    const m = migrateWorld(old); let died = ''; try { go(m, ctx, 30); applyCommand(m, ctx, { c: 'build', slot: 0, type: 'machinegun' }); go(m, ctx, 5); } catch (e) { died = String(e); }
    check(`Trận lưu từ Phase 2 (v6) vẫn chạy tiếp ${died}`, m.v === 11 && !died && m.towers.length === 1 && !!m.map);
  }
  if (!ok) process.exitCode = 1;
}
