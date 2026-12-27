// Máy chơi thử màn 1 tới 4 với nhiều đội hình, ngoài trình duyệt.
// npm run sim

import { makeCtx, modsFrom, nearestOnPaths } from '../src/core/data';
import { applyCommand, createWorld, dropReady, migrateWorld, snapshot, step, towerAt, World } from '../src/core/sim';

interface Plan { name: string; builds: { slot: number; type: string }[]; upgrade: boolean; drop?: boolean; turbine?: boolean; jam?: boolean; form?: string; ult?: boolean; quiet?: boolean; heroes?: { hero: number; x: number; y: number }[] }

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
  { name: 'Hai hero giữ hai đầu', upgrade: true, heroes: [{ hero: 0, x: 120, y: 167 }, { hero: 1, x: 110, y: 260 }], builds: [
    { slot: 0, type: 'machinegun' }, { slot: 2, type: 'barrack' }, { slot: 3, type: 'machinegun' }, { slot: 1, type: 'machinegun' },
    { slot: 4, type: 'barrack' }, { slot: 5, type: 'machinegun' }, { slot: 6, type: 'machinegun' } ] },
  { name: 'Súng Máy + Barrack', upgrade: true, builds: [
    { slot: 3, type: 'machinegun' }, { slot: 1, type: 'machinegun' }, { slot: 4, type: 'barrack' }, { slot: 0, type: 'machinegun' },
    { slot: 2, type: 'machinegun' }, { slot: 5, type: 'machinegun' }, { slot: 6, type: 'machinegun' } ] },
  { name: 'Xây đúng 2 tháp', upgrade: false, builds: [{ slot: 3, type: 'machinegun' }, { slot: 1, type: 'machinegun' }] },
];

const seq = (type: Record<number, string>, order: number[]) => order.map(slot => ({ slot, type: type[slot] }));
const level3: Plan[] = [
  { name: 'Laser bắn xa', upgrade: true, builds: seq({ 1: 'lasergun', 3: 'machinegun', 4: 'lasergun', 2: 'lasergun', 0: 'machinegun', 5: 'lasergun', 7: 'machinegun' }, [1, 3, 4, 2, 0, 5, 7]) },
  { name: 'Làm chậm, canh tuabin', upgrade: true, turbine: true, builds: seq({ 2: 'frozen', 5: 'drone', 4: 'drone', 1: 'machinegun', 3: 'machinegun', 7: 'frozen', 0: 'drone' }, [2, 5, 4, 1, 3, 7, 0]) },
  { name: 'Súng Máy + Barrack', upgrade: true, builds: seq({ 1: 'machinegun', 3: 'machinegun', 4: 'machinegun', 2: 'barrack', 5: 'machinegun', 0: 'machinegun', 7: 'machinegun' }, [1, 3, 4, 2, 5, 0, 7]) },
  { name: 'Xây đúng 3 tháp', upgrade: false, builds: seq({ 1: 'machinegun', 4: 'machinegun', 3: 'machinegun' }, [1, 4, 3]) },
];
const level4: Plan[] = [
  { name: 'Laser dồn boss', upgrade: true, jam: true, builds: seq({ 2: 'lasergun', 0: 'machinegun', 5: 'lasergun', 6: 'machinegun', 7: 'lasergun', 3: 'machinegun', 1: 'machinegun' }, [2, 0, 5, 6, 7, 3, 1]) },
  { name: 'Barrack và Súng Máy', upgrade: true, jam: true, ult: true, form: 'b', builds: seq({ 0: 'machinegun', 2: 'machinegun', 5: 'barrack', 3: 'machinegun', 6: 'machinegun', 7: 'machinegun', 1: 'machinegun' }, [0, 2, 5, 3, 6, 7, 1]) },
  { name: 'Băng + drone, không kẹt', upgrade: true, ult: true, builds: seq({ 0: 'machinegun', 2: 'frozen', 5: 'drone', 7: 'drone', 3: 'machinegun', 6: 'drone', 1: 'machinegun' }, [0, 2, 5, 7, 3, 6, 1]) },
  { name: 'Xây đúng 3 tháp', upgrade: false, builds: seq({ 0: 'machinegun', 2: 'machinegun', 5: 'machinegun' }, [0, 2, 5]) },
];
const NAMES: Record<string, string> = { level1: 'Màn 1 Bãi Đáp Số 1 (chỉ An)', level2: 'Màn 2 Kênh Cạn (An + Vy)', level3: 'Màn 3 Đồng Tuabin (An + Vy)', level4: 'Màn 4 Nhà Máy Muối (An + Vy, Bảo từ đợt 6)' };

