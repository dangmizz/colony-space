// Đường cong tự nhiên cho màn 5–20: mỗi lối là một dãy điểm đi qua, máy nối thành đường mềm, tự tìm ô tháp và dời cơ chế theo.
// Chỉ thay hình học trong levelN.json; đợt địch, vàng, độ khó giữ nguyên.
// npx tsx tools/ve/duong-cong.ts [màn,...] rồi `npm run -s anh -- nen_man<số>` và `npx tsx tools/ve/nhat-ky.ts`.
import { readFileSync, writeFileSync } from 'node:fs';
import { baseScale, strips } from '../../src/app/hud';
import { PLANS } from '../../src/art/sprite/maps';
import { Path } from '../../src/core/path';

type P = [number, number];
interface Shape { paths: P[][]; /** Hướng đi ở điểm chung, khi hướng tự tính không hợp cả hai lối. */ dir?: [P, P][]; at: [P, P]; edit?: (L: any, paths: Path[]) => void; /** Chỗ không đặt ô: x, y, bán kính. */ clear?: [number, number, number][]; /** Dải nước ngang: y trên, y dưới. */ water?: P; move?: Record<number, P> }
const near = (q: Path, x: number, y: number) => Math.round(q.nearest(x, y).along);
const M7: P[] = [[-110, 143], [-20, 170], [60, 205]], E7: P[] = [[640, 250], [730, 225], [816, 171]], M12: P[] = [[-110, 300], [-20, 265], [60, 205], [150, 180], [240, 215], [330, 275]], E16: P[] = [[740, 168], [816, 140]];
const SHAPES: Record<number, Shape> = {
  5: { paths: [[[-110, 335], [20, 300], [120, 215], [230, 135], [350, 108], [465, 140], [520, 212], [440, 268], [335, 305], [325, 368], [430, 392], [560, 350], [650, 268], [735, 228], [816, 198]]], at: [[470, 142], [330, 340]],
    edit: (L, [q]) => { L.slopes = [[[60, 270], [300, 115], 0.7], [[470, 142], [345, 300], 1.5], [[450, 390], [720, 232], 0.7]].map(([a, b, mult]: any) => ({ path: 0, from: near(q, a[0], a[1]), to: near(q, b[0], b[1]), mult })); } },
  6: { paths: [[[-110, 225], [0, 285], [90, 345], [190, 362], [300, 320], [400, 265], [440, 208], [375, 165], [335, 115], [400, 78], [510, 92], [610, 160], [710, 228], [816, 279]], [[-110, 72], [0, 98], [100, 160], [190, 225], [295, 258], [400, 265], [440, 208], [375, 165], [335, 115], [400, 78], [510, 92], [610, 160], [710, 228], [816, 279]]], dir: [[[400, 265], [100, -25]]], at: [[425, 245], [370, 86]],
    edit: L => { L.fog.clouds = [{ x: 250, y: 338, r: 84 }, { x: 392, y: 178, r: 78 }, { x: 610, y: 160, r: 78 }]; } },
  7: { paths: [[...M7, [150, 185], [240, 122], [345, 100], [450, 135], [545, 205], ...E7], [...M7, [145, 258], [240, 262], [335, 215], [430, 235], [520, 290], ...E7], [...M7, [95, 290], [190, 352], [320, 388], [455, 385], [560, 330], ...E7]], at: [[340, 215], [600, 262]],
    edit: L => { L.gates.at = [{ x: 158, y: 180 }, { x: 212, y: 266 }, { x: 160, y: 338 }]; } },
  8: { paths: [[[-110, 143], [-20, 195], [80, 232], [180, 212], [270, 155], [375, 128], [480, 148], [560, 192], [645, 212], [735, 172], [816, 120]], [[-110, 143], [-20, 195], [80, 232], [145, 290], [250, 326], [365, 328], [470, 298], [555, 246], [645, 212], [735, 172], [816, 120]]], dir: [[[80, 232], [100, 22]]], at: [[325, 136], [360, 328]] },
  9: { paths: [[[-110, 30], [0, 75], [110, 150], [210, 222], [310, 232], [395, 180], [480, 160], [550, 200], [625, 225], [715, 185], [816, 119]], [[-110, 250], [-10, 300], [90, 355], [210, 376], [330, 338], [425, 285], [520, 262], [625, 225], [715, 185], [816, 119]]], at: [[330, 224], [560, 208]] },
  10: { paths: [[[-110, 110], [-15, 150], [75, 172], [170, 142], [275, 120], [385, 145], [470, 190], [565, 200], [650, 162], [730, 112], [816, 90]], [[-110, 110], [-15, 150], [45, 225], [135, 282], [260, 312], [400, 326], [530, 312], [620, 282], [710, 256], [816, 280]]], at: [[275, 120], [430, 324]],
    edit: L => { [[250, 218], [430, 250], [700, 196]].forEach(([x, y], i) => Object.assign(L.lamps[i], { x, y })); } },
  11: { paths: [[[-110, 70], [0, 110], [90, 190], [195, 255], [310, 272], [420, 245], [515, 180], [625, 145], [715, 88], [790, 50]], [[-110, 400], [0, 372], [100, 318], [195, 255], [310, 272], [420, 245], [515, 275], [610, 290], [705, 235], [816, 170]]], dir: [[[195, 255], [100, 0]], [[420, 245], [100, -8]]], at: [[320, 270], [500, 188]] },
  12: { paths: [[...M12, [430, 240], [480, 160], [560, 100], [660, 95], [745, 142], [816, 191]], [...M12, [400, 345], [505, 368], [620, 340], [700, 272], [672, 208], [598, 180], [590, 125], [660, 95], [745, 142], [816, 191]]], dir: [[[330, 275], [100, 30]]], at: [[325, 272], [480, 165]],
    edit: (L, [q]) => { Object.assign(L.crane, { x: 432, y: 300, fork: near(q, 330, 275) }); } },
  13: { paths: [[[-110, 378], [0, 335], [100, 285], [185, 212], [270, 138], [400, 108], [530, 138], [612, 215], [560, 300], [420, 336], [275, 308], [185, 212], [270, 138], [400, 108], [530, 138], [625, 172], [715, 160], [816, 120]]], dir: [[[185, 212], [45, -90]], [[530, 138], [100, 42]]], at: [[195, 198], [606, 205]] },
  14: { paths: [[[-110, 110], [-20, 140], [70, 205], [160, 268], [260, 285], [360, 238], [450, 180], [545, 168], [630, 215], [715, 275], [816, 307]], [[78.7, -69.2], [165, 5], [265, 55], [360, 98], [455, 128], [545, 168], [630, 215], [715, 275], [816, 307]]], dir: [[[545, 168], [100, 28]]], at: [[260, 285], [560, 172]],
    edit: L => { L.stages[0].cover = [{ x: 200, y: 8, r: 74 }, { x: 300, y: 58, r: 62 }, { x: 392, y: 100, r: 48 }]; } },
  15: { paths: [[[-110, 330], [0, 292], [90, 215], [190, 168], [300, 195], [390, 262], [485, 298], [585, 268], [695, 185], [816, 128]], [[-110, 70], [-10, 105], [70, 170], [150, 245], [260, 305], [375, 322], [485, 298], [585, 268], [695, 185], [816, 128]]], at: [[215, 168], [485, 298]] },
  16: { paths: [[[-110, 92.6], [0, 125], [130, 215], [200, 308], [400, 350], [600, 306], [670, 215], [600, 118], [400, 80], [200, 118], [130, 215], [200, 308], [400, 350], [600, 306], [670, 215], ...E16], [[-110, 92.6], [0, 125], [95, 128], [200, 118], [400, 80], [600, 118], [670, 158], ...E16], [[-110, 92.6], [0, 125], [130, 215], [200, 308], [400, 350], [600, 306], [670, 215], ...E16]], dir: [[[130, 215], [8, 95]], [[670, 215], [10, -95]], [[0, 125], [100, 22]]], at: [[136, 225], [664, 230]] },
  17: { paths: [[[-110, 60], [-20, 105], [70, 170], [160, 215], [250, 240], [335, 308], [440, 345], [560, 322], [640, 252], [585, 190], [490, 165], [455, 108], [540, 62], [650, 72], [735, 128], [816, 175]], [[-110, 60], [-20, 105], [70, 170], [160, 215], [250, 240], [345, 205], [410, 150], [455, 108], [540, 62], [650, 72], [735, 128], [816, 175]]], dir: [[[250, 240], [100, 18]], [[455, 108], [55, -75]]], at: [[385, 330], [632, 262]], clear: [[302, 226, 62]],
    edit: (L, [q]) => { Object.assign(L.alley, { x: 302, y: 226, fork: near(q, 250, 240) - 30 }); } },
  18: { paths: [[[-110, 60], [-10, 95], [80, 165], [180, 225], [300, 262], [400, 308], [510, 322], [615, 288], [715, 246], [816, 267]], [[-110, 420], [0, 390], [105, 345], [205, 305], [290, 245], [375, 175], [480, 135], [590, 150], [655, 208], [715, 246], [816, 267]]], dir: [[[715, 246], [100, 12]]], at: [[290, 256], [700, 244]] },
  19: { water: [172, 276], paths: [[[-110, 130], [0, 110], [90, 75], [190, 90], [280, 135], [375, 122], [455, 75], [550, 72], [635, 118], [725, 110], [816, 55]], [[-110, 336], [0, 318], [80, 322], [165, 362], [265, 370], [360, 325], [455, 312], [550, 352], [645, 352], [730, 295], [816, 240]]], at: [[280, 132], [455, 312]] },
  20: { paths: [[[-110, 130], [-10, 165], [70, 232], [165, 290], [270, 298], [370, 240], [465, 188], [560, 198], [650, 238], [735, 212], [816, 168]], [[13.5, -62], [95, -8], [195, 45], [295, 80], [385, 132], [465, 188], [560, 198], [650, 238], [735, 212], [816, 168]], [[164.5, 500], [250, 442], [360, 405], [470, 378], [565, 312], [650, 238], [735, 212], [816, 168]]], dir: [[[465, 188], [100, 6]], [[650, 238], [100, 0]]], at: [[270, 298], [640, 236]],
    edit: L => { L.stages[1].cover = [{ x: 300, y: 425, r: 84 }, { x: 430, y: 385, r: 72 }]; } },
};

