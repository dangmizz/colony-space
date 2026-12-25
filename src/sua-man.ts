// Trình sửa màn nội bộ: vẽ đường, đặt bãi đáp và hero, xếp đợt, bấm chơi thử.
// Bản nháp nằm trong trình duyệt (khoá db84.thu). Xong thì chép JSON vào src/data/levels/.
// Không nằm trong phần giữ sẵn để chơi khi tắt mạng.

import { DATA, LevelDef, makeCtx } from './core/data';
import { PLANS } from './art/sprite/maps';
import { applyCommand, createWorld, step } from './core/sim';

const KEY = 'db84.thu';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('ve'), g = cv.getContext('2d')!;
type Tool = 'keo' | 'diem' | 'bai' | 'xoa';
const TOOLS: Record<Tool, [string, string]> = {
  keo: ['Kéo', 'Kéo điểm đường, bãi đáp hoặc hero tới chỗ mới.'],
  diem: ['Thêm điểm đường', 'Chạm để nối thêm điểm vào cuối đường đang chọn.'],
  bai: ['Thêm bãi đáp', 'Chạm để đặt một bãi đáp.'],
  xoa: ['Xoá', 'Chạm vào điểm đường hoặc bãi đáp để bỏ nó.'],
};
let tool: Tool = 'keo', pathSel = 0;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
let lv: LevelDef;
try { lv = JSON.parse(localStorage.getItem(KEY)!) ?? clone(DATA.levels.level1); } catch { lv = clone(DATA.levels.level1); }
const imgs = new Map<string, HTMLImageElement>();

type Pt = { get: () => { x: number; y: number }; set: (x: number, y: number) => void; del?: () => void; kind: 'diem' | 'bai' | 'hero' };
function points(): Pt[] {
  const out: Pt[] = [];
  lv.paths.forEach(p => p.points.forEach((q, i) => out.push({ kind: 'diem', get: () => ({ x: q[0], y: q[1] }), set: (x, y) => { q[0] = x; q[1] = y; }, del: () => { if (p.points.length > 2) p.points.splice(i, 1); } })));
  const ctx = ctxOf();
  lv.slots.forEach((s, i) => out.push({ kind: 'bai', get: () => (s.x !== undefined ? { x: s.x, y: s.y! } : ctx?.slots[i] ?? { x: 0, y: 0 }), set: (x, y) => { delete s.at; delete s.side; delete s.path; s.x = x; s.y = y; }, del: () => { lv.slots.splice(i, 1); } }));
  lv.heroes.forEach((h, i) => out.push({ kind: 'hero', get: () => (h.x !== undefined ? { x: h.x, y: h.y! } : ctx?.heroStarts[i] ?? { x: 0, y: 0 }), set: (x, y) => { const q = h as any; delete q.at; delete q.side; delete q.path; h.x = x; h.y = y; } }));
  return out;
}
function ctxOf() { try { DATA.levels.thu = { ...lv, id: 'thu', test: true }; return makeCtx('thu'); } catch { return null; } }

/** Những lỗi làm màn không chơi được hoặc chơi dở. */
function check(): string[] {
  const e: string[] = [], c = ctxOf();
  if (!c) return ['Đường hoặc bãi đáp thiếu số đo.'];
  lv.paths.forEach((p, i) => { const a = p.points[0], b = p.points[p.points.length - 1], ngoai = (q: number[]) => q[0] <= 0 || q[0] >= 800 || q[1] <= 0 || q[1] >= 450; if (!ngoai(a)) e.push(`Đường ${i + 1}: điểm đầu nên nằm ngoài mép bản đồ.`); if (!ngoai(b)) e.push(`Đường ${i + 1}: điểm cuối nên nằm ngoài mép bản đồ.`); });
  c.slots.forEach((s, i) => { if (c.paths.some(p => p.nearest(s.x, s.y).dist < lv.roadWidth / 2 + 14)) e.push(`Bãi đáp ${i + 1} đè lên đường.`); c.slots.forEach((q, j) => { if (j > i && Math.hypot(q.x - s.x, q.y - s.y) < 56) e.push(`Bãi đáp ${i + 1} và ${j + 1} quá sát nhau.`); }); });
  lv.waves.forEach((w, i) => { if (!w.length) e.push(`Đợt ${i + 1} chưa có địch.`); w.forEach(x => { if ((x.path ?? 0) >= lv.paths.length) e.push(`Đợt ${i + 1}: lối ${(x.path ?? 0) + 1} không có.`); }); });
  return e;
}