function run(levelId: string, plan: Plan, seed = 84, hpMult = 1): World {
  const ctx = makeCtx(levelId);
  const w = createWorld(ctx, seed, { hpMult });
  let i = 0;
  let placed = false;
  while (!w.result && w.tick < 30 * 60 * 30) {
    if (!placed && plan.heroes) { for (const h of plan.heroes) applyCommand(w, ctx, { c: 'moveHero', hero: w.heroes[h.hero].id, x: h.x, y: h.y }); placed = true; }
    if (w.wave.phase === 'idle') applyCommand(w, ctx, { c: 'callWave' });
    while (i < plan.builds.length && applyCommand(w, ctx, { c: 'build', ...plan.builds[i] }).ok) i++;
    if (i >= plan.builds.length && plan.upgrade) for (const b of plan.builds) {
      const t = towerAt(w, b.slot);
      if (!t) continue;
      applyCommand(w, ctx, { c: 'upgrade', slot: b.slot, form: plan.form ?? 'a' });
      if (t.level > 3) for (const i of [0, 1]) applyCommand(w, ctx, { c: 'skill', slot: b.slot, i });
    }
    if (plan.ult && w.enemies.length >= 5) for (const h of w.heroes) if (w.time >= h.ultAt) { const e = [...w.enemies].sort((a, b) => b.dist - a.dist)[0]; applyCommand(w, ctx, { c: 'ult', hero: h.id, x: e.x, y: e.y }); }
    if (plan.drop && dropReady(w, ctx)) {
      // thả lính trước con địch đi xa nhất
      const lead = [...w.enemies].sort((a, b) => b.dist - a.dist)[0];
      if (lead) { const p = ctx.paths[lead.path].at(lead.dist + 40); applyCommand(w, ctx, { c: 'drop', x: p.x, y: p.y }); }
    }
    const T = ctx.level.turbine;
    if (plan.turbine && T && w.enemies.filter(e => Math.hypot(e.x - T.cx, e.y - T.cy) < T.radius * 0.8).length >= 2) applyCommand(w, ctx, { c: 'turbine' });
    if (plan.jam) applyCommand(w, ctx, { c: 'jam' });
    step(w, ctx);
    w.events.length = 0;
  }
  return w;
}

function report(levelId: string, plans: Plan[]) {
  console.log(`\n${NAMES[levelId]}, không gọi đợt sớm, hạt giống 84`);
  for (const p of plans) {
    const w = run(levelId, p);
    const res = w.result === 'win' ? `Thắng, còn ${w.lives} mạng` : w.result === 'lose' ? `Thua ở đợt ${w.wave.started}` : 'Chưa xong';
    console.log(`  ${p.name.padEnd(24)} ${res.padEnd(20)} ${Math.round(w.time)} giây, hạ ${w.stats.kills}, lọt ${w.stats.leaked}, Phản Ứng ${w.stats.reactions}, vàng dư ${w.gold}`);
  }
}

report('level1', level1);
report('level2', level2);
report('level3', level3);
report('level4', level4);

let ok = true;
const check = (name: string, pass: boolean) => { console.log(`${name}: ${pass ? 'đạt' : 'KHÔNG ĐẠT'}`); ok &&= pass; };
console.log('');