/** Nối các điểm đi qua thành đường mềm, lấy một điểm mỗi khoảng 20 đơn vị. */
const dirs = new Map<string, P>();
function smooth(pts: P[]): P[] {
  const key = (p: P) => p.join(), unit = ([x, y]: P): P => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const tan = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], own = unit([b[0] - a[0], b[1] - a[1]]), had = dirs.get(key(p));
    if (!had) { dirs.set(key(p), own); return own; }
    return (had[0] * own[0] + had[1] * own[1] < 0 ? [-had[0], -had[1]] : had) as P; // đi ngược chiều lối kia thì lật hướng
  });
  const out: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, u, v] = [pts[i], pts[i + 1], tan[i], tan[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(len / 20));
    for (let k = 0; k < n; k++) { const t = k / n, h = (x: number, y: number, m: number, w: number) => (2 * t ** 3 - 3 * t * t + 1) * x + (t ** 3 - 2 * t * t + t) * m * len + (-2 * t ** 3 + 3 * t * t) * y + (t ** 3 - t * t) * w * len; out.push([h(a[0], b[0], u[0], v[0]), h(a[1], b[1], u[1], v[1])]); }
  }
  out.push(pts[pts.length - 1]); return out.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}

const SCREENS = [[667, 375, 0, 0, 0], [800, 360, 0, 0, 0], [844, 390, 47, 34, 0], [852, 393, 59, 59, 21], [915, 412, 0, 0, 0], [956, 440, 62, 62, 0], [1024, 768, 0, 0, 20]], world = { width: 800, height: 450 };
const free = (x: number, y: number) => y >= 88 || (x > 300 && x < 640 && y >= 50) ? SCREENS.every(([LW, LH, l, r, b]) => {
  const ui = Math.max(0.75, Math.min((LW - l - r) / 640, (LH - b) / 360)), sc = baseScale({ LW, LH }, world), st = strips({ LW, LH, safe: { l, t: 0, r, b }, ui }, 2, true, 3), X = LW / 2 + (x - 400) * sc, Y = LH / 2 + (y - 225) * sc;
  return !(Y + 19 * sc > st.top && (X - 28 * sc < st.left || X + 28 * sc > st.right));
}) : false;
const flat = (dx: number, dy: number) => Math.hypot(dx, dy / 0.7);

