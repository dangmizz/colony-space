// Máy chơi thử màn 1 và 2 với nhiều đội hình, ngoài trình duyệt.
// npm run sim

import { makeCtx, modsFrom, nearestOnPaths } from '../src/core/data';
import { applyCommand, createWorld, dropReady, migrateWorld, snapshot, step, towerAt, World } from '../src/core/sim';

interface Plan { name: string; builds: { slot: number; type: string }[]; upgrade: boolean; drop?: boolean; heroes?: { hero: number; x: number; y: number }[] }

const level1: Plan[] = [
  { name: 'Thiên về Barrack', upgrade: true, builds: [
    { slot: 3, type: 'barrack' }, { slot: 4, type: 'barrack' }, { slot: 2, type: 'machinegun' },
    { slot: 5, type: 'barrack' }, { slot: 1, type: 'machinegun' }, { slot: 6, type: 'barrack' } ] },
  { name: 'Súng Máy + Barrack', upgrade: true, builds: [
    { slot: 3, type: 'machinegun' }, { slot: 4, type: 'barrack' }, { slot: 2, type: 'machinegun' },
    { slot: 5, type: 'machinegun' }, { slot: 1, type: 'barrack' }, { slot: 6, type: 'machinegun' }, { slot: 0, type: 'machinegun' } ] },
  { name: 'Chỉ Súng Máy', upgrade: true, builds: [3, 4, 2, 5, 1, 6, 0].map(slot => ({ slot, type: 'machinegun' })) },
  { name: 'Súng Máy, có Thả Dù', upgrade: true, drop: true, builds: [3, 4, 2, 5, 1, 6, 0].map(slot => ({ slot, type: 'machinegun' })) },
  { name: 'Xây đúng 1 tháp', upgrade: false, builds: [{ slot: 3, type: 'machinegun' }] },
];

// Màn 2: ô 0..7; ô 7 là xà lan. An giữ lối trên (đường 0), Vy giữ lối dưới (đường 1).
const level2: Plan[] = [
  { name: 'Băng + drone chỗ nhập', upgrade: true, builds: [
    { slot: 3, type: 'frozen' }, { slot: 1, type: 'drone' }, { slot: 4, type: 'drone' }, { slot: 5, type: 'frozen' },
    { slot: 0, type: 'machinegun' }, { slot: 2, type: 'machinegun' }, { slot: 6, type: 'drone' } ] },
  { name: 'Hai hero giữ hai đầu', upgrade: true, heroes: [{ hero: 0, x: 120, y: 139 }, { hero: 1, x: 130, y: 248 }], builds: [
    { slot: 0, type: 'machinegun' }, { slot: 2, type: 'barrack' }, { slot: 3, type: 'machinegun' }, { slot: 1, type: 'machinegun' },
    { slot: 4, type: 'barrack' }, { slot: 5, type: 'machinegun' }, { slot: 6, type: 'machinegun' } ] },
  { name: 'Súng Máy + Barrack', upgrade: true, builds: [
    { slot: 3, type: 'machinegun' }, { slot: 1, type: 'machinegun' }, { slot: 4, type: 'barrack' }, { slot: 0, type: 'machinegun' },
    { slot: 2, type: 'machinegun' }, { slot: 5, type: 'machinegun' }, { slot: 6, type: 'machinegun' } ] },
  { name: 'Xây đúng 2 tháp', upgrade: false, builds: [{ slot: 3, type: 'machinegun' }, { slot: 1, type: 'machinegun' }] },
];

function run(levelId: string, plan: Plan, seed = 84): World {
  const ctx = makeCtx(levelId);
  const w = createWorld(ctx, seed);
  let i = 0;
  let placed = false;
  while (!w.result && w.tick < 30 * 60 * 30) {
    if (!placed && plan.heroes) { for (const h of plan.heroes) applyCommand(w, ctx, { c: 'moveHero', hero: w.heroes[h.hero].id, x: h.x, y: h.y }); placed = true; }
    if (w.wave.phase === 'idle') applyCommand(w, ctx, { c: 'callWave' });
    while (i < plan.builds.length && applyCommand(w, ctx, { c: 'build', ...plan.builds[i] }).ok) i++;
    if (i >= plan.builds.length && plan.upgrade) for (const b of plan.builds) if (towerAt(w, b.slot)) applyCommand(w, ctx, { c: 'upgrade', slot: b.slot });
    if (plan.drop && dropReady(w, ctx)) {
      // thả lính trước con địch đi xa nhất
      const lead = [...w.enemies].sort((a, b) => b.dist - a.dist)[0];
      if (lead) { const p = ctx.paths[lead.path].at(lead.dist + 40); applyCommand(w, ctx, { c: 'drop', x: p.x, y: p.y }); }
    }
    step(w, ctx);
    w.events.length = 0;
  }
  return w;
}

function report(levelId: string, plans: Plan[]) {
  console.log(`\n${levelId === 'level1' ? 'Màn 1 Bãi Đáp Số 1 (chỉ An)' : 'Màn 2 Kênh Cạn (An + Vy)'}, không gọi đợt sớm, hạt giống 84`);
  for (const p of plans) {
    const w = run(levelId, p);
    const res = w.result === 'win' ? `Thắng, còn ${w.lives} mạng` : w.result === 'lose' ? `Thua ở đợt ${w.wave.started}` : 'Chưa xong';
    console.log(`  ${p.name.padEnd(24)} ${res.padEnd(20)} ${Math.round(w.time)} giây, hạ ${w.stats.kills}, lọt ${w.stats.leaked}, Vỡ Vụn ${w.stats.reactions}, vàng dư ${w.gold}`);
  }
}