check('Tất định màn 3', snapshot(run('level3', level3[0])) === snapshot(run('level3', level3[0])));
check('Tất định màn 4', snapshot(run('level4', level4[0])) === snapshot(run('level4', level4[0])));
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
  check('Trận lưu từ Phase 0 vẫn chạy tiếp', m.v === 11 && m.enemies.length > 0);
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
  check('Trận lưu từ Phase 1 có Tháp Pháo vẫn chạy tiếp', m.v === 11 && m.towers[0].type === 'drone' && m.stats.kills > 0);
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
  const { exportCode, importCode, migrateMeta, SAVE_VERSION } = await import('../src/save/save');
  const m = migrateMeta({ v: 2, plays: 5, wins: 3, bestLives: 19, settings: { speed: 2 }, levels: { level1: { stars: 3, bestLives: 20, wins: 1 } }, upgrades: ['ongngam'] });
  const code = exportCode(m);
  const back = importCode(code);
  const bad = importCode(code.slice(0, -4) + 'AAAA');
  check('Mã lưu xuất/nhập', JSON.stringify(back) === JSON.stringify(m) && bad === null);
  const old = migrateMeta({ v: 1, plays: 2, wins: 1, bestLives: 17, settings: { speed: 2 } });
  check('Bản lưu Phase 0 (v1) mở được', old.v === SAVE_VERSION && old.plays === 2 && old.settings.speed === 2 && old.seenIntro === false && old.upgrades.length === 0);
  check('Bản lưu thiếu trường vẫn mở', migrateMeta({ wins: 1 }).settings.speed === 1 && migrateMeta(null).v === SAVE_VERSION);
}

// Cấp 4: mỗi dạng của 5 tháp đều hạ được địch, và mạnh hơn hẳn cấp 3 cùng chỗ.
{
  const dps = (type: string, level: number, form = '', skills = [0, 0], enemy = 'bogi') => {
    const ctx = makeCtx('level3'); const w = createWorld(ctx, 5);
    w.gold = 1e6; w.heroes.length = 0; w.lives = 1e9;
    applyCommand(w, ctx, { c: 'build', slot: 1, type });
    const t = w.towers[0]; t.level = level; t.form = form; t.skills = skills;
    applyCommand(w, ctx, { c: 'callWave' }); w.wave.spawns = [];
    for (let i = 0; i < 16; i++) w.wave.spawns.push({ at: i * 1.2, type: enemy, path: 0 });
    const HP = 1e5; let lost = 0;
    // đầy máu lại sau mỗi nhịp, cộng phần vừa mất: con lọt lưới hay con sắp chết không làm sai số
    while (w.tick < 30 * 40) { step(w, ctx); w.events.length = 0; for (const e of w.enemies) { if (e.maxHp === HP) lost += HP - e.hp; e.maxHp = e.hp = HP; } }
    return lost / 40;
  };
  console.log('\nSát thương mỗi giây lên đàn đi qua (cấp 3, dạng A, dạng B, rồi đủ kỹ năng)');
  let fine = true;
  for (const type of ['machinegun', 'drone', 'lasergun', 'barrack', 'frozen']) {
    const a = dps(type, 3), v = [dps(type, 4, 'a'), dps(type, 4, 'b'), dps(type, 4, 'a', [3, 3]), dps(type, 4, 'b', [3, 3])];
    console.log(`  ${type.padEnd(11)} ${[a, ...v].map(x => x.toFixed(0).padStart(5)).join('')}`);
    // 0,97: Lựu Đạn Từ của Barrack B gây choáng chứ không thêm sát thương, mỗi lần ném mất chút nhịp đánh (cỡ 2%)
    fine &&= v[0] > 0 && v[1] > 0 && v[2] >= v[0] * 0.97 && v[3] >= v[1] * 0.97;
  }
  check('Mười dạng cấp 4 đều chạy', fine);
}

