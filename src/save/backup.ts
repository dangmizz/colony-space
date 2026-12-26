// Sao lưu ngoài localStorage: tự chép sang IndexedDB sau mỗi trận, và gửi đi bằng mã hoặc tệp (đổi máy, cho bạn bè).
// Mất localStorage (hệ thống dọn, bản lưu hỏng) thì lúc mở game tự lấy lại bản chép.

import { DATA } from '../core/data';
import type { World } from '../core/sim';
import { catchUp } from './growth';
import { clearBattle, exportFull, importFull, loadBattle, loadMeta, Meta, pack, saveBattle, saveMeta } from './save';

const KEEP = 5;
export interface Copy { at: number; wins: number; top: number; code: string }

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('db84', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('chep', { keyPath: 'at' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

/** Số thứ tự màn xa nhất đã thắng. */
export const topLevel = (m: Meta) => DATA.levelOrder.reduce((n, id, i) => (m.levels[id]?.wins ? i + 1 : n), 0);

export async function copies(): Promise<Copy[]> {
  try {
    const db = await open(), all = await done(db.transaction('chep').objectStore('chep').getAll()) as Copy[];
    db.close(); return all.sort((a, b) => b.at - a.at);
  } catch { return []; }
}

/** Chép tiến trình hiện tại; giữ bản xa nhất và mấy bản gần đây. Trả về false khi có tiến trình mà không chép được. */
export async function autoCopy(): Promise<boolean> {
  const m = loadMeta();
  if (!m.wins && !topLevel(m)) return true;
  const code = exportFull(m, loadBattle());
  try {
    const old = await copies();
    if (old[0]?.code === code) return true;
    const db = await open(), st = db.transaction('chep', 'readwrite').objectStore('chep');
    st.put({ at: Date.now(), wins: m.wins, top: topLevel(m), code } satisfies Copy);
    const best = [...old].sort((a, b) => b.top - a.top || b.wins - a.wins)[0];
    for (const c of old.slice(KEEP - 1)) if (c !== best) st.delete(c.at);
    const ok = await new Promise<boolean>(ok => { st.transaction.oncomplete = () => ok(true); st.transaction.onerror = st.transaction.onabort = () => ok(false); });
    db.close(); return ok;
  } catch { return false; /* trình duyệt chặn IndexedDB: vẫn còn hai bản trong localStorage */ }
}

/** Lúc mở game: localStorage trống trơn mà còn bản chép thì lấy lại. Trả về true nếu đã lấy. */
export async function rescue(): Promise<boolean> {
  const m = loadMeta();
  if (m.plays || m.wins || m.seenIntro) return false;
  const c = (await copies())[0];
  return !!c && restore(c.code);
}

/** Nạp một mã hoặc nội dung tệp; sai thì không đụng gì. */
export function restore(code: string): boolean {
  const b = importFull(code);
  if (!b) return false;
  saveMeta(b.meta);
  if (b.battle) saveBattle(b.battle); else clearBattle();
  return true;
}

/** Thay tiến trình trên máy bằng bản vừa đọc. Máy đã chơi rồi thì giữ nguyên cài đặt (tiếng, trợ năng) của máy. */
export function replaceWith(b: { meta: Meta; battle: World | null }) {
  const now = loadMeta();
  saveMeta(now.plays || now.wins ? { ...b.meta, settings: now.settings } : b.meta);
  if (b.battle) saveBattle(b.battle); else clearBattle();
}

/** Bản lưu soạn sẵn để gửi: mã ngắn chỉ có tiến trình, tệp thì kèm cả trận đang dở. Soạn trước vì iPhone chỉ cho chép và chia sẻ ngay lúc chạm. */
export async function prepareSend(): Promise<{ code: string; file: File }> {
  const m = loadMeta(), d = new Date(), z = (n: number) => `${n}`.padStart(2, '0');
  const name = `ColonySpace-man${topLevel(m)}-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}.txt`;
  return { code: await pack(m, null), file: new File([await pack(m, loadBattle())], name, { type: 'text/plain' }) };
}
const phone = () => /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
/** Gửi bản lưu: chép sẵn mã để dán vào tin nhắn, đồng thời mở bảng chia sẻ (máy tính thì tải tệp xuống). */
export async function send(o: { code: string; file: File }): Promise<string> {
  const copying = copyText(o.code);
  if (phone() && navigator.canShare?.({ files: [o.file] })) {
    const shared = await navigator.share({ files: [o.file] }).then(() => true, () => false), ok = await copying;
    return shared ? 'Đã gửi.' : ok ? 'Chưa gửi tệp. Mã đã chép sẵn, dán thẳng vào tin nhắn cũng được.' : 'Chưa gửi.';
  }
  const ok = await copying, a = document.createElement('a');
  a.href = URL.createObjectURL(o.file); a.download = o.file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return ok ? 'Đã chép mã và tải tệp. Gửi cái nào cũng được.' : `Đã tải ${o.file.name}`;
}
const copyText = async (s: string) => { try { await navigator.clipboard.writeText(s); return true; } catch { return false; } };
/** Mời bạn chơi: gửi đường dẫn game, không kèm bản lưu. */
export async function invite(): Promise<string> {
  const url = location.origin + location.pathname;
  if (phone() && navigator.share) { try { await navigator.share({ title: 'Colony Space', url }); return ''; } catch (e) { if ((e as Error).name === 'AbortError') return ''; } }
  return await copyText(url) ? `Đã chép đường dẫn, dán vào tin nhắn là gửi được:\n${url}` : `Gửi bạn bè đường dẫn này:\n${url}`;
}

/** Mở thẳng tới màn `n` (đếm từ 1): các màn trước tính là đã thắng 2 sao, màn nào đã chơi thì giữ nguyên. */
export function jumpTo(n: number) {
  const m = loadMeta();
  const skipped = DATA.levelOrder.slice(0, n - 1).filter(id => !m.levels[id]?.wins);
  skipped.forEach(id => { m.levels[id] = { stars: 2, bestLives: 12, wins: 1, diff: -1 }; });
  catchUp(m, skipped);
  m.seenIntro = true; if (!m.seen.includes('map.pan')) m.seen.push('map.pan');
  saveMeta(m);
}
