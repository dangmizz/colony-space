import './phong.css';
import * as save from './save/save';
import * as backup from './save/backup';
import tutorial from './data/tutorial.json';
import { Application } from 'pixi.js';
import { Screen, settings } from './app/screen';
import { perf } from './app/perf';
import { applySettings } from './app/settings';
import type { Mode } from './core/modes';
import { battleFiles, MAP_FILES } from './app/needs';
import { updates } from './app/updates';
import { Title } from './app/title';
import { Comic, comicFiles, Page } from './app/comic';
import story from './data/story.json';
import { WorldMap } from './app/worldmap';
import { Battle, BattleResult } from './app/battle';
import { clearBattle, loadBattle, loadMeta, requestPersist, saveMeta, trueEnding } from './save/save';
import { C } from './app/draw';
import { audio } from './audio/audio';
import { Art } from './art/registry';
import { DATA } from './core/data';
import { autoCopy, rescue } from './save/backup';
import type { Scene } from './app/screen';

async function boot() {
  const app = new Application();
  await app.init({
    background: C.ink, antialias: true, autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    width: window.innerWidth, height: window.innerHeight,
  });
  document.getElementById('app')!.appendChild(app.canvas);
  // Nạp hết ảnh và phông rồi mới vào game: trong trận không có món nào hiện ra muộn.
  const load = document.getElementById('nap')!, barEl = load.querySelector('i') as HTMLElement;
  const DAU = 'ĂÂĐÊÔƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ aZ09';
  await Promise.all([
    Art.need(['momay.webp']), rescue(),
    Art.load(k => { barEl.style.width = `${Math.round(k * 100)}%`; }),
    ...['700 20px "Chakra Petch"', '600 14px "Be Vietnam Pro"', '700 14px "Be Vietnam Pro"'].map(f => document.fonts.load(f, DAU).catch(() => [])),
  ]);
  load.remove();
  const screen = new Screen(app); perf.attach(app);
  const meta = loadMeta(); applySettings(meta);
  audio.setMusic(meta.settings.music);
  audio.setSfx(meta.settings.sfx);

  // Luồng 15 phút đầu: màn mở máy → truyện tranh (lần đầu) → bản đồ vùng → trận → bản đồ...
  // Mỗi cảnh khai ảnh trọn khổ nó cần: nạp xong mới đổi cảnh, đổi xong thì bỏ ảnh của cảnh cũ cho nhẹ bộ nhớ.
  let turn = 0;
  /** Tải hụt ảnh của cảnh sắp mở: đứng yên ở cảnh cũ và cho thử lại. Trận đã xong thì không có đường lui nên chỉ có nút Thử lại. */
  const retryCard = (retry: () => void, back: boolean) => {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="card"><div class="in"><h2>Chưa tải được hình</h2><p class="hint">Kiểm tra mạng rồi thử lại. Tiến trình đã lưu.</p><div class="row">${back ? '<button>Để sau</button>' : ''}<button class="primary">Thử lại</button></div></div></div>`;
    m.querySelectorAll('button').forEach(b => { b.onclick = () => { m.remove(); if (b.className) retry(); }; });
    document.body.appendChild(m);
  };
  const change = async (files: string[], make: () => Scene) => {
    const me = ++turn, wait = setTimeout(() => document.body.classList.add('cho'), 250);
    // bảng đang mở trên bản đồ có thể bỏ bớt ảnh trong lúc chờ: nạp tới khi đủ
    try { do await Art.need(files); while (!Art.ready(files) && me === turn); } catch (e) { console.warn(e); if (me === turn) retryCard(() => change(files, make), !(screen.scene instanceof Battle)); return; }
    finally { clearTimeout(wait); document.body.classList.remove('cho'); }
    if (me !== turn) return; // đã có lệnh đổi cảnh khác
    screen.setScene(make()); Art.keep(files);
  };
  const toTitle = () => change(['momay.webp'], () => new Title(screen, { start: onStart, resume: () => resumeBattle() }));
  const worldMap = (r?: BattleResult) => change(MAP_FILES, () => new WorldMap(screen, { play: startBattle, title: toTitle }, r));
  /** Thắng trận cuối: chiếu cảnh kết rồi mới đi tiếp. */
  const ending = (next: () => void) => { const pages: Page[] = story.ending[trueEnding(loadMeta()) ? 'true' : 'open']; return change(comicFiles(pages), () => { audio.music('ending'); return new Comic(screen, next, pages); }); };
  /** Hạ boss vùng lần đầu (theo cốt truyện mới): vài khung truyện dẫn sang chương sau. Tải hình hụt thì bỏ qua, lần thắng sau chiếu lại. */
  const chapter = async (r: BattleResult, next: () => void) => {
    const pages = (story.chapters as unknown as Record<string, Page[] | undefined>)[r.levelId], key = 'st.chapter.' + r.levelId;
    if (!r.won || r.mode || !pages || loadMeta().seen.includes(key)) return next();
    try { await Art.need(comicFiles(pages)); } catch { return next(); }
    return change(comicFiles(pages), () => { const m = loadMeta(); m.seen.push(key); saveMeta(m); return new Comic(screen, next, pages); });
  };
  const toMap = (r?: BattleResult) => { if (r) void autoCopy(); if (r?.won && !r.mode && DATA.levels[r.levelId]?.finale) return ending(() => worldMap(r)); if (draft) return startBattle('thu', false); return r ? chapter(r, () => worldMap(r)) : worldMap(); };
  function onStart() {
    requestPersist();
    const m = loadMeta();
    if (!m.seenIntro) {
      change(['truyen0.webp', 'truyen1.webp', 'truyen2.webp', 'truyen3.webp'], () => new Comic(screen, () => { const mm = loadMeta(); mm.seenIntro = true; saveMeta(mm); toMap(); }));
    } else toMap();
  }
  function resumeBattle() {
    const b = loadBattle();
    if (!b) { toMap(); return; }
    startBattle(b.world.levelId, true, b.world.mode);
  }
  function startBattle(levelId: string, resume: boolean, mode?: Mode): Promise<void> {
    requestPersist(); void autoCopy();
    let restored = undefined;
    if (resume) {
      const b = loadBattle();
      if (b && b.world.levelId === levelId && b.world.mode === mode) restored = b.world;
    } else clearBattle();
    const deps = { screen, levelId, mode, toMap, restart: () => { startBattle(levelId, false, mode); }, reload: () => { startBattle(levelId, true, mode); },
      again: (r: BattleResult) => { const next = () => { startBattle(levelId, false, mode); }; if (r.firstWin && DATA.levels[levelId]?.finale) ending(next); else chapter(r, next); } };
    return change(battleFiles(loadMeta(), levelId, mode, restored), () => {
      try { return new Battle(deps, restored); } catch (e) {
        // Bản lưu trận hỏng hoặc không khớp dữ liệu: bỏ và mở trận mới.
        console.error(e);
        clearBattle();
        return new Battle(deps);
      }
    });
  }

  // Bấm "Chơi thử" trong trình sửa màn thì mở ?thu: nạp màn đang sửa, không ghi tiến trình.
  const draft = new URLSearchParams(location.search).has('thu') && localStorage.getItem('db84.thu');
  // Máy đỡ nóng: cảnh đứng yên (bản đồ, bảng, tạm dừng) chỉ vẽ 30 khung mỗi giây, trong trận và lúc đang chạm thì vẽ đủ 60.
  // Đặt 70 và 32 chứ không phải 60 và 30: PixiJS làm tròn xuống mili giây nên đặt đúng 60 thì màn 60 Hz cứ hơn chục khung lại bỏ một.
  app.ticker.maxFPS = 70;
  // Rời ứng dụng ở bất kỳ cảnh nào thì tắt tiếng; cảnh trận tự tạm dừng và lưu riêng.
  document.addEventListener('visibilitychange', () => { audio.suspend(document.hidden); if (!document.hidden) updates.check(); });
  save.onWrite(ok => { const n = document.getElementById('loi-luu')!; n.hidden = ok; });
  app.ticker.add(t => { screen.scene?.update(t.deltaMS); app.ticker.maxFPS = screen.busy && !settings.eco ? 70 : 32; });
  if (draft) { DATA.levels.thu = { ...JSON.parse(draft), id: 'thu', test: true }; startBattle('thu', false); }
  else toTitle();
  (window as any).__db84 = { story: () => story, screen, app, startBattle, toMap, toTitle, art: Art, audio, loadMeta, saveMeta, save, backup, lessons: tutorial.lessons };
}

boot().catch(e => {
  console.error(e);
  const n = document.getElementById('nap');
  if (n) { n.innerHTML = '<p>Chưa tải được hình. Kiểm tra mạng rồi thử lại.</p><button>Thử lại</button>'; n.querySelector('button')!.onclick = () => location.reload(); }
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // cài lỗi (mạng chập chờn, máy chủ bận) thì thử lại sau 5, 20, 60 giây, khỏi chờ lần mở game sau
  let tries = 0, watched: ServiceWorker | null = null;
  const install = async () => {
    const again = (e: unknown) => { console.warn('SW', e); if (tries < 3) setTimeout(install, [5, 20, 60][tries++] * 1000); };
    const watch = (w: ServiceWorker | null) => {
      if (!w || w === watched) return;
      watched = w; let done = false;
      w.addEventListener('statechange', () => { if (w.state === 'installed') done = true; if (w.state === 'redundant' && !done) again('cài dở'); });
    };
    try {
      const reg = await navigator.serviceWorker.register('./sw.js'); updates.watch(reg);
      watch(reg.installing);
      reg.onupdatefound = () => { watch(reg.installing); updates.watch(reg); };
      if (tries && reg.active && !reg.installing) await reg.update();
    } catch (e) { again(e); }
  };
  window.addEventListener('load', () => install());
}