// Tuyệt chiêu và vật phẩm.
{
  const ctx = makeCtx('level4'); const w = createWorld(ctx, 9, { items: ['bomlanh', 'phao', 'tiepte', 'khientram', 'cuuthuong', 'emp'] });
  applyCommand(w, ctx, { c: 'callWave' });
  for (let i = 0; i < 240; i++) step(w, ctx);
  const [an, vy] = w.heroes, e = w.enemies[0], p = ctx.paths[e.path].at(e.dist + 24);
  const okWall = applyCommand(w, ctx, { c: 'ult', hero: an.id, x: p.x, y: p.y }).ok; const d0 = e.dist;
  for (let i = 0; i < 90; i++) step(w, ctx);
  const held = e.dist - d0 < 30, again = applyCommand(w, ctx, { c: 'ult', hero: an.id, x: p.x, y: p.y }).ok;
  const hp0 = w.enemies.reduce((a, e) => a + e.hp, 0); applyCommand(w, ctx, { c: 'ult', hero: vy.id, x: e.x, y: e.y }); for (let i = 0; i < 60; i++) step(w, ctx);
  check('Tuyệt chiêu: vách chặn được địch, có hồi chiêu, tia vệ tinh trúng', okWall && held && !again && w.enemies.reduce((a, e) => a + e.hp, 0) < hp0);
  const g0 = w.gold, l0 = w.lives; for (const id of ['tiepte', 'khientram', 'bomlanh', 'phao', 'cuuthuong', 'emp']) applyCommand(w, ctx, { c: 'item', id, x: 200, y: 200 });
  check('Vật phẩm: vàng, mạng, đóng băng, dùng một lần', w.gold >= g0 + 200 && w.lives === l0 + 3 && w.enemies.every(e => e.freezeUntil > w.time) && w.items.length === 0 && !applyCommand(w, ctx, { c: 'item', id: 'tiepte' }).ok);
  const back: World = JSON.parse(snapshot(w)), a = createWorld(ctx, 1); Object.assign(a, JSON.parse(snapshot(w)));
  for (let i = 0; i < 600; i++) { step(back, ctx); back.events.length = 0; step(a, ctx); a.events.length = 0; }
  check('Lưu giữa tuyệt chiêu rồi đọc lại', snapshot(back) === snapshot(a));
}

// Cây nâng cấp: 28 nút, hai chỗ rẽ nhánh (bậc 2 và bậc 4) chọn một trong hai.
{
  const { DATA, upgradeOpen } = await import('../src/core/data');
  const U = DATA.upgrades, by = (id: string) => U.find(u => u.id === id)!, first = U.filter(u => u.branch === 'Vũ Khí');
  check('Cây nâng cấp', U.length === 28 && !upgradeOpen([], first[1]) && [2, 5].every(i => { const have = first.filter(u => u.tier < first[i].tier).map(u => u.id); return first[i].tier === first[i + 1].tier && upgradeOpen(have, first[i]) && upgradeOpen(have, first[i + 1]) && !upgradeOpen([...have, first[i].id], first[i + 1]); }) && by('ongngam').cost === 2 && Object.entries(modsFrom(U.map(u => u.id))).every(([k, v]) => v > 0 || k === 'dropDps'));
}

// Tầm bắn tăng theo cấp; hero đứng dậy tại chỗ gục, 2 giây đầu không ăn đòn, chạy tới chỗ đã dặn.
{
  const { towerStats } = await import('../src/core/stats');
  const ctx = makeCtx('level5'), R = (level: number) => towerStats(ctx, { type: 'machinegun', level }).range;
  check('Tầm bắn tăng mỗi cấp', R(1) === 165 && R(1) < R(2) && R(2) < R(3) && R(3) * 1.02 < towerStats(ctx, { type: 'machinegun', level: 4, form: 'a' }).range);
  const back = (next: boolean) => {
    const w = createWorld(ctx, 84), h = w.heroes[0]; h.x = h.px = h.ax = 300; h.y = h.py = h.ay = 200; h.hp = 0; h.respawnAt = w.time + 1;
    if (next) applyCommand(w, ctx, { c: 'moveHero', hero: h.id, x: 360, y: 200 });
    while (h.respawnAt > 0) step(w, ctx);
    const at = Math.hypot(h.x - 300, h.y - 200), safe = (h.safeUntil ?? 0) - w.time; for (let i = 0; i < 90; i++) step(w, ctx); return { at, safe, x: h.x, hp: h.hp === h.maxHp };
  };
  const a = back(false), b = back(true);
  check('Hero đứng dậy tại chỗ gục và nghe lời dặn', a.at < 3 && a.safe > 1.9 && Math.abs(a.x - 300) < 3 && b.at < 3 && b.x > 350);
}

