// Bản lưu có số phiên bản, ghi hai bản (A/B xen kẽ) để một bản hỏng vẫn còn bản kia.
// Có mã xuất để dán lại khi hệ thống dọn dữ liệu web.

import type { World } from '../core/sim';

export const SAVE_VERSION = 1;

export interface Meta {
  v: number;
  plays: number;
  wins: number;
  bestLives: number;
  settings: { speed: number };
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
  try { localStorage.setItem(`${base}.${target}`, env); } catch { /* đầy bộ nhớ: bỏ qua */ }
}

// ---- nâng cấp bản lưu cũ ----
// Mỗi khi đổi cấu trúc: tăng SAVE_VERSION và thêm một bước ở đây. Bản cũ luôn phải mở được.
const metaMigrations: Record<number, (m: any) => any> = {
  // 1: m => ({ ...m, v: 2, newField: 0 }),
};

export function migrateMeta(m: any): Meta {
  let cur = m && typeof m === 'object' ? m : {};
  let v = typeof cur.v === 'number' ? cur.v : 1;
  while (v < SAVE_VERSION && metaMigrations[v]) { cur = metaMigrations[v](cur); v = cur.v; }
  return {
    v: SAVE_VERSION,
    plays: num(cur.plays, 0), wins: num(cur.wins, 0), bestLives: num(cur.bestLives, 0),
    settings: { speed: [0.5, 1, 2].includes(cur.settings?.speed) ? cur.settings.speed : 1 },
  };
}
function num(x: unknown, d: number) { return typeof x === 'number' && isFinite(x) ? x : d; }

export function loadMeta(): Meta { return migrateMeta(readPair<Meta>(KEY + '.meta')); }
export function saveMeta(m: Meta) { writePair(KEY + '.meta', m); }

export function loadBattle(): BattleSave | null {
  const b = readPair<BattleSave>(KEY + '.battle');
  if (!b || b.v !== SAVE_VERSION || !b.world || b.world.result) return null;
  return b;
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

/** Xin trình duyệt giữ dữ liệu lâu dài (Safari có thể dọn dữ liệu web không dùng). */
export async function requestPersist(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
