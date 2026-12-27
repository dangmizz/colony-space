// Bản lưu có số phiên bản, ghi hai bản (A/B xen kẽ) để một bản hỏng vẫn còn bản kia.
// Có mã xuất để dán lại khi hệ thống dọn dữ liệu web.

import { DATA } from '../core/data';
import { caMark, TRIALS } from '../core/modes';
import { migrateWorld, World } from '../core/sim';
import { catchUp, Item, readGrowth } from './growth';

export const SAVE_VERSION = 5;

export interface LevelProgress { stars: number; bestLives: number; wins: number; /** Độ khó cao nhất đã thắng (0–3), -1 nếu chưa rõ. */ diff: number }
export interface Meta {
  v: number;
  plays: number;
  wins: number;
  bestLives: number;
  settings: { speed: number; music: boolean; sfx: boolean; /** Tiết kiệm pin: vẽ 30 khung mỗi giây. */ eco: boolean;
    /** Trợ năng: chữ lớn, giảm chớp, tắt rung, thêm ký hiệu bên cạnh màu. */ big: boolean; calm: boolean; still: boolean; marks: boolean };
  /** Đã xem mở đầu và truyện tranh. */
  seenIntro: boolean;
  levels: Record<string, LevelProgress>;
  /** Nâng cấp ngoài trận đã mua (chia lại miễn phí). */
  upgrades: string[];
  /** Những lần đầu đã thấy: thẻ địch mới, mẹo hướng dẫn, tháp mới mở. */
  seen: string[];
  /** Lõi Năng Lượng, túi vật phẩm, ba món mang vào trận và độ khó đang chọn. */
  cores: number;
  items: Record<string, number>;
  loadout: string[];
  difficulty: number;
  /** Hai hero mang vào trận, chọn được khi đã có người thứ ba. */
  team: string[];
  /** Năm tháp mang vào trận, chọn được từ khi có hơn năm. */
  kit: string[];
  /** Thử thách đã xong ("level1.red"), thành tựu đã nhận, mảnh nhật ký đã nhặt (mã màn), số đợt giữ được ở Vô Tận theo bản đồ. */
  trials: string[]; done: string[]; logs: string[]; endless: Record<string, number>;
  /** Bộ đếm cộng dồn mọi trận, và các dạng tháp cấp 4 đã dùng. */
  stat: Record<string, number>; forms: string[];
  /** Từ v5: EXP và ba nhánh kỹ năng của từng hero; kho đồ, linh kiện, và số lần liền chưa gặp món tím, món cam. */
  exp: Record<string, number>; pick: Record<string, number[]>; gear: Item[]; parts: number; luck: number[];
  /** Cấp tuyệt chiêu từng hero và Thả Dù ("drop"), 1 thì không ghi; số lần thắng lại từng màn thường để lấy món riêng. */
  ult: Record<string, number>; farm: Record<string, number>;
  /** Ca trực theo số thứ tự ngày: điểm cao nhất, và mức đã nhận thưởng (1 Đồng, 2 Bạc, 3 Vàng). Chỉ giữ 30 ngày gần nhất. */
  ca: Record<string, number>; caWon: Record<string, number>;
}
export interface BattleSave { v: number; savedAt: number; world: World }

interface Envelope<T> { seq: number; sum: string; data: T }

const KEY = 'db84';

