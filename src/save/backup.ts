// Sao lưu ngoài localStorage: tự chép sang IndexedDB sau mỗi trận, và lưu ra tệp để người chơi cất vào Tệp/iCloud.
// Mất localStorage (hệ thống dọn, bản lưu hỏng) thì lúc mở game tự lấy lại bản chép.

import { DATA } from '../core/data';
import { clearBattle, exportFull, importFull, loadBattle, loadMeta, Meta, saveBattle, saveMeta } from './save';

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

/** Chép tiến trình hiện tại; giữ bản xa nhất và mấy bản gần đây. */
export async function autoCopy() {
  const m = loadMeta();
  if (!m.wins && !topLevel(m)) return;
  const code = exportFull(m, loadBattle());
  try {
    const old = await copies();
    if (old[0]?.code === code) return;
    const db = await open(), st = db.transaction('chep', 'readwrite').objectStore('chep');
    st.put({ at: Date.now(), wins: m.wins, top: topLevel(m), code } satisfies Copy);
    const best = [...old].sort((a, b) => b.top - a.top || b.wins - a.wins)[0];
    for (const c of old.slice(KEEP - 1)) if (c !== best) st.delete(c.at);
    await new Promise<void>(ok => { st.transaction.oncomplete = () => ok(); st.transaction.onerror = () => ok(); });
    db.close();
  } catch { /* trình duyệt chặn IndexedDB: vẫn còn hai bản trong localStorage */ }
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

/** Lưu ra tệp: iPhone mở bảng chia sẻ (Lưu vào Tệp), máy khác thì tải xuống. */
export async function saveFile(): Promise<string> {
  const m = loadMeta(), d = new Date(), z = (n: number) => `${n}`.padStart(2, '0');
  const name = `ColonySpace-man${topLevel(m)}-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}.txt`, code = exportFull(m, loadBattle());
  const f = new File([code], name, { type: 'text/plain' });
  const mark = () => { try { localStorage.setItem('db84.tep', JSON.stringify({ at: Date.now(), top: topLevel(m) })); } catch { /* */ } };
  if (navigator.canShare?.({ files: [f] }) && /iPhone|iPad|Android/.test(navigator.userAgent)) {
    try { await navigator.share({ files: [f] }); mark(); return 'Đã lưu ra tệp.'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'Chưa lưu.'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  mark(); return `Đã tải ${name}`;
}
/** Màn xa nhất trong tệp lưu gần nhất; -1 là chưa lưu ra tệp lần nào. */
export function fileTop(): number { try { return JSON.parse(localStorage.getItem('db84.tep') ?? '').top ?? -1; } catch { return -1; } }

/** Mở thẳng tới màn `n` (đếm từ 1): các màn trước tính là đã thắng 2 sao, màn nào đã chơi thì giữ nguyên. */
export function jumpTo(n: number) {
  const m = loadMeta();
  DATA.levelOrder.slice(0, n - 1).forEach(id => { if (!m.levels[id]?.wins) m.levels[id] = { stars: 2, bestLives: 12, wins: 1, diff: -1 }; });
  m.seenIntro = true; if (!m.seen.includes('map.pan')) m.seen.push('map.pan');
  saveMeta(m);
}