function draw() {
  const k = cv.width / 800, plan = PLANS[lv.map];
  g.setTransform(k, 0, 0, k, 0, 0);
  let im = imgs.get(lv.map);
  if (!im) { im = new Image(); im.src = `./art/${plan?.image ?? 'man_1.webp'}`; im.onload = draw; imgs.set(lv.map, im); }
  g.fillStyle = '#8f8985'; g.fillRect(0, 0, 800, 450);
  if (im.complete && im.naturalWidth) { g.globalAlpha = 0.75; g.drawImage(im, 0, 0, 800, 450); g.globalAlpha = 1; }
  const c = ctxOf();
  c?.paths.forEach((p, i) => {
    g.beginPath(); p.pts.forEach((q, j) => (j ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    g.lineJoin = 'round'; g.lineWidth = lv.roadWidth; g.strokeStyle = i === pathSel ? 'rgba(255,165,58,.4)' : 'rgba(127,228,255,.3)'; g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = '#1c1b1e'; g.stroke();
  });
  const dot = (x: number, y: number, r: number, col: string, t: string) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1c1b1e'; g.stroke(); g.fillStyle = '#1c1b1e'; g.font = '700 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + 0.5); };
  // điểm nằm ngoài mép vẫn vẽ ở sát mép cho dễ nắm
  const n = { diem: 0, bai: 0, hero: 0 };
  for (const p of points()) { const q = shown(p); dot(q.x, q.y, p.kind === 'bai' ? 15 : 9, p.kind === 'bai' ? '#ffa53a' : p.kind === 'hero' ? '#2bf5a6' : '#fff', p.kind === 'hero' ? 'H' : `${++n[p.kind]}`); }
  $('loi').textContent = check().join('\n');
  localStorage.setItem(KEY, JSON.stringify(lv));
}
const shown = (p: Pt) => { const q = p.get(); return { x: Math.max(9, Math.min(791, q.x)), y: Math.max(9, Math.min(441, q.y)) }; };

const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: Math.round((e.clientX - r.left) / r.width * 800), y: Math.round((e.clientY - r.top) / r.height * 450) }; };
const near = (x: number, y: number) => points().map(p => ({ p, d: Math.hypot(shown(p).x - x, shown(p).y - y) })).filter(o => o.d < 17).sort((a, b) => a.d - b.d)[0]?.p;
let held: Pt | undefined;
cv.onpointerdown = e => {
  const { x, y } = at(e);
  if (tool === 'keo') { held = near(x, y); cv.setPointerCapture(e.pointerId); return; }
  if (tool === 'diem') lv.paths[pathSel].points.push([x, y]);
  else if (tool === 'bai') lv.slots.push({ x, y });
  else near(x, y)?.del?.();
  draw(); panel();
};
// kéo sát mép thì đẩy hẳn ra ngoài, vì địch phải vào từ ngoài bản đồ
cv.onpointermove = e => { if (!held) return; const { x, y } = at(e), end = held.kind === 'diem', out = (v: number, m: number) => (end && v < 12 ? -20 : end && v > m - 12 ? m + 20 : v); held.set(out(x, 800), out(y, 450)); draw(); };
cv.onpointerup = () => { held = undefined; panel(); };

// ---------------- bảng bên phải ----------------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] { const n = document.createElement(tag); Object.assign(n, props); n.append(...kids); return n; }
const btn = (t: string, onclick: () => void, cls = '') => el('button', { textContent: t, onclick, className: cls });
const num = (v: number, set: (n: number) => void, stepBy = 1) => el('input', { type: 'number', value: `${v}`, step: `${stepBy}`, onchange(this: any) { set(+this.value || 0); draw(); } });
const pick = (v: string, opts: [string, string][], set: (s: string) => void) => { const s = el('select', { onchange(this: any) { set(this.value); draw(); panel(); } }); for (const [a, b] of opts) s.append(el('option', { value: a, textContent: b, selected: a === v })); return s; };
const row = (...k: (Node | string)[]) => el('div', { className: 'row' }, ...k);
const lab = (t: string, n: Node) => el('label', {}, t, n);

