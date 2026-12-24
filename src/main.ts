import { Application } from 'pixi.js';
import { Screen } from './app/screen';
import { Menu } from './app/menu';
import { Battle } from './app/battle';
import { clearBattle, loadBattle, requestPersist } from './save/save';
import { C } from './app/draw';

async function boot() {
  const app = new Application();
  await app.init({
    background: C.ink, antialias: true, autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    width: window.innerWidth, height: window.innerHeight,
  });
  document.getElementById('app')!.appendChild(app.canvas);
  const screen = new Screen(app);

  const toMenu = () => screen.setScene(new Menu(screen, startBattle));
  function startBattle(resume: boolean) {
    requestPersist();
    let restored = undefined;
    if (resume) {
      const b = loadBattle();
      if (b) restored = b.world;
    } else clearBattle();
    try {
      screen.setScene(new Battle({ screen, toMenu, restart: () => startBattle(false) }, restored));
    } catch (e) {
      // Bản lưu trận hỏng hoặc không khớp dữ liệu: bỏ và mở trận mới.
      console.error(e);
      clearBattle();
      screen.setScene(new Battle({ screen, toMenu, restart: () => startBattle(false) }));
    }
  }

  app.ticker.add(t => screen.scene?.update(t.deltaMS));
  toMenu();
  (window as any).__db84 = { screen, app };
}

boot();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e)));
}