for (const [n, S] of Object.entries(SHAPES)) {
  if (process.argv[2] && !process.argv[2].split(',').includes(n)) continue;
  const file = `src/data/levels/level${n}.json`, L = JSON.parse(readFileSync(file, 'utf8')), old = L.slots as any[], plan = (PLANS as any)[L.map];
  dirs.clear(); for (const [p, d] of S.dir ?? []) { const l = Math.hypot(...d); dirs.set(p.join(), [d[0] / l, d[1] / l]); }
  L.paths = S.paths.map(p => ({ points: smooth(p) })); L.cornerRadius = 200; L.roadWidth = 42; L.juice = true;
  const paths: Path[] = L.paths.map((p: any) => new Path(p.points, 200)); S.edit?.(L, paths);
  const road: { x: number; y: number; by: number[] }[] = [];
  paths.forEach((q, i) => { for (let d = 0; d < q.length; d += 8) { const o = q.at(d), had = road.find(r => Math.hypot(r.x - o.x, r.y - o.y) < 7); if (had) { if (!had.by.includes(i)) had.by.push(i); } else road.push({ x: o.x, y: o.y, by: [i] }); } });
  const keep: [number, number, number][] = [...(S.clear ?? []), [plan.station.x, plan.station.y - 12, 66], [plan.mast.x, plan.mast.y - 12, 40], ...(plan.station2 ? [[plan.station2.x, plan.station2.y - 12, 66] as [number, number, number]] : []), ...(L.lamps ?? []).map((o: any) => [o.x, o.y, 58]), ...(L.gates?.at ?? []).map((o: any) => [o.x, o.y, 46]), ...(L.crane ? [[L.crane.x, L.crane.y, 58] as [number, number, number]] : [])];
  const cand: { x: number; y: number; v: number; stage: number }[] = [];
  for (let x = 42; x <= 752; x += 5) for (let y = 50; y <= 392; y += 5) {
    if (!free(x, y) || road.some(r => flat(r.x - x, r.y - y) < 60 && Math.hypot(r.x - x, r.y - y) < 54) || keep.some(k => Math.hypot(k[0] - x, k[1] - y) < k[2])) continue;
    if (S.water && y > S.water[0] - 20 && y < S.water[1] + 20) continue;
    if (L.rail) { const [a, b] = L.rail.from, [c, d] = L.rail.to, l = Math.hypot(c - a, d - b); if (Math.abs((x - a) * (d - b) - (y - b) * (c - a)) / l < 56) continue; }
    const by = road.filter(r => flat(r.x - x, r.y - y) <= 128); if (by.length < 7) continue;
    cand.push({ x, y, v: by.length, stage: L.stages && by.filter(r => r.by.includes(0)).length < 7 ? by[0].by[0] : 0 });
  }
  const want = old.filter(o => !o.barge).length, out: typeof cand = [], gap = (c: { x: number; y: number }) => Math.min(...out.map(o => flat(o.x - c.x, (o.y - c.y) * 0.9)), 999);
  cand.sort((a, b) => b.v - a.v);
  for (const c of cand) if (out.length < Math.max(3, Math.round(want / 3)) && gap(c) >= 86) out.push(c);
  for (const st of L.stages?.map((_: any, i: number) => i + 1) ?? []) for (let k = 0; k < 2; k++) { const c = cand.find(c => c.stage === st && gap(c) >= 74); if (c) out.push(c); }
  for (const min of [66, 58]) while (out.length < want) { const c = cand.filter(c => gap(c) >= min).sort((a, b) => Math.min(gap(b), 110) + b.v * 0.6 - Math.min(gap(a), 110) - a.v * 0.6)[0]; if (!c) break; out.push(c); }
  const spots = [...out]; // giữ đúng thứ tự ô khoá và ô xà lan của màn cũ
  L.slots = old.map((o, i) => { if (o.barge) return { x: 300, y: 224, barge: { x: 520, y: 224 } }; const s = spots.shift(); const at = S.move?.[i]; return s && { x: at?.[0] ?? s.x, y: at?.[1] ?? s.y, ...(o.lock ? { lock: o.lock } : {}), ...(s.stage ? { stage: s.stage } : {}) }; }).filter(Boolean);
  L.heroes.forEach((h: any, i: number) => { const [x, y] = S.at[i], q = paths.map(p => ({ p, n: p.nearest(x, y) })).sort((a, b) => a.n.dist - b.n.dist)[0], o = q.p.at(q.n.along); h.x = Math.round(o.x); h.y = Math.round(o.y); });
  const hit = (name: string, o: any, r: number) => { const d = Math.min(...paths.map(q => q.nearest(o.x, o.y).dist)); if (d < r) console.log(`  màn ${n}: ${name} (${o.x},${o.y}) cách tim đường ${d.toFixed(0)}`); };
  hit('cột', plan.mast, 34); hit('khóm mạ', plan.sprout, 40); (L.lamps ?? []).forEach((l: any) => hit('đèn', l, 40)); if (L.crane) hit('cẩu', L.crane, 40);
  writeFileSync(file, JSON.stringify(L, (_, v) => v, 1).replace(/\{\s+("(?:x|enemy)"[^{}[\]]*?)\s+\}/g, (_, a) => `{ ${a.replace(/\s*\n\s*/g, ' ')} }`).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]').replace(/\],\s+\[(?=-?[\d.]+, -?[\d.]+\])/g, '], [') + '\n');
  console.log(`Màn ${n}: ${L.slots.length}/${old.length} ô, dài ${paths.map(q => Math.round(q.length)).join(' / ')}`);
}
