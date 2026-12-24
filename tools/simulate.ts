// Chạy màn 1 ngoài trình duyệt với vài đội hình máy tự chơi.
// npm run sim  (thêm --vy để có cả Vy, mặc định chỉ An như mô phỏng trong Master Plan)

import { makeCtx } from '../src/core/data';
import { applyCommand, createWorld, snapshot, step, towerAt, World } from '../src/core/sim';

interface Plan { name: string; builds: { slot: number; type: string }[]; upgrade: boolean }

// Thứ tự ô: 0..6 ứng với mốc 300, 480, 650, 820, 1000, 1150, 1300.
const plans: Plan[] = [
  { name: 'Thiên về Barrack', upgrade: true, builds: [
    { slot: 3, type: 'barrack' }, { slot: 4, type: 'barrack' }, { slot: 2, type: 'machinegun' },
    { slot: 5, type: 'barrack' }, { slot: 1, type: 'machinegun' }, { slot: 6, type: 'barrack' } ] },
  { name: 'Súng Máy + Barrack', upgrade: true, builds: [
    { slot: 3, type: 'machinegun' }, { slot: 4, type: 'barrack' }, { slot: 2, type: 'machinegun' },
    { slot: 5, type: 'machinegun' }, { slot: 1, type: 'barrack' }, { slot: 6, type: 'machinegun' }, { slot: 0, type: 'machinegun' } ] },
  { name: 'Chỉ Súng Máy', upgrade: true, builds: [3, 4, 2, 5, 1, 6, 0].map(slot => ({ slot, type: 'machinegun' })) },
  { name: 'Pháo + Frozen', upgrade: true, builds: [
    { slot: 3, type: 'frozen' }, { slot: 4, type: 'cannon' }, { slot: 5, type: 'cannon' }, { slot: 2, type: 'frozen' }, { slot: 1, type: 'cannon' } ] },
  { name: 'Xây đúng 1 tháp', upgrade: false, builds: [{ slot: 3, type: 'machinegun' }] },
];

const withVy = process.argv.includes('--vy');

function run(plan: Plan): { world: World; seconds: number } {
  const ctx = makeCtx('level1');
  const w = createWorld(ctx, 84);
  if (!withVy) { const vy = w.heroes.find(h => h.type === 'vy')!; w.heroes = w.heroes.filter(h => h !== vy); }
  let i = 0;
  while (!w.result && w.tick < 30 * 60 * 30) {
    if (w.wave.phase === 'idle') applyCommand(w, ctx, { c: 'callWave' });
    while (i < plan.builds.length && applyCommand(w, ctx, { c: 'build', ...plan.builds[i] }).ok) i++;
    if (i >= plan.builds.length && plan.upgrade) for (const b of plan.builds) if (towerAt(w, b.slot)) applyCommand(w, ctx, { c: 'upgrade', slot: b.slot });
    step(w, ctx);
    w.events.length = 0;
  }
  return { world: w, seconds: w.time };
}

console.log(`Màn 1, ${withVy ? 'An + Vy' : 'chỉ An'}, không gọi đợt sớm, hạt giống 84\n`);
for (const p of plans) {
  const { world: w, seconds } = run(p);
  const res = w.result === 'win' ? `Thắng, còn ${w.lives} mạng` : w.result === 'lose' ? `Thua ở đợt ${w.wave.started}` : 'Chưa xong';
  console.log(`${p.name.padEnd(20)} ${res.padEnd(22)} ${Math.round(seconds)} giây, hạ ${w.stats.kills}, lọt ${w.stats.leaked}, tháp ${w.towers.length}, vàng dư ${w.gold}`);
}

// Kiểm tra tất định: chạy hai lần cùng đầu vào phải ra cùng trạng thái.
const a = snapshot(run(plans[1]).world), b = snapshot(run(plans[1]).world);
console.log('\nTất định:', a === b ? 'đạt' : 'KHÔNG ĐẠT');

// Kiểm tra lưu giữa trận: lưu ở nhịp 1500, đọc lại, chạy tiếp, so với chạy liền.
{
  const ctx = makeCtx('level1');
  const drive = (w: World, untilTick: number) => {
    while (!w.result && w.tick < untilTick) {
      if (w.wave.phase === 'idle') applyCommand(w, ctx, { c: 'callWave' });
      for (const s of [3, 4, 2]) if (!towerAt(w, s)) applyCommand(w, ctx, { c: 'build', slot: s, type: s === 4 ? 'barrack' : 'machinegun' });
      step(w, ctx); w.events.length = 0;
    }
  };
  const full = createWorld(ctx, 7); drive(full, 9000);
  const part = createWorld(ctx, 7); drive(part, 1500);
  const restored: World = JSON.parse(snapshot(part)); drive(restored, 9000);
  console.log('Lưu giữa trận rồi đọc lại:', snapshot(full) === snapshot(restored) ? 'đạt' : 'KHÔNG ĐẠT');
}

// Mã lưu: xuất rồi dán lại phải ra đúng tiến trình; mã sửa tay phải bị từ chối.
{
  const { exportCode, importCode, migrateMeta } = await import('../src/save/save');
  const m = migrateMeta({ v: 1, plays: 5, wins: 3, bestLives: 19, settings: { speed: 2 } });
  const code = exportCode(m);
  const back = importCode(code);
  const bad = importCode(code.slice(0, -4) + 'AAAA');
  console.log('Mã lưu xuất/nhập:', JSON.stringify(back) === JSON.stringify(m) && bad === null ? 'đạt' : 'KHÔNG ĐẠT');
  console.log('Bản lưu cũ/thiếu trường vẫn mở:', migrateMeta({ wins: 1 }).settings.speed === 1 && migrateMeta(null).v === 1 ? 'đạt' : 'KHÔNG ĐẠT');
}