function checksum(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

function readSlot<T>(name: string): Envelope<T> | null {
  try {
    const raw = localStorage.getItem(name);
    if (!raw) return null;
    const env = JSON.parse(raw) as Envelope<T>;
    if (checksum(JSON.stringify(env.data)) !== env.sum) return null;
    return env;
  } catch { return null; }
}

function readPair<T>(base: string): T | null {
  const a = readSlot<T>(base + '.A'), b = readSlot<T>(base + '.B');
  const best = !a ? b : !b ? a : a.seq >= b.seq ? a : b;
  return best ? best.data : null;
}

function writePair<T>(base: string, data: T) {
  const a = readSlot<T>(base + '.A'), b = readSlot<T>(base + '.B');
  const seq = Math.max(a?.seq ?? 0, b?.seq ?? 0) + 1;
  // Ghi đè bản cũ hơn, giữ nguyên bản mới hơn cho tới lần ghi sau.
  const target = !a ? 'A' : !b ? 'B' : a.seq <= b.seq ? 'A' : 'B';
  const json = JSON.stringify(data);
  const env = `{"seq":${seq},"sum":"${checksum(json)}","data":${json}}`;
  let ok = true; try { localStorage.setItem(`${base}.${target}`, env); } catch { ok = false; /* đầy bộ nhớ: bản cũ vẫn còn nguyên */ }
  if (ok !== wrote) { wrote = ok; told(ok); }
}
let wrote = true, told: (ok: boolean) => void = () => {};
/** Báo khi việc lưu bắt đầu hỏng, và khi lưu lại được. */
export function onWrite(f: (ok: boolean) => void) { told = f; if (!wrote) f(false); }

// ---- nâng cấp bản lưu cũ ----
// Mỗi khi đổi cấu trúc: tăng SAVE_VERSION và thêm một bước ở đây. Bản cũ luôn phải mở được.
const metaMigrations: Record<number, (m: any) => any> = {
  // Phase 0 → Phase 1: thêm tiến trình màn, sao, nâng cấp. Người đã thắng màn 1 ở Phase 0 được tính 1 lần thắng, chưa có sao.
  1: m => ({ ...m, v: 2, seenIntro: false, levels: {}, upgrades: [], seen: [] }),
  // Phase 1 → Phase 2: vật phẩm và độ khó. Sao đã có đổi thành Lõi, mỗi sao 2 Lõi.
  2: m => ({ ...m, v: 3, cores: 2 * Object.values<any>(m.levels ?? {}).reduce((a, p) => a + num(p?.stars, 0), 0), items: {}, loadout: [], difficulty: 1 }),
  // Phase 4 → Phase 5: thử thách, thành tựu, nhật ký, Vô Tận. Trường mới có mặc định ở migrateMeta.
  3: m => ({ ...m, v: 4 }),
  // Cấp hero và trang bị: màn đã thắng được bù EXP và đồ ở cuối migrateMeta.
  4: m => ({ ...m, v: 5 }),
};

export function migrateMeta(m: any): Meta {
  let cur = m && typeof m === 'object' ? m : {};
  let v = typeof cur.v === 'number' ? cur.v : 1; const old = v < 5;
  while (v < SAVE_VERSION && metaMigrations[v]) { cur = metaMigrations[v](cur); v = cur.v; }
  const levels: Record<string, LevelProgress> = {};
  if (cur.levels && typeof cur.levels === 'object') {
    for (const [id, p] of Object.entries<any>(cur.levels)) {
      levels[id] = { stars: Math.max(0, Math.min(3, num(p?.stars, 0))), bestLives: num(p?.bestLives, 0), wins: num(p?.wins, 0), diff: Math.max(-1, Math.min(3, Math.round(num(p?.diff, num(p?.wins, 0) > 0 ? 1 : -1)))) };
    }
  }
  const strs = (x: unknown) => (Array.isArray(x) ? x.filter(s => typeof s === 'string') : []);
  const items: Record<string, number> = {};
  const nums = (x: any) => { const o: Record<string, number> = {}; if (x && typeof x === 'object') for (const [k, n] of Object.entries<any>(x)) if (num(n, 0) > 0) o[k] = Math.floor(n); return o; };
  const days = (x: unknown, top: number) => Object.fromEntries(Object.entries(nums(x)).filter(([d]) => /^\d{5}$/.test(d)).sort((a, b) => +a[0] - +b[0]).slice(-30).map(([d, n]) => [d, Math.min(top, n)]));
  const once = (x: unknown) => [...new Set(strs(x))];
  if (cur.items && typeof cur.items === 'object') for (const [id, n] of Object.entries<any>(cur.items)) if (num(n, 0) > 0) items[id] = Math.min(99, Math.floor(n));
  const out: Meta = {
    v: SAVE_VERSION,
    plays: num(cur.plays, 0), wins: num(cur.wins, 0), bestLives: num(cur.bestLives, 0),
    settings: {
      speed: [1, 1.5, 2].includes(cur.settings?.speed) ? cur.settings.speed : 1,
      music: cur.settings?.music !== false, sfx: cur.settings?.sfx !== false, eco: cur.settings?.eco === true,
      big: cur.settings?.big === true, calm: cur.settings?.calm === true, still: cur.settings?.still === true, marks: cur.settings?.marks === true,
    },
    seenIntro: cur.seenIntro === true,
    levels, upgrades: strs(cur.upgrades), seen: strs(cur.seen),
    cores: Math.max(0, Math.floor(num(cur.cores, 0))), items, loadout: strs(cur.loadout).slice(0, 3), difficulty: Math.max(0, Math.min(3, Math.round(num(cur.difficulty, 1)))),
    team: strs(cur.team).filter(id => DATA.heroes[id]).slice(0, 2),
    kit: strs(cur.kit).filter(id => DATA.towers[id]).slice(0, DATA.rules.towerSlots),
    trials: once(cur.trials).filter(t => TRIALS.some(k => t.endsWith('.' + k)) && !!DATA.levels[t.split('.')[0]]), done: once(cur.done), logs: once(cur.logs).filter(id => !!DATA.levels[id]),
    endless: nums(cur.endless), ca: days(cur.ca, 99999), caWon: days(cur.caWon, 3), stat: nums(cur.stat), forms: once(cur.forms), ...readGrowth(cur),
  };
  if (old) catchUp(out, DATA.levelOrder.filter(id => out.levels[id]?.wins));
  return out;
}
function num(x: unknown, d: number) { return typeof x === 'number' && isFinite(x) ? x : d; }

export function loadMeta(): Meta { return migrateMeta(readPair<Meta>(KEY + '.meta')); }
export function saveMeta(m: Meta) { writePair(KEY + '.meta', m); }

/** Hero đã gia nhập: người có mặt ở mọi màn đã thắng. */
export function heroesOwned(m: Meta) {
  const own = new Set<string>();
  for (const id of DATA.levelOrder) if (m.levels[id]?.wins) { for (const h of DATA.levels[id].heroes) own.add(h.id); for (const h of DATA.levels[id].joined ?? []) own.add(h); }
  return Object.keys(DATA.heroes).filter(id => own.has(id));
}
/** Hai hero đang được chọn ra trận; chưa chọn thì là hai người đầu đội. */
export function squad(m: Meta): string[] {
  const own = heroesOwned(m), t = m.team.filter(id => own.includes(id));
  return [...t, ...own.filter(id => !t.includes(id))].slice(0, 2);
}
/** Cho `id` ra trận thay `out`, người còn lại đứng nguyên chỗ. */
export function swapHero(m: Meta, out: string, id: string) {
  const s = squad(m);
  if (!s.includes(id) && heroesOwned(m).includes(id)) m.team = s.map(x => (x === out ? id : x));
}
/** Đội hai hero người chơi chọn cho màn này; null khi chưa có ai để chọn, hoặc màn chưa thắng còn có người sắp nhập đội. */
export function teamFor(m: Meta, levelId: string): string[] | null {
  const L = DATA.levels[levelId], own = heroesOwned(m);
  if (!L || L.test || L.ca || own.length < 3 || L.heroes.length < 2 || (!m.levels[levelId]?.wins && L.heroes.some(h => h.joinWave))) return null;
  return squad(m);
}

/** Năm tháp mang vào màn này; null khi màn có đủ chỗ cho mọi tháp. Tháp mới nhất luôn có trong bộ gợi ý. */
export function kitFor(m: Meta, levelId: string): string[] | null {
  const all = DATA.levels[levelId]?.towers ?? [], n = DATA.rules.towerSlots;
  if (all.length <= n || DATA.levels[levelId].test) return null;
  const t = m.kit.filter(id => all.includes(id)); if (t.length) return all.filter(id => t.slice(0, n).includes(id));
  // chưa từng chọn mà vào thẳng trận: lấy tháp mới nhất rồi tới các tháp đầu
  const fill = [all[all.length - 1], ...all].filter((id, i, a) => a.indexOf(id) === i), pick = fill.slice(0, n);
  return all.filter(id => pick.includes(id));
}
/** Chương xa nhất đã mở. */
export function chapterOf(m: Meta) { return DATA.levelOrder.reduce((c, id, i) => (i === 0 || m.levels[DATA.levelOrder[i - 1]]?.wins ? Math.max(c, DATA.levels[id].chapter ?? 1) : c), 1); }

/** Tổng sao đã đạt và số sao còn rảnh để mua nâng cấp. */
/** Sao của một vùng, và những vùng đủ sao để gửi viện binh trong trận cuối. */
export function regionStars(m: Meta, chapter: number) { return DATA.levelOrder.reduce((a, id) => a + ((DATA.levels[id].chapter ?? 1) === chapter ? m.levels[id]?.stars ?? 0 : 0), 0); }
export function aidFrom(m: Meta) { return [1, 2, 3, 4].filter(c => regionStars(m, c) >= DATA.rules.aidStars); }
export function trueEnding(m: Meta) { return aidFrom(m).length === 4 && regionStars(m, 5) >= DATA.rules.aidStars; }
export function starsTotal(m: Meta) { return Object.values(m.levels).reduce((a, p) => a + p.stars, 0); }

export function loadBattle(): BattleSave | null {
  const b = readPair<BattleSave>(KEY + '.battle');
  if (!b || !b.world || b.world.result) return null;
  if (b.v > SAVE_VERSION) return null;
  // ca trực đã soạn lại đề (hoặc ca của bản mẫu): trận dở không khớp nữa thì bỏ
  if (b.world.mode === 'ca') { const c = DATA.levels[b.world.levelId]?.ca; if (!c || b.world.ca !== caMark(c)) return null; }
  try { return { ...b, v: SAVE_VERSION, world: migrateWorld(b.world) }; } catch { return null; }
}
export function saveBattle(world: World) {
  writePair<BattleSave>(KEY + '.battle', { v: SAVE_VERSION, savedAt: Date.now(), world: { ...world, events: [] } });
}
export function clearBattle() {
  localStorage.removeItem(KEY + '.battle.A');
  localStorage.removeItem(KEY + '.battle.B');
}

/** Mã lưu: tiến trình (không gồm trận đang dở), dạng chữ để chép và dán. */
export function exportCode(m: Meta): string {
  const json = JSON.stringify(m);
  const b64 = btoa(unescape(encodeURIComponent(json)));
  return `DB84-${checksum(json)}-${b64}`;
}
export function importCode(code: string): Meta | null {
  const m = code.trim().match(/^DB84-([0-9a-z]+)-([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  try {
    const json = decodeURIComponent(escape(atob(m[2])));
    if (checksum(json) !== m[1]) return null;
    return migrateMeta(JSON.parse(json));
  } catch { return null; }
}

/** Mã đầy đủ: tiến trình kèm trận đang dở. Mã DB84- cũ vẫn nạp được. */
export function exportFull(m: Meta, b: BattleSave | null): string {
  const json = JSON.stringify({ meta: m, battle: b?.world ?? null });
  return `DB84F-${checksum(json)}-${btoa(unescape(encodeURIComponent(json)))}`;
}
export function importFull(code: string): { meta: Meta; battle: World | null } | null {
  const m = code.trim().match(/^DB84F-([0-9a-z]+)-([A-Za-z0-9+/=]+)$/);
  if (!m) { const old = importCode(code); return old && { meta: old, battle: null }; }
  try {
    const json = decodeURIComponent(escape(atob(m[2])));
    if (checksum(json) !== m[1]) return null;
    const o = JSON.parse(json);
    let battle: World | null = null;
    try { battle = o.battle ? migrateWorld(o.battle) : null; } catch { /* trận dở quá cũ: chỉ lấy tiến trình */ }
    return { meta: migrateMeta(o.meta), battle };
  } catch { return null; }
}

async function pipe(b: Uint8Array, t: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());
}
/** Mã nén để gửi đi, ngắn hơn mã DB84F- nhiều, nhất là khi đã chơi xa. Máy quá cũ không nén được thì trả về mã DB84F-. */
export async function pack(m: Meta, b: BattleSave | null): Promise<string> {
  if (typeof CompressionStream === 'undefined') return exportFull(m, b);
  const json = JSON.stringify({ meta: m, battle: b?.world ?? null }), z = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  let bin = ''; for (const x of z) bin += String.fromCharCode(x);
  return `CS1-${checksum(json)}-${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
/** Tìm và đọc mã lưu nằm trong một đoạn chữ bất kỳ (tin nhắn, tệp), nhận cả mã nén lẫn hai kiểu mã cũ. */
export async function unpack(text: string): Promise<{ meta: Meta; battle: World | null } | null> {
  for (const s of [text, text.replace(/\s+/g, '')]) { // tin nhắn có thể bẻ mã thành nhiều dòng
    const old = s.match(/DB84F?-[0-9a-z]+-[A-Za-z0-9+/=]+/), got = old && importFull(old[0]);
    if (got) return got;
    const m = s.match(/CS1-([0-9a-z]+)-([\w-]+)/);
    if (!m) continue;
    try {
      const bin = atob(m[2].replace(/-/g, '+').replace(/_/g, '/')), json = new TextDecoder().decode(await pipe(Uint8Array.from(bin, c => c.charCodeAt(0)), new DecompressionStream('deflate-raw')));
      if (checksum(json) !== m[1]) continue;
      const o = JSON.parse(json); let battle: World | null = null;
      try { battle = o.battle ? migrateWorld(o.battle) : null; } catch { /* trận dở quá cũ: chỉ lấy tiến trình */ }
      return { meta: migrateMeta(o.meta), battle };
    } catch { /* mã hỏng */ }
  }
  return null;
}

/** Xin trình duyệt giữ dữ liệu lâu dài (Safari có thể dọn dữ liệu web không dùng). */
export async function requestPersist(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
