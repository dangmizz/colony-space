// BẢN CŨ, giữ để tra đợt địch: chạy lại sẽ ghi đè đường cong mới của tools/ve/duong-cong.ts.
// Dựng tệp màn 13–20 từ thiết kế gọn dưới đây: đường, cơ chế, đợt địch. Ô tháp tự tìm chỗ thoáng, không nằm dưới nút.
// npx tsx tools/ve/man-4.ts [màn,...] · đổi ô thì chạy lại `npm run -s anh -- nen_man<số>`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { baseScale, strips } from '../../src/app/hud';
import { Path } from '../../src/core/path';

if (!process.argv.includes('--ghi-de')) { console.log('Bản cũ. Dùng tools/ve/duong-cong.ts.'); process.exit(1); }
type P = [number, number];
interface Plan {
  name: string; map: string; chapter: number; paths: P[][]; slots: number; lock: number[]; gold: number; bonus: number; k: number; heroes: string[]; at: P[];
  extra?: any; stageOf?: number[]; barge?: boolean; waves: string[]; joined?: string[]; /** Ô dời tay sau khi tự tìm: số ô → chỗ mới (tránh bảng ở mép trên). */ move?: Record<number, P>; clear?: { x: number; y: number; r: number }[]; boss?: boolean;
}
const PLANS: Record<number, Plan> = {
  13: { name: 'Vịnh Cạn', map: 'bay', chapter: 4, slots: 12, lock: [150], gold: 620, bonus: 50, k: 1.75, heroes: ['an', 'vy'], at: [[200, 220], [600, 220]], joined: ['quang'], extra: { hpMult: 1.28 },
    paths: [[[-110, 378], [190, 225], [400, 117.9], [610, 225], [400, 332.1], [190, 225], [400, 117.9], [610, 225], [816, 119.9]]],
    waves: ['bogi 14', 'robotkhien 4 | chuotmay 8 d6', 'maybang 2', 'dronekhien 7 | xeui 4 d3', 'maybang 3 | mayhan 1 d3', 'soithep 4', 'soithep 6 | robotkhien 4 d8', 'cuathep 4 | cotkhien 1 d3', 'maybang 4 | ruoiquet 12 d5', 'soithep 9 | cuathep 3 d6', 'dronekhien 12 | maybang 3 d4', 'robotkhien 8 | cotkhien 2 d3 | mayhan 2 d5', 'maybang 5 | soithep 8 d8', 'cuathep 5 | maybang 4 d5 | dronekhien 10 d8 | soithep 8 d16'] },
  14: { name: 'Sông Băng', map: 'river', move: { 3: [206, 92], 4: [268, 92] }, chapter: 4, slots: 9, lock: [160], gold: 680, bonus: 54, k: 1, heroes: ['an', 'vy'], at: [[258, 285], [512, 162]],
    paths: [[[-110, 110], [250, 293.6], [520, 155.9], [816, 306.9]], [[78.7, -69.2], [520, 155.9], [816, 306.9]]],
    extra: { stages: [{ wave: 8, path: 1, name: 'BĂNG NỨT', text: 'Lối mới từ phía bắc đổ thẳng xuống giữa sông.', cover: [{ x: 210, y: 0, r: 74 }, { x: 300, y: 42, r: 60 }] }] },
    waves: ['maybang 2', 'soithep 5', 'xetangco 1', 'dronekhien 8 | robotkhien 4 d3', 'maybang 4 | mayhan 1 d3', 'xetangco 2 | soithep 5 d5', 'cuathep 4 | ruoiquet 10 d4', 'soithep 5 p1 | maybang 3 p0 d3', 'xetangco 2 p1 | robotkhien 5 p0 d3', 'dronekhien 9 p1 | maybang 4 p0 d3', 'soithep 7 p0 | cotkhien 2 p1 d3 | cuathep 3 p1 d4', 'xetangco 2 p0 | maybang 4 p1 d4', 'soithep 9 p1 | dronekhien 10 p0 d5', 'xetangco 3 p0 | maybang 4 p1 d4 | soithep 6 p1 d12'] },
  15: { name: 'Cầu Long Biên', map: 'bridge', chapter: 4, slots: 11, lock: [170, 140], gold: 700, bonus: 56, k: 1, heroes: ['an', 'vy'], at: [[215, 172], [480, 292]],
    paths: [[[-110, 330], [215, 164.3], [480, 299.4], [816, 128]], [[-110, 70], [409.5, 335], [480, 299.4], [816, 128]]],
    extra: { rail: { from: [20, -70.2], to: [920, 388.8], half: 30, first: 26, every: 24, warn: 4, damage: 420, heroDamage: 130 } },
    waves: ['robotkhien 5 | bogi 10 p1 d3', 'soithep 5 p1', 'phasong 1', 'maybang 3 | dronekhien 7 p1 d3', 'xetangco 2 p1 | chuotmay 10 d3', 'phasong 2 p1 | robotkhien 5 d3', 'soithep 8 | cuathep 3 p1 d4', 'maybang 4 p1 | cotkhien 2 d3', 'dronekhien 12 | xetangco 2 p1 d4', 'phasong 2 | maybang 4 d2 | soithep 6 p1 d6', 'cuathep 5 p1 | robotkhien 7 d3', 'xetangco 3 | phasong 2 p1 d3', 'soithep 10 p1 | dronekhien 12 d4', 'maybang 5 | xetangco 2 p1 d3 | mayhan 2 d5', 'xetangco 3 | phasong 2 p1 d3 | maybang 5 p1 d4 | soithep 8 d14'] },
  16: { name: 'Ga Cuối', map: 'station', chapter: 4, slots: 13, lock: [180, 150], gold: 1020, bonus: 68, k: 1, heroes: ['an', 'vy'], at: [[138, 212], [662, 212]], joined: ['chap'], boss: true, extra: { hpMult: 0.92 },
    paths: [[[-110, 92.6], [130, 215], [400, 352.7], [670, 215], [400, 77.3], [130, 215], [400, 352.7], [670, 215], [816, 140.5]], [[-110, 92.6], [130, 215], [400, 77.3], [670, 215], [816, 140.5]], [[-110, 92.6], [130, 215], [400, 352.7], [670, 215], [816, 140.5]]],
    waves: ['maybang 2 p1', 'soithep 5 p2', 'robotkhien 5 p1 | dronekhien 6 p2 d3', 'xetangco 1 p2', 'phasong 1 p1 | maybang 3 p1 d2', 'soithep 7 p1 | cuathep 3 p2 d4', 'dronekhien 8 p1 | ruoiquet 8 p2 d3', 'xetangco 2 p1 | maybang 4 p2 d3', 'cotkhien 1 p2 | robotkhien 7 p2 d1', 'phasong 2 p2 | xetangco 2 p2 d2 | soithep 6 p1 d6', 'maybang 6 p1 | mayhan 2 p1 d3', 'cuathep 6 p2 | dronekhien 12 p1 d4', 'soithep 12 p2 | phasong 2 p1 d5', 'xetangco 3 p1 | maybang 5 p2 d4', 'tau1 1 p0 | robotkhien 6 p1 d20 | soithep 8 p2 d38 | dronekhien 10 p1 d52'] },
  17: { name: 'Hẻm Ngập', map: 'alley', move: { 6: [58, 88], 9: [766, 92] }, chapter: 5, slots: 13, lock: [180, 150], gold: 800, bonus: 62, k: 1, heroes: ['an', 'vy'], at: [[385, 313], [640, 240]],
    paths: [[[-110, 60], [250, 243.6], [450, 345.6], [640, 248.7], [440, 146.7], [600, 65.1], [816, 175.3]], [[-110, 60], [250, 243.6], [440, 146.7], [600, 65.1], [816, 175.3]]],
    extra: { alley: { x: 285, y: 226, r: 52, fork: 0 } }, clear: [{ x: 300, y: 218, r: 20 }],
    waves: ['robotkhien 6', 'casau 1', 'khigai 6 | baotu 12 d5', 'casau 2 | dronekhien 8 d4', 'soithep 9', 'ongnano 20', 'casau 2 | robotkhien 7 d4', 'maybang 5 | ongnano 20 d8', 'cuathep 5 | cotkhien 2 d2', 'casau 3 | khigai 6 d6', 'xetangco 2 | phasong 2 d3', 'ongnano 40 | rebo 4 d4', 'casau 4 | mayhan 2 d3', 'soithep 12 | maybang 5 d6', 'xetangco 3 | casau 3 d5 | dronekhien 10 d8', 'casau 4 | ongnano 40 d8 | phasong 3 d10 | khigai 8 d14'] },
  18: { name: 'Mưa Axit', map: 'hospital', move: { 7: [58, 88] }, chapter: 5, slots: 13, lock: [180, 160], gold: 980, bonus: 70, k: 1, heroes: ['an', 'vy'], at: [[300, 262], [650, 260]],
    paths: [[[-110, 60], [300, 269.1], [560, 136.5], [732.9, 224.7], [816, 267.1]], [[-110, 420], [420, 149.7], [650, 267], [732.9, 224.7], [816, 267.1]]],
    extra: { hpMult: 0.92, rain: { every: 2, jumps: 1, laser: 0.62 } },
    waves: ['casau 1 | robotkhien 5 p1 d3', 'ongnano 20 p1 | cuathep 3 d3', 'vebinh 1', 'soithep 5 p1 | khigai 4 d4', 'vebinh 1 p1 | ongnano 20 d6', 'casau 1 | khigai 6 d3 | dronekhien 9 p1 d4', 'maybang 5 p1 | phasong 2 d3', 'vebinh 1 | cuathep 4 d3 | robotkhien 7 p1 d3', 'xetangco 1 p1 | xeui 6 p1 d2 | ongnano 40 d4', 'casau 1 p1 | khigai 6 p1 d3 | rebo 4 d3', 'vebinh 2 | robotkhien 4 d4 | cotkhien 2 d2 | soithep 8 p1 d6', 'ongnano 40 p1 | maybang 5 d3', 'casau 2 | khigai 7 d3 | phasong 2 p1 d3', 'vebinh 3 p1 | dronekhien 14 d5', 'xetangco 3 | vebinh 2 p1 d4 | khigai 8 p1 d8', 'vebinh 4 | casau 3 p1 d4 | ongnano 40 d10 | soithep 10 p1 d16'] },
  19: { name: 'Hai Bờ Sông', map: 'banks', chapter: 5, slots: 14, lock: [180, 180], gold: 1450, bonus: 96, k: 1, heroes: ['an', 'vy'], at: [[250, 152], [410, 262]], barge: true,
    paths: [[[-110, 160], [70, 68.2], [250, 160], [430, 68.2], [610, 160], [816, 54.9]], [[-110, 336], [50, 254.4], [230, 346.2], [410, 254.4], [590, 346.2], [816, 230.9]]],
    extra: { bargeEvery: 3 },
    waves: ['robotkhien 3 | robotkhien 3 p1 d2', 'casau 1 p1', 'soithep 4 | ongnano 14 p1 d4', 'kelai 1', 'vebinh 1 p1 | chuotmay 9 d3', 'maybang 3 | khigai 4 p1 d3', 'kelai 1 p1 | cuathep 3 d3', 'ongnano 40 | xetangco 2 p1 d3', 'casau 2 | phasong 2 p1 d3', 'vebinh 1 | vebinh 2 p1 d4', 'soithep 9 p1 | kelai 1 d4', 'maybang 5 p1 | rebo 4 d3', 'xetangco 2 | ongnano 40 p1 d4', 'kelai 2 | casau 3 p1 d3', 'dronekhien 14 p1 | vebinh 3 d4', 'phasong 3 | xetangco 3 p1 d2', 'kelai 2 p1 | soithep 12 d5 | cotkhien 2 p1 d2', 'kelai 2 | vebinh 3 p1 d3 | ongnano 40 d10 | casau 3 p1 d14'] },
  20: { name: 'Tháp Tổng Quản', map: 'tower', move: { 5: [130, 88], 6: [190, 102] }, chapter: 5, slots: 15, lock: [200, 180], gold: 1300, bonus: 92, k: 1, heroes: ['an', 'vy'], at: [[232, 296], [640, 250]], boss: true,
    paths: [[[-110, 130], [230, 303.4], [480, 175.9], [640, 257.5], [816, 167.7]], [[13.5, -62], [480, 175.9], [640, 257.5], [816, 167.7]], [[164.5, 500], [640, 257.5], [816, 167.7]]],
    extra: { finale: true, stages: [{ wave: 8, path: 1, name: 'CỔNG BẮC MỞ', text: 'Tổng Quản mở cổng phía bắc. Thêm một lối, thêm ô để xây.', cover: [{ x: 120, y: 0, r: 90 }, { x: 260, y: 40, r: 80 }, { x: 370, y: 70, r: 60 }] }, { wave: 15, path: 2, name: 'CỔNG NAM MỞ', text: 'Cổng cuối cùng. Từ giờ là ba mặt trận.', cover: [{ x: 290, y: 430, r: 80 }, { x: 420, y: 370, r: 70 }] }] },
    waves: ['robotkhien 7', 'soithep 8', 'casau 2 | dronekhien 7 d3', 'vebinh 2', 'maybang 5 | phasong 2 d3', 'kelai 1 | ongnano 20 d3', 'xetangco 3 | mayhan 2 d3', 'soithep 8 p1 | vebinh 2 p0 d3', 'casau 3 p1 | robotkhien 8 p0 d2', 'kelai 2 | dronekhien 12 p1 d3', 'xetangco 2 p1 | phasong 2 p1 d2 | maybang 4 d3', 'ongnano 40 p1 | vebinh 3 d4', 'casau 4 | soithep 10 p1 d5', 'kelai 2 p1 | cotkhien 2 p1 d1 | cuathep 5 d3', 'vebinh 3 p2 | ongnano 40 p1 d4', 'xetangco 3 p2 | casau 3 d3', 'maybang 6 p1 | kelai 2 p2 d3', 'soithep 14 p2 | vebinh 3 d4 | phasong 3 p1 d5', 'kelai 3 | casau 3 p1 d3 | ongnano 40 p2 d8', 'tongquan 1 p0 | soithep 6 p0 d8'] },
};