function tools() {
  $('cong').replaceChildren(...(Object.keys(TOOLS) as Tool[]).map(t => btn(TOOLS[t][0], () => { tool = t; tools(); }, tool === t ? 'on' : '')),
    btn('Chơi thử', () => { draw(); window.open('./?thu', 'db84-thu'); }, 'main'), btn('Máy chơi thử', quick));
  $('nhac').textContent = TOOLS[tool][1];
}
function panel() {
  const out: Node[] = [];
  out.push(row(lab('Mở từ', pick('', [['', 'chọn màn…'], ...DATA.levelOrder.map((id): [string, string] => [id, DATA.levels[id].name])], id => { if (id) { lv = clone(DATA.levels[id]); pathSel = 0; } })), lab('Nền', pick(lv.map, Object.keys(PLANS).map(k => [k, k]), v => { lv.map = v; }))));
  out.push(row(lab('Tên', el('input', { value: lv.name, onchange(this: any) { lv.name = this.value; draw(); } }))));
  out.push(row(lab('Vàng', num(lv.gold, v => { lv.gold = v; }, 10)), lab('Mạng', num(lv.lives, v => { lv.lives = v; })), lab('Cấp tháp', num(lv.maxTowerLevel, v => { lv.maxTowerLevel = Math.max(1, Math.min(4, v)); })), lab('Thưởng đợt', num(lv.waveBonus, v => { lv.waveBonus = v; }))));
  out.push(row(...Object.entries(DATA.towers).map(([id, t]) => lab('', el('span', {}, el('input', { type: 'checkbox', checked: lv.towers.includes(id), onchange(this: any) { lv.towers = this.checked ? [...lv.towers, id] : lv.towers.filter(x => x !== id); draw(); } }), ` ${t.name}`)))));
  out.push(el('h2', { textContent: 'Đường' }), row(...lv.paths.map((_, i) => btn(`Đường ${i + 1}`, () => { pathSel = i; draw(); panel(); }, i === pathSel ? 'on' : '')),
    btn('+ Đường', () => { lv.paths.push({ points: [[-20, 400], [400, 300], [820, 225]] }); pathSel = lv.paths.length - 1; draw(); panel(); }),
    ...(lv.paths.length > 1 ? [btn('Bỏ đường này', () => { lv.paths.splice(pathSel, 1); pathSel = 0; draw(); panel(); })] : [])));
  out.push(el('h2', { textContent: 'Đợt địch' }));
  const foes = Object.entries(DATA.enemies).map(([id, e]): [string, string] => [id, e.name]);
  lv.waves.forEach((w, i) => {
    const hp = w.reduce((a, x) => a + x.count * DATA.enemies[x.enemy].hp, 0);
    const box = el('div', { className: 'wave' }, row(`Đợt ${i + 1} · ${hp} máu`, btn('+ Nhóm', () => { w.push({ enemy: 'bogi', count: 5 }); draw(); panel(); }), btn('Bỏ', () => { lv.waves.splice(i, 1); draw(); panel(); })));
    w.forEach((x, j) => box.append(row(pick(x.enemy, foes, v => { x.enemy = v; }), lab('số', num(x.count, v => { x.count = Math.max(1, v); })), lab('trễ', num(x.delay ?? 0, v => { x.delay = v; })), ...(lv.paths.length > 1 ? [lab('lối', num((x.path ?? 0) + 1, v => { x.path = Math.max(0, v - 1); }))] : []), btn('×', () => { w.splice(j, 1); draw(); panel(); }))));
    out.push(box);
  });
  out.push(row(btn('+ Đợt', () => { lv.waves.push([{ enemy: 'bogi', count: 8 }]); draw(); panel(); })));
  const ta = el('textarea', { value: JSON.stringify(lv, null, 1) });
  out.push(el('h2', { textContent: 'Dữ liệu' }), ta, row(btn('Chép', () => { ta.select(); navigator.clipboard?.writeText(ta.value).catch(() => document.execCommand('copy')); }), btn('Nạp từ ô trên', () => { try { lv = JSON.parse(ta.value); pathSel = 0; draw(); panel(); } catch { $('loi').textContent = 'Dữ liệu dán vào không đọc được.'; } })));
  $('bang').replaceChildren(...out);
}

/** Máy chơi thử ngay trong trang: xây lần lượt các tháp đang mở vào mọi bãi rồi nâng cấp. */
function quick() {
  const errs = check(), c = ctxOf(); if (!c) return;
  const say = lv.towers.map(type => {
    const w = createWorld(c, 84); let i = 0;
    while (!w.result && w.tick < 30 * 60 * 25) {
      if (w.wave.phase === 'idle') applyCommand(w, c, { c: 'callWave' });
      if (w.tick % 15 === 0) {
        const pool = [type, ...lv.towers.filter(t => t !== type)];
        while (i < c.slots.length && applyCommand(w, c, { c: 'build', slot: i, type: i % 3 === 2 ? pool[1 + (i % Math.max(1, pool.length - 1))] ?? type : type }).ok) i++;
        if (i >= Math.min(5, c.slots.length)) for (const t of [...w.towers]) applyCommand(w, c, { c: 'upgrade', slot: t.slot, form: 'a' });
      }
      step(w, c); w.events.length = 0;
    }
    return `${DATA.towers[type].name} là chính: ${w.result === 'win' ? `thắng, còn ${w.lives} mạng` : w.result === 'lose' ? `thua ở đợt ${w.wave.started}` : 'chưa xong sau 25 phút'}`;
  });
  $('loi').textContent = [...errs, ...say].join('\n');
}

tools(); draw(); panel();
