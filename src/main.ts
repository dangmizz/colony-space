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

async function boot() {
  const app = new Application();
  await app.init({
    background: C.ink, antialias: true, autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    width: window.innerWidth, height: window.innerHeight,
  });
  document.getElementById('app')!.appendChild(app.canvas);
  // Xem thử hình Phase 1A ngay trong trận thật: thêm ?hinh=moi vào địa chỉ.
  if (new URLSearchParams(location.search).get('hinh') === 'moi') { try { await Art.useSprites(); } catch (e) { console.error(e); } }
  const screen = new Screen(app);
  const meta = loadMeta();
  audio.setMusic(meta.settings.music);
  audio.setSfx(meta.settings.sfx);

  // Luồng 15 phút đầu: màn mở máy → truyện tranh (lần đầu) → bản đồ vùng → trận → bản đồ...
  const toTitle = () => screen.setScene(new Title(screen, { start: onStart, resume: () => resumeBattle() }));
  const toMap = (r?: BattleResult) => screen.setScene(new WorldMap(screen, { play: startBattle, title: toTitle }, r));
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

  app.ticker.add(t => screen.scene?.update(t.deltaMS));
  toTitle();
  (window as any).__db84 = { screen, app, startBattle, toMap, toTitle };
}

boot();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e)));
}