// Không ô tháp, lối ra nào nằm dưới hàng nút, trên mọi cỡ màn hình.
{
  const { baseScale, FLAG_R, flagSpots, ROW_H, strips, topBars, underTop } = await import('../src/app/hud');
  const { DATA } = await import('../src/core/data');
  const bad: string[] = [], flags: string[] = [];
  for (const [ten, LW, LH, l, r, b] of [['667x375', 667, 375, 0, 0, 0], ['800x360', 800, 360, 0, 0, 0], ['844x390', 844, 390, 47, 34, 0], ['844x390 không lề', 844, 390, 0, 0, 0], ['852x393 ngang', 852, 393, 59, 59, 21], ['915x412', 915, 412, 0, 0, 0], ['956x440', 956, 440, 62, 62, 0], ['1024x768', 1024, 768, 0, 0, 20]] as const) {
    const safe = { l, t: 0, r, b }, ui = Math.max(0.75, Math.min((LW - l - r) / 640, (LH - b) / 360));
    for (const id of DATA.levelOrder) {
      const L = DATA.levels[id], sc = baseScale({ LW, LH }, L.world), st = strips({ LW, LH, safe, ui }, Math.min(2, L.heroes.length), !!L.ults, 3);
      if (ROW_H * ui > LH * 0.2) bad.push(`${ten}: hàng nút cao quá 20%`);
      const cx = makeCtx(id), pads = [...cx.slots, ...cx.slotAlt.filter(a => !!a)] as { x: number; y: number }[], view = { LW, LH, safe, ui };
      flagSpots(view, L.world, cx.paths, pads, Math.min(2, L.heroes.length), !!L.ults, 3, L.heroes.length > 2).forEach((p, i) => {
        const x = LW / 2 + (p.x - 400) * sc, y = LH / 2 + (p.y - 225) * sc, edge = Math.min(x - l, LW - r - x, y, LH - y);
        const hit = pads.some(q => Math.hypot((p.x - q.x) * sc / (28 * sc + FLAG_R), (p.y - q.y) * sc / (19 * sc + FLAG_R)) < 1) || topBars(view).some(b => x > b.x0 - FLAG_R && x < b.x1 + FLAG_R && y < b.y1 + FLAG_R) || (y > st.top - FLAG_R && (x < st.left + FLAG_R || x > st.right - FLAG_R));
        if (hit || edge < FLAG_R || edge > 80 * ui) flags.push(`${ten} ${id} lối ${i} (${Math.round(x)}, ${Math.round(y)})${hit ? ' đè' : ''}`);
      });
      const spots = [...makeCtx(id).slots.map((s, i) => ({ ...s, n: `ô ${i}` })), ...L.slots.filter(s => s.barge).map(s => ({ ...s.barge!, n: 'ô xà lan' })), ...L.paths.map(p => ({ x: p.points.at(-1)![0], y: p.points.at(-1)![1], n: 'lối ra' }))];
      for (const s of spots) {
        const x = LW / 2 + (s.x - 400) * sc, y = LH / 2 + (s.y - 225) * sc;
        if (y + 17 * sc > st.top && (x - 26 * sc < st.left || x + 26 * sc > st.right)) bad.push(`${ten} ${id} ${s.n}`);
        if (s.n !== 'lối ra' && underTop({ LW, LH, safe, ui }, x, y, sc)) bad.push(`${ten} ${id} ${s.n} (bảng trên)`);
      }
    }
  }
  check(`Cờ gọi đợt sát mép, không đè bãi đáp hay nút${flags.length ? ': ' + flags.join(', ') : ''}`, !flags.length);
  check(`Không ô tháp hay lối ra nào nằm dưới nút${bad.length ? ': ' + bad.join(', ') : ''}`, !bad.length);
}

// Bốn độ khó: đội hình đầu của mỗi màn.
console.log('\nMạng còn lại theo độ khó (80 / 100 / 120 / 140% máu)');
for (const [id, plans] of Object.entries({ level1, level2, level3, level4 })) for (const p of plans.slice(0, -1)) console.log(`  ${id} ${p.name.padEnd(24)} ${[0.8, 1, 1.2, 1.4].map(h => { const w = run(id, p, 84, h); return (w.result === 'win' ? `${w.lives}` : `thua đ${w.wave.started}`).padStart(9); }).join('')}`);

if (!ok) process.exitCode = 1;