const TOWERS = ['machinegun', 'barrack', 'drone', 'frozen', 'lasergun', 'tesla', 'shockwave', 'laserbeam'];
const SCREENS = [[667, 375, 0, 0, 0], [800, 360, 0, 0, 0], [844, 390, 47, 34, 0], [852, 393, 59, 59, 21], [915, 412, 0, 0, 0], [956, 440, 62, 62, 0], [1024, 768, 0, 0, 20]];
const world = { width: 800, height: 450 };
const free = (x: number, y: number) => SCREENS.every(([LW, LH, l, r, b]) => {
  const ui = Math.max(0.75, Math.min((LW - l - r) / 640, (LH - b) / 360)), sc = baseScale({ LW, LH }, world), st = strips({ LW, LH, safe: { l, t: 0, r, b }, ui }, 2, true, 3), X = LW / 2 + (x - 400) * sc, Y = LH / 2 + (y - 225) * sc;
  return !(Y + 19 * sc > st.top && (X - 28 * sc < st.left || X + 28 * sc > st.right));
});
const flat = (dx: number, dy: number) => Math.hypot(dx, dy / 0.7);

function slotsFor(p: Plan) {
  const paths = p.paths.map(q => new Path(q, 34)), L = p.extra ?? {};
  // lấy mẫu mặt đường, bỏ điểm trùng giữa hai lối để không tính hai lần
  const road: { x: number; y: number; by: number[] }[] = [];
  paths.forEach((q, i) => { for (let d = 0; d < q.length; d += 8) { const o = q.at(d), had = road.find(r => Math.hypot(r.x - o.x, r.y - o.y) < 6); if (had) { if (!had.by.includes(i)) had.by.push(i); } else road.push({ x: o.x, y: o.y, by: [i] }); } });
  const cand: { x: number; y: number; v: number; stage: number }[] = [];
  const end = paths[0].at(paths[0].length);
  for (let x = 40; x <= 752; x += 6) for (let y = 40; y <= 392; y += 6) {
    if (!free(x, y) || road.some(r => flat(r.x - x, r.y - y) < 66 && Math.hypot(r.x - x, r.y - y) < 58)) continue;
    if (Math.hypot(x - end.x + 10, y - end.y) < 78 || p.paths.some(q => Math.hypot(x - q.at(-1)![0] + 10, y - q.at(-1)![1]) < 78)) continue;
    if (L.rail) { const [a, b] = L.rail.from, [c, d] = L.rail.to, l = Math.hypot(c - a, d - b); if (Math.abs((x - a) * (d - b) - (y - b) * (c - a)) / l < 56) continue; }
    if (L.lamps?.some((o: any) => Math.hypot(o.x - x, o.y - y) < 50)) continue;
    const near = road.filter(r => flat(r.x - x, r.y - y) <= 128); if (near.length < 7) continue;
    const base = near.filter(r => r.by.includes(0) || !L.stages).length;
    cand.push({ x, y, v: near.length, stage: L.stages && base < 7 ? near[0].by[0] : 0 });
  }
  const out: typeof cand = [], gap = (c: typeof cand[0]) => Math.min(...out.map(o => flat(o.x - c.x, (o.y - c.y) * 0.9)), 999);
  cand.sort((a, b) => b.v - a.v);
  const strong = Math.max(3, Math.round(p.slots / 3));
  for (const c of cand) if (out.length < strong && gap(c) >= 86) out.push(c);
  for (const st of L.stages?.map((_: any, i: number) => i + 1) ?? []) for (let n = 0; n < 2; n++) { const c = cand.filter(c => c.stage === st && gap(c) >= 74)[0]; if (c) out.push(c); }
  while (out.length < p.slots) { const c = cand.filter(c => gap(c) >= 66).sort((a, b) => Math.min(gap(b), 110) + b.v * 0.6 - Math.min(gap(a), 110) - a.v * 0.6)[0]; if (!c) break; out.push(c); }
  return { out, paths };
}
for (const [n, p] of Object.entries(PLANS)) {
  if (process.argv[2] && !process.argv[2].split(',').includes(n)) continue;
  const file = `src/data/levels/level${n}.json`, { out, paths } = slotsFor(p), extra = { ...p.extra };
  const slots: any[] = out.map((s, i) => ({ x: p.move?.[i]?.[0] ?? s.x, y: p.move?.[i]?.[1] ?? s.y, ...(p.lock[i] ? { lock: p.lock[i] } : {}), ...(s.stage ? { stage: s.stage } : {}) }));
  if (p.barge) { const c = slots.map((s, i) => ({ ...s, i })).filter(s => !s.lock && Math.abs(s.y - 207) < 46).sort((a, b) => Math.abs(a.x - 330) - Math.abs(b.x - 330))[0]; if (c) slots[c.i].barge = { x: 512, y: 207 }; else console.log('  thiếu chỗ cho xà lan'); }
  if (extra.alley) { const q = paths[0], [x, y] = p.paths[0][1]; extra.alley = { ...extra.alley, fork: Math.round(q.nearest(x, y).along - 38) }; }
  const waves = p.waves.map(w => w.split('|').map(g => { const [enemy, count, ...o] = g.trim().split(/\s+/), num = (c: string) => o.find(v => v[0] === c)?.slice(1); return { enemy, count: Math.max(1, enemy.startsWith('tau') || enemy === 'tongquan' ? 1 : Math.round(+count * p.k)), ...(num('p') !== undefined || paths.length > 1 ? { path: +(num('p') ?? 0) } : {}), ...(num('d') ? { delay: +num('d')! } : {}) }; }));
  const o = { world, roadWidth: 44, slotOffset: 58, lives: 20, dropFromWave: 1, id: `level${n}`, name: p.name, chapter: p.chapter, ...(p.boss ? { boss: true } : {}), ults: true, map: p.map, paths: p.paths.map(points => ({ points })), cornerRadius: 34, slots, heroes: p.heroes.map((id, i) => ({ id, x: p.at[i][0], y: p.at[i][1] })), ...(p.joined ? { joined: p.joined } : {}), towers: TOWERS, maxTowerLevel: 4, gold: p.gold, waveBonus: p.bonus, reactions: ['shatter', 'crack', 'conduct', 'overload'], ...extra, waves };
  const old = existsSync(file) ? JSON.stringify(JSON.parse(readFileSync(file, 'utf8')).slots) : '';
  writeFileSync(file, JSON.stringify(o, (_, v) => v, 1).replace(/\{\s+("(?:x|enemy)"[^{}[\]]*?)\s+\}/g, (_, a) => `{ ${a.replace(/\s*\n\s*/g, ' ')} }`).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]') + '\n');
  console.log(`Màn ${n}: ${slots.length}/${p.slots} ô, giá trị ${out.map(s => s.v).join(' ')}, dài ${paths.map(q => Math.round(q.length)).join(' / ')}${old && old !== JSON.stringify(slots) ? ' · Ô ĐỔI: dựng lại nền' : ''}`);
}
