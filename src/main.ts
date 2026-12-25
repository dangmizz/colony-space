import './phong.css';
import { Application } from 'pixi.js';
import { Screen } from './app/screen';
import { Title } from './app/title';
import { Comic } from './app/comic';
import { WorldMap } from './app/worldmap';
import { Battle, BattleResult } from './app/battle';
import { clearBattle, loadBattle, loadMeta, requestPersist, saveMeta } from './save/save';
import { C } from './app/draw';
import { audio } from './audio/audio';
import { Art } from './art/registry';
import { DATA } from './core/data';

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
    Art.load(k => { barEl.style.width = `${Math.round(k * 100)}%`; }),
    ...['700 20px "Chakra Petch"', '600 14px "Be Vietnam Pro"', '700 14px "Be Vietnam Pro"'].map(f => document.fonts.load(f, DAU).catch(() => [])),
  ]);
  load.remove();
  const screen = new Screen(app);
  const meta = loadMeta();
  audio.setMusic(meta.settings.music);
  audio.setSfx(meta.settings.sfx);

  // Luồng 15 phút đầu: màn mở máy → truyện tranh (lần đầu) → bản đồ vùng → trận → bản đồ...
  const toTitle = () => screen.setScene(new Title(screen, { start: onStart, resume: () => resumeBattle() }));
  const toMap = (r?: BattleResult) => draft ? startBattle('thu', false) : screen.setScene(new WorldMap(screen, { play: startBattle, title: toTitle }, r));
  function onStart() {
    requestPersist();
    const m = loadMeta();
    if (!m.seenIntro) {
      screen.setScene(new Comic(screen, () => { const mm = loadMeta(); mm.seenIntro = true; saveMeta(mm); toMap(); }));
    } else toMap();
  }
  function resumeBattle() {
    const b = loadBattle();
    if (!b) { toMap(); return; }
    startBattle(b.world.levelId, true);
  }
  function startBattle(levelId: string, resume: boolean) {
    requestPersist();
    let restored = undefined;
    if (resume) {
      const b = loadBattle();
      if (b && b.world.levelId === levelId) restored = b.world;
    } else clearBattle();
    const deps = { screen, levelId, toMap, restart: () => startBattle(levelId, false) };
    try {
      screen.setScene(new Battle(deps, restored));
    } catch (e) {
      // Bản lưu trận hỏng hoặc không khớp dữ liệu: bỏ và mở trận mới.
      console.error(e);
      clearBattle();
      screen.setScene(new Battle(deps));
    }
  }

  // Bấm "Chơi thử" trong trình sửa màn thì mở ?thu: nạp màn đang sửa, không ghi tiến trình.
  const draft = new URLSearchParams(location.search).has('thu') && localStorage.getItem('db84.thu');
  app.ticker.add(t => screen.scene?.update(t.deltaMS));
  if (draft) { DATA.levels.thu = { ...JSON.parse(draft), id: 'thu', test: true }; startBattle('thu', false); }
  else toTitle();
  (window as any).__db84 = { screen, app, startBattle, toMap, toTitle, art: Art, loadMeta, saveMeta };
}

boot().catch(e => {
  console.error(e);
  const n = document.getElementById('nap');
  if (n) { n.innerHTML = '<p>Chưa tải được hình. Kiểm tra mạng rồi thử lại.</p><button>Thử lại</button>'; n.querySelector('button')!.onclick = () => location.reload(); }
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e)));
}