report('level1', level1);
report('level2', level2);

let ok = true;
const check = (name: string, pass: boolean) => { console.log(`${name}: ${pass ? 'đạt' : 'KHÔNG ĐẠT'}`); ok &&= pass; };
console.log('');

// Tất định: chạy hai lần cùng đầu vào phải ra cùng trạng thái.
check('Tất định màn 1', snapshot(run('level1', level1[1])) === snapshot(run('level1', level1[1])));
check('Tất định màn 2', snapshot(run('level2', level2[0])) === snapshot(run('level2', level2[0])));

// Lưu giữa trận rồi đọc lại, chạy tiếp, so với chạy liền (màn 2: có xà lan, hai đường, Phản Ứng).
for (const levelId of ['level1', 'level2']) {
  const ctx = makeCtx(levelId);
  const drive = (w: World, untilTick: number) => {
    while (!w.result && w.tick < untilTick) {
      if (w.wave.phase === 'idle') applyCommand(w, ctx, { c: 'callWave' });
      for (const [s, type] of [[3, levelId === 'level2' ? 'frozen' : 'machinegun'], [1, levelId === 'level2' ? 'drone' : 'barrack'], [4, 'machinegun']] as const)
        if (!towerAt(w, s)) applyCommand(w, ctx, { c: 'build', slot: s, type });
      if (dropReady(w, ctx) && w.enemies[0]) applyCommand(w, ctx, { c: 'drop', x: w.enemies[0].x, y: w.enemies[0].y });
      step(w, ctx); w.events.length = 0;
    }
  };
  const full = createWorld(ctx, 7); drive(full, 9000);
  const part = createWorld(ctx, 7); drive(part, 2500);
  const restored: World = JSON.parse(snapshot(part)); drive(restored, 9000);
  check(`Lưu giữa trận rồi đọc lại (${levelId})`, snapshot(full) === snapshot(restored));
}

// Bản lưu trận Phase 0 (v1) vẫn đọc được.
{
  const ctx = makeCtx('level1');
  const w: any = JSON.parse(snapshot(createWorld(ctx, 3)));
  w.v = 1; delete w.mods; delete w.paras; delete w.drop; delete w.barge;
  const m = migrateWorld(w);
  for (let i = 0; i < 300; i++) { if (m.wave.phase === 'idle') applyCommand(m, ctx, { c: 'callWave' }); step(m, ctx); }
  check('Trận lưu từ Phase 0 vẫn chạy tiếp', m.v === 3 && m.enemies.length > 0);
}

// Bản lưu trận Phase 1 (v2) có Tháp Pháo và đường cũ: mở được, thành Tháp Drone, chạy tiếp tới hết.
{
  const ctx = makeCtx('level2');
  const w: any = createWorld(ctx, 3);
  applyCommand(w, ctx, { c: 'build', slot: 1, type: 'drone' }); applyCommand(w, ctx, { c: 'callWave' });
  for (let i = 0; i < 400; i++) step(w, ctx);
  const old: any = JSON.parse(snapshot(w));
  old.v = 2; old.towers[0].type = 'cannon'; old.towers[0].rally = { x: 372, y: 225 }; old.heroes[0].x = 300; old.heroes[0].y = 160;
  const m = migrateWorld(old);
  for (let i = 0; i < 600; i++) step(m, ctx);
  check('Trận lưu từ Phase 1 có Tháp Pháo vẫn chạy tiếp', m.v === 3 && m.towers[0].type === 'drone' && m.stats.kills > 0);
}

// Nâng cấp ngoài trận có tác dụng.
{
  const mods = modsFrom(['ongngam', 'giapday', 'themghe', 'conghuong']);
  const ctx = makeCtx('level2', mods);
  const w = createWorld(ctx, 1);
  const n = nearestOnPaths(ctx, 300, 230);
  applyCommand(w, ctx, { c: 'drop', x: n.x, y: n.y });
  check('Nâng cấp: máu hero +10%, Thả Dù 3 lính', w.heroes[0].maxHp === 275 && w.paras.length === 3 && Math.abs(mods.towerRange - 0.05) < 1e-9);
}

// Mã lưu: xuất rồi dán lại phải ra đúng tiến trình; mã sửa tay phải bị từ chối.
{
  const { exportCode, importCode, migrateMeta } = await import('../src/save/save');
  const m = migrateMeta({ v: 2, plays: 5, wins: 3, bestLives: 19, settings: { speed: 2 }, levels: { level1: { stars: 3, bestLives: 20, wins: 1 } }, upgrades: ['ongngam'] });
  const code = exportCode(m);
  const back = importCode(code);
  const bad = importCode(code.slice(0, -4) + 'AAAA');
  check('Mã lưu xuất/nhập', JSON.stringify(back) === JSON.stringify(m) && bad === null);
  const old = migrateMeta({ v: 1, plays: 2, wins: 1, bestLives: 17, settings: { speed: 2 } });
  check('Bản lưu Phase 0 (v1) mở được', old.v === 2 && old.plays === 2 && old.settings.speed === 2 && old.seenIntro === false && old.upgrades.length === 0);
  check('Bản lưu thiếu trường vẫn mở', migrateMeta({ wins: 1 }).settings.speed === 1 && migrateMeta(null).v === 2);
}

if (!ok) process.exitCode = 1;
